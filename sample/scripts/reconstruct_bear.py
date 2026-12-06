"""Audit instrument-by-instrument matches across the supplied reference recording."""
import argparse
import json
import math
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
from scipy import ndimage, optimize, signal
from scipy.io import wavfile

from match_samples import BINS_PER_SEMITONE, FPS, RATE, fingerprint, whole_windows
from render_clips import render_batch

NATIVE_RATE = 44100
ROLES = ("piano", "other")
RANGE_HZ = ((180,720),(720,2200))
VERIFY_MIN = .56


def mono_stem(folder, role):
    rate,pcm=wavfile.read(folder/(role+".wav"),mmap=True)
    if rate!=NATIVE_RATE:
        raise ValueError("乐器对齐要求 44.1 kHz 的分轨。")
    return signal.resample_poly(pcm.mean(axis=1),1,4).astype(np.float32)


def rms(samples):
    return float(np.sqrt(np.mean(np.square(samples,dtype=np.float64))))


def repeat_period(audio):
    portion=audio[:RATE*42]
    sos=signal.butter(3,(190,2100),fs=RATE,btype="bandpass",output="sos")
    portion=signal.sosfilt(sos,portion)
    corr=signal.correlate(portion,portion,method="fft")[len(portion)-1:]
    left,right=round(1.7*RATE),min(len(corr),round(6*RATE))
    if left>=right or corr[0]<.0001:
        return None
    best=int(np.argmax(corr[left:right]))+left
    if corr[best]/corr[0]<.20:
        return None
    return best/RATE


def probes(audio, period):
    yield 0,audio
    if period:
        size=round(period*RATE)
        blocks=[audio[round(k*period*RATE):round(k*period*RATE)+size]
                for k in range(min(24,math.floor(len(audio)/RATE/period)-1))]
        if len(blocks)>=6:
            folded=np.median(blocks,axis=0)
            yield None,np.tile(folded,3)


def waveform_check(query, rendered):
    # Refit a small decoder/render offset. One single offset and polarity
    # must explain both frequency bands and successive parts of the note.
    size=min(len(query),len(rendered))
    if size<round(.70*RATE):
        return 0.0
    q=query[:size]
    r=rendered[:size]
    if rms(q)<.002 or rms(r)<.001:
        return 0.0
    edge=round(.045*RATE)
    checks=[]
    for band in RANGE_HZ:
        filt=signal.butter(3,band,fs=RATE,btype="bandpass",output="sos")
        checks.append((signal.sosfilt(filt,q),signal.sosfilt(filt,r)))
    left,right=checks[0]
    needle=left[edge:-edge]
    dot=signal.correlate(right,needle,mode="valid",method="fft")
    shift=int(np.argmax(np.abs(dot)))-edge
    polarity=1 if dot[shift+edge]>=0 else -1
    scores=[]
    for q_band,r_band in checks:
        for a,b in zip(np.linspace(edge,size-edge,4,dtype=int)[:-1],
                       np.linspace(edge,size-edge,4,dtype=int)[1:],strict=True):
            x=q_band[a:b]
            y=r_band[a+shift:b+shift]
            norm=np.linalg.norm(x)*np.linalg.norm(y)
            scores.append(float(polarity*(x@y)/norm) if norm>1e-7 else 0)
    return max(0,float(np.min(scores)))


def envelope_check(query, rendered):
    # Time-stretchers need not preserve waveform phase. Verify the independent
    # spectral time evolution instead, with a single shared latency correction.
    size=min(len(query),len(rendered))
    if size<round(.9*RATE):
        return 0.0
    def detail(x):
        f,_,z=signal.stft(x[:size],RATE,nperseg=768,noverlap=704)
        mag=np.abs(z)[(f>=180)&(f<=2900)]
        return np.log1p(1400*mag)
    a,b=detail(query),detail(rendered)
    floor=np.maximum(.12,np.maximum(np.mean(a,axis=1),np.mean(b,axis=1)))
    a/=np.sqrt(floor[:,None])
    b/=np.sqrt(floor[:,None])
    best=0.
    pad=round(.065*RATE/64)
    for offset in range(-pad,pad+1):
        q=a[:,pad:-pad]
        r=b[:,pad+offset:b.shape[1]-pad+offset]
        q_changes=np.diff(q)
        r_changes=np.diff(r)
        dynamic=float(np.sum(q_changes*r_changes)/max(1e-8,np.linalg.norm(q_changes)*np.linalg.norm(r_changes)))
        if dynamic<.42:
            continue
        checks=[]
        for left,right in ((0,34),(34,len(a))):
            for i,j in zip(np.linspace(0,q.shape[1],4,dtype=int)[:-1],np.linspace(0,q.shape[1],4,dtype=int)[1:]):
                x=q[left:right,i:j]
                y=r[left:right,i:j]
                checks.append(float(np.sum(x*y)/max(1e-8,np.linalg.norm(x)*np.linalg.norm(y))))
        best=max(best,min(checks))
    return best


def refine_probe(source, query, start, speed, shift):
    width=query.shape[1]
    frequencies=np.arange(source.shape[0])[:,None]
    t=np.arange(width)
    strength=np.linalg.norm(query,axis=0)
    weights=np.clip(strength/max(.01,np.median(strength)),.2,1.6)
    def loss(params):
        position,rate,pitch=params
        f,x=np.broadcast_arrays(frequencies-pitch,(position+t*rate)[None,:])
        ref=ndimage.map_coordinates(source,(f,x),order=1)
        denom=np.maximum(.03,strength*np.linalg.norm(ref,axis=0))
        return -float(np.average(np.sum(ref*query,axis=0)/denom,weights=weights))
    result=optimize.minimize(loss,(start,speed,shift),method="Powell",
                            bounds=[(max(0,start-5),start+5),(.56 if speed<.625 else speed-.065,min(1.65,speed+.065)),
                                    (shift-1.35,shift+1.35)],options={"maxiter":9})
    return [float(v) for v in result.x]


def proposals(source, target, period):
    source_bands=fingerprint(source)[9:160]
    choices=[]
    for offset,segment in probes(target,period):
        features=fingerprint(segment)[9:160]
        for q,tone,s,speed,pitch in whole_windows(source_bands,features,coarse=True):
            if tone<.60:
                continue
            start=q/FPS
            if tone>=.82:
                s,speed,pitch=refine_probe(source_bands,features[:,q:q+34],s,speed,pitch)
            choices.append({
                "spectralScore":tone,
                "sourceStart":s/FPS,
                "sourceEnd":s/FPS+34/FPS*speed,
                "targetStart":None if offset is None else offset+start,
                "speed":float(speed),
                "pitch":pitch/BINS_PER_SEMITONE,
                "probe":segment[round(start*RATE):round((start+34/FPS)*RATE)],
            })
    return sorted(choices,key=lambda c:-c["spectralScore"])[:18]


def verify(clips, source_path):
    if not clips:
        return
    specs=[dict(start=c["sourceStart"],end=c["sourceEnd"],speed=c["speed"],pitch=c["pitch"]) for c in clips]
    with TemporaryDirectory() as tmp:
        output=Path(tmp)/"verify.wav"
        render_batch(source_path,specs,output)
        _,pcm=wavfile.read(output,mmap=True)
        cursor=0
        for c, spec in zip(clips,specs,strict=True):
            rows=round((spec["end"]-spec["start"])/spec["speed"]*NATIVE_RATE)
            samples=signal.resample_poly(pcm[cursor:cursor+rows].mean(1),1,4)
            cursor+=rows
            query=c.pop("probe")
            c["waveScore"]=round(waveform_check(query,samples),3)
            c["envelopeScore"]=round(envelope_check(query,samples),3) if c["spectralScore"]>=.90 else 0


def build_audit(reference, target, *, other_label="其他乐器（含萨克斯线索）"):
    source={role:mono_stem(reference,role) for role in ROLES}
    mix={role:mono_stem(target,role) for role in ROLES}
    period=repeat_period(sum(mix.values()))
    report=[]
    matched=[]
    for role,dst in mix.items():
        label="钢琴" if role=="piano" else other_label
        level=rms(dst)
        if level<.0014 or (role=="piano" and level<rms(mix["other"])*.035):
            report.append({"track":label,"status":"weak-stem","rms":level,"checked":0})
            continue
        pool=[]
        for ref_role,src in source.items():
            found=proposals(src,dst,period)
            verify(found,reference/(ref_role+".wav"))
            for item in found:
                item["referenceTrack"]=ref_role
            pool.extend(found)
        trusted=[m for m in pool if (m["waveScore"]>=VERIFY_MIN or m["envelopeScore"]>=.88) and m["targetStart"] is not None]
        occupied=[]
        for item in sorted(trusted,key=lambda x:-max(x["waveScore"],x["envelopeScore"])):
            t=item["targetStart"];end=t+(item["sourceEnd"]-item["sourceStart"])/item["speed"]
            if any(t<b and a<end for a,b in occupied):
                continue
            occupied.append((t,end))
            matched.append({**item,"targetEnd":end,"score":max(item["waveScore"],item["envelopeScore"]),
                            "source":"verified-"+item["referenceTrack"],
                            "instrument":label})
        report.append({"track":label,"status":"verified" if occupied else "no-evidence",
                       "rms":level,"checked":len(pool),
                       "bestWaveScore":max((c["waveScore"] for c in pool),default=0),
                       "bestSpectralScore":max((c["spectralScore"] for c in pool),default=0),
                       "bestEnvelopeScore":max((c["envelopeScore"] for c in pool),default=0)})
    return {
        "analysis":"instrument-alignment-audit-v2",
        "period":round(period,4) if period else None, "coverage":"whole",
        "tracks":report,"matches":sorted(matched,key=lambda m:m["targetStart"]),
    }


if __name__ == "__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("reference",type=Path)
    parser.add_argument("target",type=Path)
    parser.add_argument("--checkpoint",type=Path,required=True)
    parser.add_argument("--output-dir",type=Path,required=True)
    args=parser.parse_args()
    from separate_recording import separate
    ref=args.output_dir/"reference"
    target=args.output_dir/"target"
    for file,directory in ((args.reference,ref),(args.target,target)):
        separate(file,args.checkpoint,directory)
    result=build_audit(ref,target)
    (args.output_dir/"alignment.json").write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n")
    print(json.dumps(result,ensure_ascii=False,indent=2))
