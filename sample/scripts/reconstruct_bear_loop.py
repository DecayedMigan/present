"""Rebuild the reviewed Ben Webster cuts by locating each occurrence in the accompaniment."""
import argparse
from collections import Counter
from dataclasses import dataclass
import json
import math
from pathlib import Path

import numpy as np
from scipy import ndimage, signal

from match_samples import decode, RATE
from reconstruct_project import drum_track
from short_cut_alignment import refine_bear_opening

BEAT_PERIOD = 60 / 93
BAR_PERIOD = 4 * BEAT_PERIOD
HOP = 110
FPS = RATE / HOP
SOURCE_OFFSET = 220


@dataclass(frozen=True)
class Cut:
    name: str
    phase: float
    source: float
    length: float
    speed: float = 1.0226
    pitch: float = .387
    threshold: float = .48


# The source region and cuts were checked against the sample breakdown
# https://www.bilibili.com/video/BV1W4uSznEnu/ and then against the local audio files.
# The alternate bar was located in the vocal-separated local recording.
SLOTS = (
    (
        Cut("钢琴主循环", .142, 222.627, 1.36),
        Cut("钢琴变奏", .075, 226.758, 1.47, speed=1.10),
    ),
    (Cut("短切 · 起音", 1.754, 227.610, .336, threshold=.47),),
    (
        Cut("短切 · 回落", 2.092, 227.963, .400, threshold=.50),
        Cut("短切 · 变奏", 2.092, 226.372, .416, threshold=.49),
    ),
)


def spectral_peaks(samples):
    freqs, _, spectrum = signal.stft(samples, RATE, nperseg=2048, noverlap=2048-HOP, nfft=8192)
    positions = np.interp(85 * np.exp2(np.arange(430) / 120), freqs, np.arange(len(freqs)))
    bins = positions.astype(int)
    alpha = (positions-bins)[:, None]
    magnitude = np.abs(spectrum)
    logmag = np.log1p(1800 * ((1-alpha)*magnitude[bins] + alpha*magnitude[bins+1]))
    peaks = np.maximum(0, logmag - ndimage.gaussian_filter1d(logmag, 7, axis=0))
    return normalize(peaks).astype(np.float32)


def normalize(features):
    return features / np.maximum(.08, np.linalg.norm(features, axis=0))


def signature(features, cut):
    frequency = np.arange(features.shape[0])[:, None] - cut.pitch * 10
    time = (cut.source-SOURCE_OFFSET)*FPS + np.arange(round(cut.length*FPS))*cut.speed
    return normalize(ndimage.map_coordinates(features, np.broadcast_arrays(frequency, time), order=1))


def locate(accompaniment, template, position):
    scores = []
    center = round(position*FPS)
    for offset in range(-4, 5):
        start = center + offset
        end = start + template.shape[1]
        if start < 0 or end > accompaniment.shape[1]:
            continue
        value = float(np.sum(template * accompaniment[:, start:end]) / template.shape[1])
        scores.append((value, start/FPS))
    return max(scores, default=(0, position))


def reconstruct(reference, accompaniment, drums=None, model=None):
    donor = spectral_peaks(decode(reference, SOURCE_OFFSET, 10))
    backing = decode(accompaniment)
    features = spectral_peaks(backing)
    templates = {cut: signature(donor, cut) for slot in SLOTS for cut in slot}
    matches = []
    count = math.ceil(len(backing)/RATE/BAR_PERIOD)
    for bar in range(count):
        for slot in SLOTS:
            options = [(locate(features, templates[cut], bar*BAR_PERIOD+cut.phase), cut) for cut in slot]
            (score, start), cut = max(options, key=lambda item: item[0][0])
            if score < cut.threshold or start+cut.length > len(backing)/RATE:
                continue
            # The clips share a clock. Prevent a few milliseconds of alignment
            # tolerance from creating unintended overlaps at adjacent cuts.
            if matches:
                start = max(matches[-1]["targetEnd"], start)
            if start+cut.length > len(backing)/RATE:
                continue
            matches.append({
                "instrument": cut.name,
                "sourceStart": cut.source, "sourceEnd": round(cut.source+cut.length*cut.speed, 6),
                "targetStart": round(start, 6), "targetEnd": round(start+cut.length, 6),
                "speed": cut.speed, "pitch": cut.pitch, "score": round(score, 3),
                "short": cut.length < 1,
            })
    repeat_start = None
    if drums:
        matches,repeat_start = refine_bear_opening(reference,accompaniment,drums,matches,93)
    counts = Counter(m["instrument"] for m in matches)
    tracks = [
        {"track": label, "status": "verified" if n else "no-evidence", "checked": count, "placements": n}
        for label, n in (("钢琴循环与变奏", sum(counts[cut.name] for cut in SLOTS[0])),
                         ("换拍短切", sum(m["short"] for m in matches)))
    ]
    _, drum_hits = drum_track(drums, model, bpm=93) if drums and model else (93, [])
    return {"analysis": "bear-reviewed-loop-v2", "coverage": "whole", "bpm": 93,
            "tripletStart":repeat_start,
            "period": BAR_PERIOD, "matches": matches, "drums": drum_hits, "tracks": tracks}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("reference", type=Path)
    parser.add_argument("accompaniment", type=Path)
    parser.add_argument("--drums", type=Path)
    parser.add_argument("--model", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    result = reconstruct(args.reference, args.accompaniment, args.drums, args.model)
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2)+"\n")
