"""Locally refine repeated sample edits on an approximately 10 ms grid."""
import numpy as np
from scipy import ndimage, signal

from accompaniment_alignment import follow_audio, normalize
from match_samples import RATE, decode

HOP = 110
STEP = HOP/RATE
BINS = 5


def spectra(samples, window):
    frames = round(RATE*window)
    _, _, raw = signal.stft(samples, RATE, nperseg=frames, noverlap=frames-HOP, nfft=4096)
    magnitude = abs(raw)
    pos = (125*2**(np.arange(245)/(12*BINS))) * (4096/RATE)
    index = pos.astype(int)
    high = (pos-index)[:,None]
    log = np.log1p(1350*((1-high)*magnitude[index]+high*magnitude[index+1]))
    return np.maximum(0,log-ndimage.gaussian_filter1d(log,4,axis=0)).astype(np.float32)


class ShortCutAlignment:
    def __init__(self, reference, instrumental, drums, *, end):
        self.donor = decode(reference)
        target = decode(instrumental,duration=end)
        percussion = decode(drums,duration=end)
        n = min(len(target),len(percussion))
        self.target = target[:n]-.94*percussion[:n]

    def search(self, start, end, known, *, cost=.68):
        if end-start < .10 or not known:
            return [], 0
        speed,pitch = (float(np.median([x[key] for x in known])) for key in ("speed","pitch"))
        left = max(0,min(x["sourceStart"] for x in known)-1.3)
        right = min(len(self.donor)/RATE,max(x["sourceEnd"] for x in known)+1.3)
        # A little surrounding audio provides centred STFT frames at the
        # edit, including the true decay and the next note's attack.
        origin = max(0,start-.09)
        q = self.target[round(origin*RATE):round((end+.09)*RATE)]
        s = self.donor[round(left*RATE):round(right*RATE)]
        if min(len(q),len(s)) < round(.106*RATE):
            return [], 0
        region = np.arange(round((start-origin)/STEP),round((end-origin)/STEP))
        sim = 0
        for window,weight in ((.05,.40),(.105,.60)):
            source = spectra(s,window)
            qfeat = spectra(q,window)
            frequencies = np.arange(source.shape[0])[:,None]-pitch*BINS
            pos = np.arange(1,source.shape[1]-1,speed)
            ref = normalize(ndimage.map_coordinates(source,np.broadcast_arrays(frequencies,pos),order=1))
            qref = normalize(qfeat[:,region[region < qfeat.shape[1]]])
            sim += weight*(qref.T@ref)
        path = follow_audio(sim,edit_cost=cost,match_floor=.53)
        index = np.arange(len(path))
        diag = np.where(path>=0,path-index,-len(path)-sim.shape[1])
        edges = np.flatnonzero(np.r_[True,np.diff(diag)!=0,True])
        matches = []
        timeline = origin+region[:len(path)]*STEP
        for a,b in zip(edges[:-1],edges[1:],strict=True):
            if path[a] < 0 or (b-a)*STEP < .075:
                continue
            score = float(np.mean(sim[index[a:b],path[a:b]]))
            if score < (.68 if b-a<26 else .63):
                continue
            begin = max(start,float(timeline[a]))
            finish = min(end,float(timeline[b-1]+STEP),len(self.target)/RATE)
            source = left+(1+path[a]*speed)*STEP+(begin-timeline[a])*speed
            if finish-begin < .074:
                continue
            matches.append({
                "targetStart":round(begin,6), "targetEnd":round(finish,6),
                "sourceStart":round(float(source),6), "sourceEnd":round(float(source+(finish-begin)*speed),6),
                "speed":speed, "pitch":pitch, "score":round(score,3), "short":bool(finish-begin<.95),
            })
        quality = self.fit_score(matches,known,sim,timeline,left,speed)
        return matches,quality

    @staticmethod
    def fit_score(matches, known, sim, timeline, left, speed):
        def scores(clips):
            evidence = np.zeros(len(timeline))
            for clip in clips:
                frames = np.flatnonzero((timeline>=clip["targetStart"]) & (timeline<clip["targetEnd"]))
                mapped = clip["sourceStart"]+(timeline[frames]-clip["targetStart"])*clip["speed"]
                columns = np.rint(((mapped-left)/STEP-1)/speed).astype(int)
                valid = (columns>=0) & (columns<sim.shape[1])
                evidence[frames[valid]] = sim[frames[valid],columns[valid]]
            return evidence
        result = scores(matches)
        covered = result>0
        return float(np.mean((result-scores(known))[covered])) if covered.any() else 0


def replace_window(matches, start, end, replacements):
    out = []
    for match in matches:
        a,b = match["targetStart"],match["targetEnd"]
        if b <= start or a >= end:
            out.append(match)
            continue
        if a < start-.025:
            out.append({**match, "targetEnd":start,
                        "sourceEnd":round(match["sourceStart"]+(start-a)*match["speed"],6)})
        if b > end+.025:
            out.append({**match,"targetStart":end,
                        "sourceStart":round(match["sourceEnd"]-(b-end)*match["speed"],6)})
    return sorted([*out,*replacements],key=lambda clip:clip["targetStart"])


def recurring_cuts(matches, beat):
    for first in matches:
        hits = [x for x in matches if 0 <= x["targetStart"]-first["targetStart"] <= 3.1*beat
                and .075 <= x["targetEnd"]-x["targetStart"] <= 1.1*beat
                and abs(x["sourceStart"]-first["sourceStart"]) <= .095]
        if len(hits) >= 3:
            intervals = np.diff([x["targetStart"] for x in hits])
            if intervals.min() >= .08 and intervals.max() <= 1.35*beat:
                return hits
    return []


def polish_opening(reference, instrumental, drums, matches, bpm):
    if not matches:
        return matches,None
    beat = 60/bpm
    opening = matches[0]["targetStart"]+64*beat
    fit = ShortCutAlignment(reference,instrumental,drums,end=opening+.4)
    rolls = [clip for clip in matches if clip.get("inferredRoll")]
    after = max((clip["targetEnd"]+.15 for clip in rolls),default=matches[0]["targetStart"])
    switches = [clip["targetStart"] for clip in matches
                if after <= clip["targetStart"] <= opening and not clip.get("overdub")]
    done = after
    for switch in switches:
        if switch-beat*.6<done:
            continue
        a,b = switch-beat*.6, min(opening,switch+4.0*beat)
        nearby = [clip for clip in matches if clip["targetStart"] < b and clip["targetEnd"] > a]
        if not (.25 < b-a and nearby):
            continue
        estimates,improvement = fit.search(a,b,nearby)
        hits = recurring_cuts(estimates,beat)
        if not hits or improvement < .025:
            continue
        begin,end = hits[0]["targetStart"],hits[-1]["targetEnd"]
        estimates = [dict(clip,repeatedCut=True,instrument="片头重复短切")
                     for clip in estimates if clip["targetStart"]>=begin and clip["targetEnd"]<=end]
        matches = replace_window(matches,begin,end,estimates)
        return matches,begin
    return matches,None


def refine_bear_opening(reference, instrumental, drums, matches, bpm):
    if not matches:
        return matches,None
    beat = 60/bpm
    horizon = 32*beat
    end = min((clip["targetStart"] for clip in matches if clip["targetStart"]>=horizon),default=horizon)
    known = [clip for clip in matches if clip["targetStart"]<end]
    fit = ShortCutAlignment(reference,instrumental,drums,end=end+.12)
    estimates,improvement = fit.search(0,end,known,cost=.72)
    hits = recurring_cuts(estimates,beat)
    if not hits or improvement < .025:
        return matches,None
    hits_at = {clip["targetStart"] for clip in hits}
    for clip in estimates:
        if clip["targetStart"] in hits_at:
            clip.update(instrument="前奏重复短切",repeatedCut=True)
        else:
            clip["instrument"] = "前奏短切" if clip["short"] else "前奏钢琴切片"
    return replace_window(matches,0,end,estimates),hits[0]["targetStart"]
