"""Find real retriggers from waveform recurrence and play them from the donor."""
import numpy as np
from scipy import ndimage, signal

from match_samples import BINS_PER_SEMITONE, FPS, RATE, decode, fingerprint
from short_cut_alignment import STEP, BINS, normalize, replace_window, spectra


def discover_fragment(reference, target, anchor, bpm):
    source = fingerprint(decode(reference,0,36))
    mix = fingerprint(decode(target,0,40))[40:-40]
    speed,pitch = anchor["speed"],anchor["pitch"]
    if anchor["targetEnd"] >= 36 or anchor["sourceEnd"] >= 33:
        return None
    mix /= np.maximum(np.linalg.norm(mix,axis=0),.35)
    begin=max(0,round((anchor["targetEnd"]-3)*FPS))
    terminal=min(mix.shape[1],round((anchor["targetEnd"]+1.7)*FPS))
    query=mix[:,begin:terminal]
    period=60/bpm
    bins=np.arange(40,source.shape[0]-40)[:,None]-pitch*BINS_PER_SEMITONE
    best=None
    for start in np.arange(max(0,anchor["sourceEnd"]-3.0),anchor["sourceEnd"]-.1,.04):
        for count in (5,6,7,8):
            if query.shape[1]<count+5:
                continue
            f,t=np.broadcast_arrays(bins,(start*FPS+np.arange(count)*speed)[None,:])
            pattern=ndimage.map_coordinates(source,(f,t),order=1)
            pattern/=np.maximum(np.linalg.norm(pattern,axis=0),.35)
            scores=np.mean([pattern[:,i]@query[:,i:query.shape[1]-count+i+1]
                            for i in range(count)],axis=0)
            peaks=signal.find_peaks(scores,height=.83,distance=max(5,count))[0]
            for p in peaks:
                offsets=(peaks-p)/FPS/period
                close=np.abs(offsets-np.round(offsets))<=.10
                triplet=peaks[close & (np.abs(offsets)<=2.13)]
                if len(triplet)!=3 or np.max(np.abs(np.diff(triplet)/FPS-period))>.085:
                    continue
                quality=float(np.mean(scores[triplet]))+.002*count
                if best is None or quality>best[0]:
                    best=(quality,float(start),count,[(begin+int(i))/FPS for i in triplet])
    return best


def filtered(samples):
    return [signal.sosfiltfilt(signal.butter(3,band,fs=RATE,btype="bandpass",output="sos"),samples)
            for band in ((160,750),(750,1900),(1900,3750))]


def repeat_peaks(bands, start, end, beat):
    width = round(.065*RATE)
    scale = []
    for audio in bands:
        power = np.r_[0,np.cumsum(audio**2)]
        scale.append(power[width:]-power[:-width])
    best = None
    for at in range(start,end,round(.008*RATE)):
        proportions = []
        for audio,power in zip(bands,scale,strict=True):
            probe = audio[at:at+width]
            if len(probe) != width:
                return best
            response = signal.correlate(audio,probe,mode="valid",method="fft")
            proportions.append(response/np.sqrt(np.maximum(1e-10,power*(probe@probe))))
        values = np.asarray(proportions)
        agreement = np.mean(values,axis=0)
        peaks = signal.find_peaks(agreement,height=.86,distance=round(.067*RATE))[0]
        peaks = peaks[(np.min(values[:,peaks],axis=0)>=.68)&(peaks>=at-round(.08*RATE))]
        if len(peaks)<3 or abs(peaks[0]-at)>round(.025*RATE):
            continue
        # Require this same sample to recur on the beat. Other strong peaks
        # represent additional attacks at their own measured times.
        if not any(abs((other-peaks[0])/RATE-beat)<.018 for other in peaks[1:]):
            continue
        key = (len(peaks),float(np.mean(agreement[peaks])))
        if best is None or key>best[0]:
            best = (key,peaks)
    return best


def shared_attack(bands, peaks):
    width = round(.024*RATE)
    step = round(.004*RATE)
    offset = 0
    for frame in range(-step,-round(.16*RATE),-step):
        starts = peaks+frame-width//2
        if starts[0] < 0:
            break
        segments = np.stack([np.stack([audio[x:x+width] for x in starts]) for audio in bands])
        probe = segments[:,:1]
        score = np.sum(probe*segments[:,1:],axis=-1)
        scale = np.linalg.norm(probe,axis=-1)*np.linalg.norm(segments[:,1:],axis=-1)
        if np.median(score/np.maximum(1e-9,scale))<.74:
            break
        offset = frame
    return peaks+offset


def donor_attack(reference, target, start, source_hint, speed, pitch):
    begin = max(0,source_hint-.52)
    source = decode(reference,begin,1.48)
    before = .08
    window = target[max(0,round((start-before)*RATE)):round((start+.40)*RATE)]
    if min(len(source),len(window))<round(.46*RATE):
        return None
    indices = np.arange(round(.106/STEP),round(.395/STEP))
    phases = indices*STEP-before
    trials = np.arange(max(0,source_hint-.35),source_hint+.20,.003)
    scores = np.zeros(len(trials))
    for span,weight in ((.05,.42),(.105,.58)):
        donor = spectra(source,span)
        query = normalize(spectra(window,span)[:,indices])
        f = np.arange(donor.shape[0])[:,None,None]-pitch*BINS
        t = ((trials-begin)[:,None]+phases[None,:]*speed)[None,:,:]/STEP
        aligned = ndimage.map_coordinates(donor,np.broadcast_arrays(f,t),order=1)
        aligned /= np.maximum(.28,np.linalg.norm(aligned,axis=0))
        scores += weight*np.sum(query[:,None,:]*aligned,axis=(0,2))/len(indices)
    i = int(np.argmax(scores))
    return float(trials[i]),float(scores[i])


def infer_roll(reference,instrumental,matches,bpm):
    anchor=next((c for c in matches if c["targetEnd"]-c["targetStart"]>=8),None)
    if not anchor:
        return matches,None
    found=discover_fragment(reference,instrumental,anchor,bpm)
    if not found:
        return matches,None
    _,center,_,anchors=found
    speed,pitch=anchor["speed"],anchor["pitch"]
    origin = max(0,anchors[0]-.55)
    target = decode(instrumental,origin,anchors[-1]+.67-origin)
    if len(target)<RATE:
        return matches,None
    bands = filtered(target)
    probes = repeat_peaks(bands,max(round(.10*RATE),round((anchors[0]-.26-origin)*RATE)),
                          round((anchors[0]+.07-origin)*RATE),60/bpm)
    if probes is None:
        return matches,None
    (_,evidence),peaks = probes
    starts = shared_attack(bands,peaks)
    fitted = donor_attack(reference,target,starts[0]/RATE,
                          center+(origin+starts[0]/RATE-anchors[0])*speed,speed,pitch)
    if fitted is None or fitted[1]<.74:
        return matches,None
    source,score = fitted
    width=round(.035*RATE)
    full=np.sqrt(np.convolve(target*target,np.ones(width)/width,mode="same"))
    base=int(starts[0])
    release=min(base+round(.64*RATE),int(starts[1])-round(.025*RATE))
    rel=full[base:release]
    active=np.flatnonzero(rel>max(.019,float(rel.max())*.13))
    if not len(active):
        return matches,None
    decay=min(.61,(active[-1]+round(.03*RATE))/RATE)
    times=[origin+float(x)/RATE for x in starts]
    next_cut=next((m["targetStart"] for m in matches if m["targetStart"]>times[-1]+.22),
                  times[-1]+decay)
    roll=[]
    for t,end in zip(times,[*times[1:],next_cut],strict=True):
        finish=min(t+decay,end)
        roll.append({"sourceStart":round(source,6),"sourceEnd":round(source+(finish-t)*speed,6),
                     "targetStart":round(t,6),"targetEnd":round(finish,6),"speed":speed,
                     "pitch":pitch,"score":round(score,3),"short":True,"inferredRoll":True,
                     "repeatAgreement":round(evidence,3)})
    return replace_window(matches,times[0],next_cut,roll),round(times[0],6)
