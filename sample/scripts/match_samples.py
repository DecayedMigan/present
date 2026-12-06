"""Find reused recording excerpts and estimate their time and pitch transformations."""
import argparse
import json
from pathlib import Path
import subprocess

import numpy as np
from scipy import fft, ndimage, optimize, signal

RATE = 11025
HOP = 441
FPS = RATE / HOP
BINS_PER_SEMITONE = 3
PITCH_BINS = 36


def decode(path, start=0, duration=None):
    cmd = ["ffmpeg", "-nostdin", "-v", "error", "-ss", str(start), "-i", str(path)]
    if duration is not None:
        cmd += ["-t", str(duration)]
    cmd += ["-ac", "1", "-ar", str(RATE), "-f", "f32le", "pipe:1"]
    return np.frombuffer(subprocess.check_output(cmd), dtype="<f4")


def fingerprint(pcm, *, hop=HOP, bins_per_semitone=BINS_PER_SEMITONE):
    if len(pcm) < RATE:
        raise ValueError("音频至少需要一秒")
    _, _, spectrum = signal.stft(pcm, RATE, nperseg=2048, noverlap=2048-hop)
    frequencies = 110 * np.exp2(np.arange(round(190*bins_per_semitone/BINS_PER_SEMITONE))
                                / (12 * bins_per_semitone))
    positions = frequencies * 2048 / RATE
    low = positions.astype(int)
    alpha = (positions - low)[:, None]
    magnitude = np.abs(spectrum)
    logmag = np.log1p(1500 * ((1-alpha) * magnitude[low] + alpha * magnitude[low+1]))
    peaks = np.maximum(0, logmag - ndimage.gaussian_filter1d(logmag, bins_per_semitone, axis=0))
    return peaks.astype(np.float32)


def find_windows(source, mix, *, width=44, stride=16, threshold=.58, pitch_bins=PITCH_BINS):
    if mix.shape[1] < width or source.shape[1] < width:
        return []
    grid = np.arange(width)
    speeds = np.unique(np.r_[np.arange(.6, 1.61, .06), 1.0])
    # One convolution returns all time offsets and pitch offsets for a window.
    # Zero-padded time plus full log-frequency offset prevents octave wrapping.
    shape = (fft.next_fast_len(source.shape[0] * 2 - 1),
             fft.next_fast_len(source.shape[1] + int(width * max(speeds))))
    source_fft = fft.rfft2(source, s=shape)
    power = np.pad(np.cumsum(np.cumsum(source.astype(np.float64)**2, axis=0), axis=1),
                   ((1, 0), (1, 0)))
    detected = []
    starts = sorted(set(range(0, mix.shape[1]-width+1, stride)) | {mix.shape[1]-width})
    for start in starts:
        query = mix[:, start:start+width]
        if np.mean(query**2) < 1e-5:
            continue
        best = (0, 0, 1, 0)
        for speed in speeds:
            stretch = np.arange(round(width*speed)) / speed
            query_warped = np.stack([np.interp(stretch, grid, row) for row in query]).astype(np.float32)
            size = query_warped.shape[1]
            if size > source.shape[1]:
                continue
            corr = fft.irfft2(source_fft * fft.rfft2(query_warped[::-1, ::-1], s=shape), s=shape)
            for shift in range(-pitch_bins, pitch_bins+1):
                a, b = max(0, -shift), min(source.shape[0], source.shape[0]-shift)
                prefix = power[b] - power[a]
                norm_src = prefix[size:] - prefix[:-size]
                norm_query = np.sum(query_warped[a+shift:b+shift]**2)
                scores = corr[query.shape[0]-1-shift, size-1:source.shape[1]] / np.sqrt(
                    np.maximum(norm_src * norm_query, 1e-3))
                position = int(np.argmax(scores))
                score = float(scores[position])
                if score > best[0]:
                    best = (score, position, speed, shift)
        if best[0] >= threshold:
            detected.append((start, *best))
    return detected


def merge_windows(windows, width=44):
    groups = []
    for q, score, source, speed, shift in windows:
        group = next((g for g in reversed(groups)
                      if q < g[-1][0] + width and abs(shift-g[-1][4]) <= 1
                      and abs(speed-g[-1][3]) <= .13
                      and abs(source-g[-1][2]-(q-g[-1][0])*speed) <= 6), None)
        row = (q, score, source, speed, shift)
        if group is None:
            groups.append([row])
        else:
            group.append(row)
    return groups


def refine(source, mix, group, query_offset):
    q = max(group, key=lambda row: row[1])[0]
    first = max(0, group[0][0] - 9)
    last = min(mix.shape[1], group[-1][0] + 53)
    q_frames = np.arange(first, last)
    query = mix[40:-40, first:last]
    strength = np.linalg.norm(query, axis=0)
    features = np.arange(40, mix.shape[0]-40)[:, None]

    def similarities(params):
        anchor, factor, semitone_bins = params
        positions = anchor+(q_frames-q)*factor
        f, t = np.broadcast_arrays(features-semitone_bins, positions)
        candidate = ndimage.map_coordinates(source, (f, t), order=1)
        denominator = strength*np.linalg.norm(candidate, axis=0)
        return (query*candidate).sum(axis=0) / np.maximum(1e-8, denominator)

    informative = strength > max(.35, np.max(strength)*.13)
    if not informative.any():
        return None
    def objective(params):
        scores = similarities(params)[informative]
        # Reward both similarity and coverage so a repeated chord cannot
        # win merely by lining up a small, strong part of the window.
        return -float(np.mean(np.maximum(0,scores-.55)))

    seeds = []
    for qi, _, si, factor, interval in sorted(group,key=lambda row: -row[1]):
        anchor = si+(q-qi)*factor
        if any(abs(anchor-other[0]) < 2 and abs(factor-other[1]) < .035 for other in seeds):
            continue
        seeds.append((anchor,factor,interval))
        if len(seeds)==4:
            break
    def fit(anchor,factor,interval):
        return optimize.minimize(
            objective, [anchor, factor, interval], method="Powell",
            bounds=[(anchor-4,anchor+4), (max(.55,factor-.07),min(1.65,factor+.07)),
                    (max(-37,interval-1.2),min(37,interval+1.2))],
            options={"maxiter": 9},
        )
    result = min((fit(*seed) for seed in seeds),key=lambda item:item.fun)
    anchor, speed, shift = result.x
    scores = similarities(result.x)
    active = (ndimage.median_filter(scores, size=5) > .63) & informative
    # A few quiet frames inside the same phrase do not break a sequence.
    active = ndimage.binary_closing(active, iterations=3, border_value=1)
    runs = np.split(np.flatnonzero(active), np.where(np.diff(np.flatnonzero(active)) > 1)[0]+1)
    runs = [run for run in runs if len(run) >= 25]
    if not runs:
        return None
    best = max(runs, key=len)
    q_start, q_end = first+best[0], min(mix.shape[1]-1, first+best[-1]+1)
    s_start, s_end = anchor + (np.array([q_start,q_end])-q)*speed
    s_start, s_end = np.clip([s_start,s_end], 0, source.shape[1]-1)
    return {
        "sourceStart": round(float(s_start)/FPS, 3),
        "sourceEnd": round(float(s_end)/FPS, 3),
        "targetStart": round(query_offset+int(q_start)/FPS, 3),
        "targetEnd": round(query_offset+int(q_end)/FPS, 3),
        "speed": round(float(speed), 3),
        "pitch": round(float(shift)/BINS_PER_SEMITONE, 2),
        "score": round(float(np.mean(scores[best])), 3),
    }


def same_alignment(first, second):
    overlap_start = max(first["targetStart"],second["targetStart"])
    overlap_end = min(first["targetEnd"],second["targetEnd"])
    if overlap_end - overlap_start < .5:
        return False
    source_at = lambda m: m["sourceStart"]+(overlap_start-m["targetStart"])*m["speed"]
    return (abs(first["pitch"]-second["pitch"]) < .4 and
            abs(first["speed"]-second["speed"]) < .06 and
            abs(source_at(first)-source_at(second)) < .38)


def whole_windows(source, mix, *, coarse=False):
    if not coarse:
        return find_windows(source,mix,stride=28)
    # Search both complete recordings on a coarse grid, then report positions
    # in the original feature grid for time/pitch refinement.
    proposals = find_windows(source[::2,::2],mix[::2,::2],width=22,stride=18,
                             threshold=.52,pitch_bins=PITCH_BINS//2)
    return [(q*2,score,s*2,speed,pitch*2) for q,score,s,speed,pitch in proposals]


def compare(reference, target, *, target_start=0, duration=None):
    if not (np.isfinite(target_start) and target_start >= 0 and
            (duration is None or np.isfinite(duration) and duration>=2)):
        raise ValueError("分析时间无效。")
    source = fingerprint(decode(reference))
    mix = fingerprint(decode(target, target_start, duration))
    matches = []
    windows=whole_windows(source,mix) if duration is None else find_windows(source,mix)
    for group in merge_windows(windows):
        if len(group) < 2 and group[0][1] < .74:
            continue
        match = refine(source, mix, group, target_start)
        if not match or match["score"] < .62:
            continue
        overlapping = next((i for i,(_,other) in enumerate(matches)
                            if same_alignment(match,other)),None)
        if overlapping is None:
            matches.append((group,match))
        else:
            prior_group, _ = matches[overlapping]
            merged_group = sorted(prior_group+group)
            merged = refine(source,mix,merged_group,target_start)
            if merged and merged["score"] >= .62:
                matches[overlapping] = merged_group,merged
    return sorted((match for _,match in matches), key=lambda match:match["targetStart"])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("reference", type=Path)
    parser.add_argument("target", type=Path)
    parser.add_argument("--start", type=float, default=0)
    parser.add_argument("--duration", type=float)
    args = parser.parse_args()
    print(json.dumps(compare(args.reference, args.target, target_start=args.start,
                             duration=args.duration), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
