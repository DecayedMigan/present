"""Build editable sample cuts and drum events from time-aligned stems."""
import argparse
import json
from pathlib import Path

import numpy as np
from scipy import signal
from scipy.io import wavfile

from accompaniment_alignment import reconstruct_accompaniment
from repeated_opening import infer_roll
from short_cut_alignment import polish_opening
from transcribe_drums import RATE, choose_bar, decode_pcm, detect, drum_session, predict


def calibrate_drum_levels(pcm, hits):
    kit = Path(__file__).resolve().parents[2] / "public/sample/audio/kit/heavy"
    ranges = {"kick": (35,130), "snare": (145,1800), "closedHat": (5600,10500),
              "tom": (85,390), "crash": (4500,10000)}
    files = {"kick":"kick", "snare":"snare", "closedHat":"closedHat", "tom":"tom", "crash":"crash"}
    for row, band in ranges.items():
        group = [hit for hit in hits if hit["row"] == row]
        if not group:
            continue
        rate, wave = wavfile.read(kit / (files[row]+".wav"))
        samples = wave.astype(np.float32)/32768
        if samples.ndim == 2:
            samples = samples.mean(axis=1)
        template = signal.sosfilt(signal.butter(2,band,fs=rate,btype="bandpass",output="sos"),samples)
        calibration = np.sqrt(np.mean(template[:round(.045*rate)]**2))
        broadband = np.sqrt(np.mean(samples[:round(.085*rate)]**2))
        # The drum bus boosts 9 dB and the project fader supplies -14 dB.
        filtered = signal.sosfilt(signal.butter(2,band,fs=RATE,btype="bandpass",output="sos"),pcm)
        for hit in group:
            start = round(hit["time"]*RATE)
            window = filtered[start:start+round(.045*RATE)]
            level = np.sqrt(np.mean(window**2)) if len(window) else 0
            body = pcm[start:start+round(.085*RATE)]
            loudness = np.sqrt(np.mean(body**2)) if len(body) else 0
            scale = min(level/max(.001,calibration*.562),loudness/max(.001,broadband*.562))
            hit["velocity"] = round(float(np.clip(scale,.004,1)),3)


def drum_track(path, model, bpm=None):
    session = drum_session(model)
    if bpm is None:
        _, bpm = choose_bar(path,session,0,None)
    pcm = decode_pcm(path)
    hits = []
    for offset in range(0, len(pcm), 10*RATE):
        left = max(0, offset - RATE//2)
        right = min(len(pcm), offset+10*RATE+RATE//2)
        data = pcm[left:right]
        if len(data) < RATE//2:
            continue
        activations=predict(session,data)
        for hit in detect(activations,(offset-left)/RATE,min(10,(len(pcm)-offset)/RATE)):
            if hit["time"] < 0 and offset:
                continue
            index=offset+round(hit["time"]*RATE)
            frame=pcm[max(0,index-RATE//200):min(len(pcm),index+RATE//20)]
            if not len(frame):
                continue
            rms=float(np.sqrt(np.mean(frame**2)))
            if rms < .003:
                continue
            hits.append({"row":hit["row"],"time":round(max(0,index)/RATE,3),"level":rms})
    calibrate_drum_levels(pcm,hits)
    return bpm,[{"row":h["row"],"time":h["time"],"velocity":h["velocity"]}
                for h in sorted(hits,key=lambda h:h["time"])]


def build_project(reference, stems, model, *, bpm=None, reference_backing=None, source_only=False):
    bpm, drums = drum_track(stems/"drums.wav",model,bpm)
    matches = reconstruct_accompaniment(reference,stems/"instrumental.wav",stems/"drums.wav",bpm,
                                         reference_bed=reference_backing)
    donor = reference if source_only else (reference_backing or reference)
    matches, roll_start = infer_roll(donor,stems/"instrumental.wav",matches,bpm)
    matches, repeat_start = polish_opening(reference_backing or reference,stems/"instrumental.wav",
                                         stems/"drums.wav",matches,bpm)
    if reference_backing and not source_only:
        matches = [{**clip,"source":"backing"} for clip in matches]
    return {"matches":matches,"drums":[] if source_only else drums,"bpm":bpm,
            "automaticRollStart":roll_start,"tripletStart":repeat_start,
            "analysis":"accompaniment-v5","rebuildVersion":"donor-v5"}


if __name__ == "__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("reference",type=Path)
    parser.add_argument("--stems",type=Path,required=True)
    parser.add_argument("--model",type=Path,required=True)
    parser.add_argument("--output",type=Path,required=True)
    parser.add_argument("--bpm",type=float)
    parser.add_argument("--reference-backing",type=Path)
    parser.add_argument("--source-only",action="store_true")
    args=parser.parse_args()
    project=build_project(args.reference,args.stems,args.model,
                          bpm=args.bpm,reference_backing=args.reference_backing,
                          source_only=args.source_only)
    args.output.write_text(json.dumps(project, indent=2, ensure_ascii=False)+"\n")
