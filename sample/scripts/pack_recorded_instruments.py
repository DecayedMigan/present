"""Replace replayed notes and drum hits with independently recorded samples."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory

import numpy as np
from scipy.io import wavfile


RATE = 44100
SOURCE = "recorded-samples"
LANES = {6: "bass", 7: "guitar", 8: "piano", 9: "other"}
DRUMS = {"kick": "kick", "snare": "snare", "closedHat": "hh", "tom": "ltom", "crash": "crash"}
NAMES = {"kick": "底鼓", "snare": "军鼓", "hh": "闭镲", "ltom": "低嗵鼓", "crash": "吊镲"}
NOTE_VALUES = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
BANDS = np.array([35, 70, 120, 200, 360, 650, 1150, 1950, 3300, 5800, 10000, 18000])


def read_recording(path):
    command = ["ffmpeg", "-nostdin", "-v", "error", "-i", str(path), "-t", "8",
               "-ar", str(RATE), "-ac", "2", "-f", "f32le", "-"]
    audio = np.frombuffer(subprocess.check_output(command), dtype="<f4").reshape(-1, 2)
    if not len(audio):
        raise ValueError(f"Empty recording: {path}")
    power = np.mean(audio**2, axis=1)
    rms = np.sqrt(np.convolve(power, np.ones(192)/192, mode="same"))
    active = np.flatnonzero(rms >= max(.001, float(rms.max())*.055))
    if not len(active):
        raise ValueError(f"Silent recording: {path}")
    audio = audio[max(0, active[0]-60):]
    return (audio*.72/max(.001, np.abs(audio).max())).astype(np.float32)


def frequencies(note):
    return 440 * 2**((np.asarray(note)-69)/12)


def recorded_root(audio, nominal):
    # Some libraries number octaves differently. Cross-check the filename
    # against the recording's spectrum before using it as a pitch reference.
    mono = audio[round(.055*RATE):round(.43*RATE)].mean(axis=1)
    if len(mono) < 512:
        return nominal
    length = 65536
    magnitude = np.abs(np.fft.rfft(mono * np.hanning(len(mono)), n=length))
    candidates = np.asarray([nominal-12, nominal, nominal+12])
    freqs = frequencies(candidates)[:,None] * np.arange(1,9)[None,:]
    positions = np.round(freqs*length/RATE).astype(int)
    value = np.maximum.reduce([magnitude[np.clip(positions+i,0,len(magnitude)-1)] for i in (-2,-1,0,1,2)])
    score = value @ (1/np.arange(1,9)**.85)
    return int(candidates[int(np.argmax(score))])


def midi_from_name(name):
    match = re.search(r"([A-G])([♯♭]?)(-?\d+)$", name)
    if not match:
        raise ValueError(f"Missing pitch in {name}")
    note, accidental, octave = match.groups()
    return (int(octave)+1)*12 + NOTE_VALUES[note] + {"":0, "♯":1, "♭":-1}[accidental]


def rms(audio):
    return float(np.sqrt(np.mean(audio**2))) if len(audio) else 0.


def shape(audio):
    clip = audio[:round(.09*RATE)].mean(axis=1)
    power = abs(np.fft.rfft(clip*np.hanning(len(clip)), n=8192))**2
    bins = np.rint(BANDS*8192/RATE).astype(int)
    cumulative = np.r_[0.,np.cumsum(power)]
    return np.sqrt(np.maximum(0, cumulative[bins[1:]]-cumulative[bins[:-1]]))


def choose_drum(role, candidates, reference):
    weights = np.ones(len(BANDS)-1)
    if role=="kick":
        weights[5:]*=.38
    if role=="hh" or role=="crash":
        weights[:6]*=.22
    if role=="snare":
        weights[:2]*=.43
    target = shape(reference)*weights
    def similarity(item):
        signature = item["shape"]*weights
        return float((target@signature)/max(1e-9,np.linalg.norm(target)*np.linalg.norm(signature)))
    return max(candidates,key=similarity)


def pack(arrangement, manifest, stems, output):
    record = json.loads(arrangement.read_text())
    original_bank = {s["id"]:s for s in record["bank"]}
    candidates = {}
    for item in json.loads(manifest.read_text()):
        audio = read_recording(Path(item["path"]))
        role = item["role"]
        source = {**item, "audio":audio, "identity":hashlib.sha256(item["recording"].encode()).hexdigest()[:16]}
        if item["note"] is None:
            source["shape"] = shape(audio)
        else:
            source["root"] = recorded_root(audio,item["note"])
        candidates.setdefault(role,[]).append(source)

    rate, drum_reference = wavfile.read(stems/"drums.wav",mmap=True)
    if rate != RATE:
        raise ValueError("Expected a 44.1 kHz drum reference")
    bpm = record["mix"]["bpm"]
    bank = []
    clips = []
    packets = []
    stored = {}
    offset = 0
    for clip in record["clips"]:
        initial = original_bank[clip["sliceId"]]
        seconds = (clip["out"]-clip["in"])/initial["speed"]
        role = DRUMS.get(initial.get("drum"))
        start_time = clip["beat"]*60/bpm
        if role:
            begin = round(start_time*RATE)
            x = drum_reference[begin:begin+round(.085*RATE)]
            item = choose_drum(role,candidates[role],x)
            speed = 1.
            duration = min(len(item["audio"])/RATE, max(seconds,.11) if role=="hh" else seconds)
            # The drum reference estimates dynamics only. The actual hit
            # comes entirely from the licensed recorded kit.
            desired = min(.23, rms(x) * (.63 if role=="kick" else .38))
            name = NAMES[role]+" · 实录"
        elif initial.get("source")=="replayed-notes":
            role = LANES[clip["lane"]]
            note = midi_from_name(initial["name"])
            level = float(clip.get("gain",.25))
            style = "p" if level<.245 else ("f" if level>.51 else "mf")
            item = min(candidates[role],key=lambda i:abs(i["root"]-note)+.14*(i["style"]!=style))
            speed = float(2**((note-item["root"])/12))
            duration = min(seconds,len(item["audio"])/RATE/speed)
            desired = min(.19,level*.13)
            name = initial["name"]+" · 实录"
        else:
            # Keep any independently verified donor edits supplied by the
            # caller, without changing their source or cut coordinates.
            if initial["id"] not in stored:
                stored[initial["id"]] = initial
                bank.append(initial)
            clips.append(clip)
            continue

        key = (item["identity"], speed)
        sample = stored.get(key)
        if sample is None:
            sample = {"id":f"recorded-{len(bank)}","name":name,
                      "source":SOURCE,"start":offset/RATE,
                      "end":(offset+len(item["audio"]))/RATE,
                      "speed":speed,"pitch":float(12*np.log2(speed)),
                      "percussion":role in NAMES}
            bank.append(sample)
            stored[key] = sample
            packets.append(item["audio"])
            offset+=len(item["audio"])
        measure = min(round(duration*speed*RATE),round(.14*speed*RATE))
        amplitude = min(2.,desired/max(.008,rms(item["audio"][:measure])))
        clips.append({**{k:v for k,v in clip.items() if k!="velocity"},
                      "sliceId":sample["id"],"in":sample["start"],
                      "out":min(sample["end"],sample["start"]+duration*speed),"gain":round(amplitude,6)})
    if not packets:
        raise ValueError("No recorded samples were selected")
    output.mkdir(parents=True,exist_ok=True)
    with TemporaryDirectory() as temp:
        wav = Path(temp)/"recorded.wav"
        wavfile.write(wav,RATE,np.concatenate(packets))
        subprocess.run(["ffmpeg","-nostdin","-v","error","-y","-i",str(wav),"-sample_fmt","s16",
                        str(output/"recorded-instruments.flac")],check=True,timeout=120)
    (output/"recorded-layout.json").write_text(json.dumps({"bank":bank,"clips":clips},ensure_ascii=False)+"\n")


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("arrangement",type=Path)
    parser.add_argument("manifest",type=Path)
    parser.add_argument("stems",type=Path)
    parser.add_argument("output",type=Path)
    args=parser.parse_args()
    pack(args.arrangement,args.manifest,args.stems,args.output)
