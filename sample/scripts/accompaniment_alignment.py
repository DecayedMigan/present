"""Recover arbitrary donor cuts with silence and continuous phrases on the same timeline."""
from dataclasses import dataclass

import numpy as np
from scipy import ndimage, optimize

from match_samples import BINS_PER_SEMITONE, FPS, RATE, compare, decode, fingerprint

FIT_HOP = 147
FIT_FPS = RATE / FIT_HOP
FINE_BINS = 6
MATCH_FLOOR = .585
EDIT_COST = 1.35


def normalize(features):
    return (features / np.maximum(.28, np.linalg.norm(features, axis=0))).astype(np.float32)


@dataclass
class Alignment:
    start: float
    end: float
    source: float
    speed: float
    pitch: float
    score: float

    def at(self, time):
        return self.source + (time - self.start) * self.speed


def estimate_transform(reference, instrumental):
    anchors = compare(reference, instrumental)
    if not anchors:
        raise ValueError("全曲中没有找到足够可靠的录音对齐。")
    weight = lambda item: (item["targetEnd"]-item["targetStart"]) * item["score"]**2
    anchor = max(anchors, key=weight)
    related = [item for item in anchors
               if abs(item["speed"]-anchor["speed"]) <= .035
               and abs(item["pitch"]-anchor["pitch"]) <= .38]
    weights = [weight(item) for item in related]
    return tuple(float(np.average([item[key] for item in related], weights=weights))
                 for key in ("speed", "pitch"))


def transform(features, speed, pitch):
    frequencies = np.arange(36, 154)[:, None] - pitch * BINS_PER_SEMITONE
    time = np.arange(0, features.shape[1]-1, speed)
    return normalize(ndimage.map_coordinates(features, np.broadcast_arrays(frequencies, time), order=1))


def beat_consensus(similarity, target, bpm):
    # Neighbouring bars can expose the same sample beneath different drums.
    # Borrow evidence only where the two target regions actually agree.
    corrected = similarity.copy()
    votes = np.full(len(similarity), 1.7, dtype=np.float32)
    for bars in range(-6, 7):
        if bars == 0:
            continue
        delta = round(bars * 240 / bpm * FPS)
        a, b = max(0, -delta), min(len(similarity), len(similarity)-delta)
        if b <= a:
            continue
        aligned = np.sum(target[:, a:b] * target[:, a+delta:b+delta], axis=0)
        agree = ndimage.uniform_filter1d(aligned, size=13)
        confidence = np.maximum(0, (agree-.74)/.26) * (.65**max(0, abs(bars)-2))
        corrected[a:b] += similarity[a+delta:b+delta] * confidence[:, None]
        votes[a:b] += confidence
    corrected += .7 * similarity
    return corrected / votes[:, None]


def follow_audio(similarity, *, edit_cost=EDIT_COST, match_floor=MATCH_FLOOR):
    # Each frame can advance on the same donor recording, make a cut, or
    # leave the donor silent. Charging for cuts prevents note-by-note matches
    # to unrelated passages that happen to share a key.
    rows, columns = similarity.shape
    restarted = np.empty((rows, columns), dtype=bool)
    predecessors = np.empty(rows, dtype=np.int32)
    active = np.full(columns, -np.inf, dtype=np.float32)
    silence = 0.
    for i, evidence in enumerate(similarity):
        best = int(active.argmax())
        predecessor = best if active[best] > silence else -1
        silence = max(active[best], silence)
        restart_score = silence - edit_cost
        predecessors[i] = predecessor
        restarted[i, 0] = True
        restarted[i, 1:] = active[:-1] <= restart_score
        active[1:] = np.maximum(active[:-1], restart_score)
        active[0] = restart_score
        active += evidence - match_floor
    position = int(active.argmax())
    if active[position] <= silence:
        position = -1
    path = np.empty(rows, dtype=np.int32)
    for i in range(rows-1, -1, -1):
        path[i] = position
        position = predecessors[i] if position < 0 or restarted[i, position] else position-1
    return path


def trace(source, source_bed, target, target_bed, speed, pitch, bpm):
    donor = transform(fingerprint(source), speed, pitch)
    backing = transform(fingerprint(source_bed), speed, pitch)
    full = normalize(fingerprint(target)[36:154])
    harmonic = normalize(fingerprint(target_bed)[36:154])
    # Bound the dense similarity matrix for long recordings. Choose a split
    # with musical context, then discard only duplicate boundary frames.
    block = max(1, min(full.shape[1], 44_000_000 // backing.shape[1]))
    context = round(2*FPS)
    clips = []
    for begin in range(0, full.shape[1], block):
        lo, hi = max(0, begin-context), min(full.shape[1], begin+block+context)
        query = harmonic[:, lo:hi]
        similarity = .15*(full[:, lo:hi].T @ donor)
        similarity += .58*(query.T @ backing)
        similarity += .27*(query.T @ donor)
        consensus = beat_consensus(similarity, query, bpm)
        path = follow_audio(consensus)
        active = path >= 0
        diagonal = np.where(active, path-np.arange(len(path)), -len(path)-donor.shape[1])
        edges = np.flatnonzero(np.r_[True, np.diff(diagonal) != 0, True])
        for a,b in zip(edges[:-1], edges[1:], strict=True):
            left, right = max(a,begin-lo), min(b,begin+block-lo)
            if not active[a] or right <= left:
                continue
            indices = np.arange(a,b)
            score = float(np.mean(similarity[indices,path[indices]]))
            # Demand direct evidence from the actual target location as well
            # as the repeat prior. A steady chord alone does not fill a gap.
            if b-a < 4 or score < .595:
                continue
            clips.append(Alignment((left+lo)/FPS, (right+lo)/FPS,
                                   path[left]*speed/FPS, speed, pitch, score))
    return clips


class FineAlignment:
    def __init__(self, source, target):
        self.source = fingerprint(source, hop=FIT_HOP, bins_per_semitone=FINE_BINS)
        self.target = normalize(fingerprint(target, hop=FIT_HOP,
                                            bins_per_semitone=FINE_BINS)[72:308])
        self.duration = len(target)/RATE
        self.source_duration = len(source)/RATE
        self.frequencies = np.arange(72,308)[:,None]

    def scores(self, frames, position, speed, pitch, center):
        time = (position + (frames/FIT_FPS-center)*speed)*FIT_FPS
        coordinates = np.broadcast_arrays(self.frequencies-pitch*FINE_BINS, time)
        source = normalize(ndimage.map_coordinates(self.source, coordinates, order=1))
        return np.sum(source*self.target[:,frames],axis=0)

    def refine(self, clip, *, fit_pitch=False):
        duration = clip.end-clip.start
        if duration < .22:
            return
        left = max(0, round((clip.start+.045)*FIT_FPS))
        right = min(self.target.shape[1], round((clip.end-.045)*FIT_FPS))
        frames = np.arange(left, right, 3)
        center = (clip.start+clip.end)/2
        expected = clip.at(center)
        speed_tolerance = min(.012, .15/duration)
        def loss(params):
            position, speed = params[:2]
            pitch = params[2] if fit_pitch else clip.pitch
            value = np.mean(self.scores(frames, position, speed, pitch, center))
            return -float(value)+.01*abs(position-expected)/.09
        bounds = [(max(0,expected-.09),min(self.source_duration,expected+.09)),
                  (max(.55,clip.speed-speed_tolerance),min(1.65,clip.speed+speed_tolerance))]
        initial = (expected,clip.speed)
        if fit_pitch:
            initial = (*initial,clip.pitch)
            bounds.append((clip.pitch-.42,clip.pitch+.42))
        fitted = optimize.minimize(loss, initial, bounds=bounds,
                                   method="Powell", options={"maxiter":5})
        if fitted.fun < loss(initial):
            center_source, speed = fitted.x[:2]
            clip.source = float(center_source + (clip.start-center)*speed)
            clip.speed = float(speed)
            if fit_pitch:
                clip.pitch = float(fitted.x[2])

    def join(self, left, right):
        if right.start-left.end > .145:
            return
        region = np.arange(max(0, round((left.end-.06)*FIT_FPS)),
                           min(self.target.shape[1],round((right.start+.06)*FIT_FPS)+1))
        if len(region) < 2:
            return
        a = self.scores(region,left.source,left.speed,left.pitch,left.start)
        b = self.scores(region,right.source,right.speed,right.pitch,right.start)
        # Pick a splice with support on both sides. Preserve a short gap if
        # neither continuation matches the material in that gap.
        gap = (region/FIT_FPS >= left.end) & (region/FIT_FPS < right.start)
        if gap.any() and np.mean(np.maximum(a,b)[gap]) < .52:
            return
        fit = np.cumsum(a-b)
        midpoint = (left.end+right.start)/2
        chosen = int(np.argmax(fit-.60*np.abs(region/FIT_FPS-midpoint)))
        cut = region[chosen]/FIT_FPS
        if left.start+.085 < cut < right.end-.085 and 0 <= right.at(cut) < self.source_duration:
            left.end = cut
            right.source = right.at(cut)
            right.start = cut

    def merge(self, left, right):
        gap = right.start-left.end
        if not (0 <= gap <= .75 and abs(right.source-left.at(right.start)) < .075
                and abs(right.speed-left.speed) < .015):
            return None
        speed = (right.at(right.end)-left.source)/(right.end-left.start)
        if not .55 <= speed <= 1.65 or abs(left.at(right.start)-left.source-(right.start-left.start)*speed) > .07:
            return None
        frames = np.arange(round(left.end*FIT_FPS),round(right.start*FIT_FPS),2)
        if len(frames) and np.mean(self.scores(frames,left.source,speed,left.pitch,left.start)) < .44:
            return None
        lengths = (left.end-left.start,right.end-right.start)
        score = float(np.average((left.score,right.score),weights=lengths))
        return Alignment(left.start,right.end,left.source,speed,left.pitch,score)

    def result(self, clips):
        contiguous = []
        for clip in clips:
            self.refine(clip)
            merged = self.merge(contiguous[-1],clip) if contiguous else None
            if merged is None:
                contiguous.append(clip)
            else:
                contiguous[-1] = merged
        for left,right in zip(contiguous[:-1], contiguous[1:], strict=True):
            self.join(left,right)
        matches = []
        for clip in contiguous:
            start = max(clip.start, clip.start-clip.source/clip.speed)
            end = min(clip.end,self.duration,clip.start+(self.source_duration-clip.source)/clip.speed)
            if end-start < .085:
                continue
            matches.append({
                "sourceStart":round(clip.at(start),6), "sourceEnd":round(clip.at(end),6),
                "targetStart":round(start,6), "targetEnd":round(end,6),
                "speed":round(clip.speed,7), "pitch":round(clip.pitch,4),
                "score":round(clip.score,3), "short":bool(end-start<.95),
            })
        return matches


def reconstruct_accompaniment(reference, target, target_drums, bpm, *, reference_bed=None):
    speed,pitch = estimate_transform(reference,target)
    source = decode(reference)
    source_bed = decode(reference_bed) if reference_bed else source
    stereo_mix = decode(target)
    drums = decode(target_drums)
    bed = stereo_mix[:min(len(stereo_mix),len(drums))] - drums[:len(stereo_mix)]
    clips = trace(source,source_bed,stereo_mix[:len(bed)],bed,speed,pitch,bpm)
    if not clips:
        raise ValueError("伴奏中没有找到足够可靠的来源片段。")
    fine = FineAlignment(source_bed,bed)
    anchors = sorted((clip for clip in clips if clip.end-clip.start>=3 and clip.score>=.69),
                     key=lambda clip: -(clip.end-clip.start)*clip.score)[:8]
    if anchors:
        estimates = [Alignment(**vars(clip)) for clip in anchors]
        for estimate in estimates:
            fine.refine(estimate,fit_pitch=True)
        speed,pitch = (float(np.median([getattr(estimate,key) for estimate in estimates]))
                       for key in ("speed","pitch"))
        clips = trace(source,source_bed,stereo_mix[:len(bed)],bed,speed,pitch,bpm)
    return fine.result(clips)
