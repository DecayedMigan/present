"""Render a note library from transcribed pitches and measured instrument envelopes.

The input stems supply measurements only. The exported PCM is synthesized.
"""
import argparse
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

import numpy as np
from scipy import signal
from scipy.io import wavfile


RATE = 44100
ANALYSIS_RATE = RATE // 2
HOP = 220
HARMONICS = 16
INSTRUMENTS = {
    "bass": {"range": (28, 53), "minimum": .012, "attack": .013, "decay": .55, "sustain": .78},
    "guitar": {"range": (42, 83), "minimum": .011, "attack": .008, "decay": .32, "sustain": .46},
    "piano": {"range": (46, 85), "minimum": .007, "attack": .011, "decay": .35, "sustain": .53},
    "other": {"range": (46, 87), "minimum": .012, "attack": .045, "decay": .65, "sustain": .79},
}


def frequencies(note):
    return 440 * 2**((np.asarray(note)-69)/12)


def harmonic_tracks(pcm, kind, notes):
    window = 4096 if kind=="bass" else 2048
    bins, _, spectrum = signal.stft(pcm, ANALYSIS_RATE, nperseg=window, noverlap=window-HOP, nfft=8192)
    magnitude = np.abs(spectrum)
    partials = np.arange(1, HARMONICS+1)[None,:]
    midi = np.asarray(sorted(set(n["note"] for n in notes)))
    tones = frequencies(midi)[:,None] * partials
    best = np.zeros((len(midi), HARMONICS, magnitude.shape[1]),dtype=np.float32)
    # Small detuning and vibrato can move an overtone by more than one FFT bin.
    for shift in (-.16,-.08,0,.08,.16):
        positions = np.rint(tones*2**(shift/12)/(bins[1]-bins[0])).astype(int)
        proposed = magnitude[np.clip(positions,0,len(bins)-1)]
        best = np.maximum(best,proposed * (positions<len(bins))[:,:,None])
    return dict(zip(midi,best,strict=True))


def describe_notes(samples, notes, kind):
    lower,upper = INSTRUMENTS[kind]["range"]
    notes = [n for n in notes if lower <= n["note"] <= upper and n["confidence"]>=.24]
    if not notes:
        return []
    tracks = harmonic_tracks(samples,kind,notes)
    minimum = INSTRUMENTS[kind]["minimum"]
    result = []
    for row in sorted(notes,key=lambda n:n["start"]):
        start,end = row["start"],row["end"]
        a = max(0,round((start+.012)*ANALYSIS_RATE/HOP))
        b = max(a+1,round(end*ANALYSIS_RATE/HOP))
        data = tracks[row["note"]][:,a:b]
        if not data.size or end-start<.065:
            continue
        strength = np.sqrt(2*np.sum(data**2,axis=0))
        level = float(np.quantile(strength,.68))
        if level < minimum or np.quantile(data[0],.62)<minimum*.105:
            continue
        active = strength>=max(minimum*.47,level*.16)
        if np.count_nonzero(active)<2:
            continue
        profile=np.quantile(data[:,active],.63,axis=1)
        values={**row,"level":level,"profile":profile/np.maximum(1e-7,np.linalg.norm(profile))}
        result.append(values)
    if kind=="bass":
        # Keep the strongest part where the transcriber proposed octaves or
        # overlapping bass notes, then preserve their original attack times.
        mono=[]
        for n in result:
            if mono and n["start"] < mono[-1]["end"]-.04:
                last=mono[-1]
                if n["note"]==last["note"]:
                    last["end"]=max(last["end"],n["end"])
                    continue
                if n["level"] < .67*last["level"]:
                    continue
                last["end"]=min(last["end"],n["start"])
            mono.append(n)
        result=[n for n in mono if n["end"]-n["start"]>=.065]
    return result


def voice(note, duration, profile, kind):
    info=INSTRUMENTS[kind]
    t=np.arange(round(duration*RATE),dtype=np.float64)/RATE
    omega=2*np.pi*float(frequencies(note))
    rng=np.random.default_rng(note+1000*tuple(INSTRUMENTS).index(kind))
    phases=rng.uniform(0,2*np.pi,HARMONICS)
    primary=np.zeros(len(t))
    stereo=np.zeros(len(t))
    for i,(level,phase) in enumerate(zip(profile,phases,strict=True),start=1):
        if not level or omega*i>=np.pi*RATE:
            continue
        decay=np.exp(-t*np.sqrt(i)/info["decay"])
        envelope=info["sustain"]+(1-info["sustain"])*decay
        primary+=level*envelope*np.sin(omega*i*t+phase)
        # A quiet second string models the stereo width of plucked tones.
        if kind in ("guitar","piano"):
            stereo+=level*decay*np.sin(omega*i*t*1.0018+phase)
    rise=1-np.exp(-t/info["attack"])
    both=np.stack((primary+.13*stereo,primary-.13*stereo),axis=1)*rise[:,None]
    scale=max(.01,float(np.sqrt(np.mean(both**2))))
    return (both/scale*.13).astype(np.float32)


def rebuild(stems, note_dir, output, exact_length):
    output.mkdir(parents=True,exist_ok=True)
    records=[]
    samples=[]
    offset=0
    for kind,info in INSTRUMENTS.items():
        path=note_dir/(kind+"-notes.json")
        notes=json.loads(path.read_text())
        fs,stem=wavfile.read(stems/(kind+".wav"),mmap=True)
        if fs!=RATE:
            raise ValueError("Expected 44.1 kHz instrument stems")
        source=signal.resample_poly(stem.mean(axis=1),1,2)
        analyzed=describe_notes(source,notes,kind)
        library={}
        for number in sorted({n["note"] for n in analyzed}):
            group=[n for n in analyzed if n["note"]==number]
            neighbours=[n for n in analyzed if abs(n["note"]-number)<=4]
            profile=np.median([n["profile"] for n in group if n["level"]>=info["minimum"]*1.25]
                              or [n["profile"] for n in neighbours],axis=0)
            duration=max(n["end"]-n["start"] for n in group)+.025
            waveform=voice(number,duration,profile,kind)
            library[number]=(offset/RATE,(offset+len(waveform))/RATE)
            offset+=len(waveform)
            samples.append(waveform)
        events=[]
        for n in analyzed:
            start=max(0,n["start"])
            end=min(exact_length,n["end"])
            if end-start<.065:
                continue
            events.append({"note":n["note"],"start":round(start,6),"end":round(end,6),
                          "gain":round(min(2.2,n["level"]/.13),5)})
        records.append({"role":kind,"notes":library,"events":events})
    if not samples:
        raise ValueError("No supported instrument notes were found")
    with TemporaryDirectory() as temp:
        wav=Path(temp)/"synthetic-instruments.wav"
        wavfile.write(wav,RATE,np.concatenate(samples))
        subprocess.run(["ffmpeg","-nostdin","-v","error","-y","-i",str(wav),"-sample_fmt","s16",
                        str(output/"instruments.flac")],check=True,timeout=120)
    (output/"instruments.json").write_text(json.dumps(records,indent=2)+"\n")


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("stems",type=Path)
    parser.add_argument("note_directory",type=Path)
    parser.add_argument("output",type=Path)
    parser.add_argument("--duration",type=float,required=True)
    options=parser.parse_args()
    rebuild(options.stems,options.note_directory,options.output,options.duration)
