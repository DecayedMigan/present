"""Turn one bar of a local recording into a draft for the step sequencer."""
import argparse
import json
import math
from pathlib import Path
import subprocess

import numpy as np
import onnxruntime as ort

RATE = 44100
CLASS_ROWS = ("kick", "snare", "tom", "closedHat", "crash")
THRESHOLDS = (0.22, 0.24, 0.32, 0.22, 0.30)


def read_bar(path, start, duration):
    context = 0.3
    offset = max(0, start - context)
    command = [
        "ffmpeg", "-nostdin", "-v", "error", "-ss", str(offset), "-i", path,
        "-t", str(start - offset + duration + context), "-ac", "1", "-ar",
        str(RATE), "-f", "f32le", "pipe:1",
    ]
    pcm = np.frombuffer(subprocess.check_output(command), dtype="<f4")
    if len(pcm) < round((start - offset + duration) * RATE) - 1:
        raise ValueError("音频长度不足，无法截取所选的完整一小节")
    # Keep the bar boundary on the model's 10 ms frame grid. Use actual
    # neighbouring audio where available and zero padding at file boundaries.
    left_pad = round((context - (start - offset)) * RATE)
    right_pad = max(0, math.ceil((2 * context + duration) * RATE) - left_pad - len(pcm))
    return np.pad(pcm, (left_pad, right_pad)), context


ROWS = ("kick", "snare", "closedHat")


def event_features(activations, pcm, frame, class_index):
    frames = np.clip(frame+np.arange(-4, 5, 2), 0, len(activations)-1)
    index = frame * 441
    window = np.pad(pcm[max(0, index-441):index+2205],
                    (max(0, 441-index), max(0, index+2205-len(pcm))))
    frequencies = np.fft.rfftfreq(len(window), 1/RATE)
    power = abs(np.fft.rfft(window*np.hanning(len(window))))**2
    bounds = [0, 65, 120, 240, 500, 1300, 3300, 8000, 22051]
    bands = [np.log1p(power[(frequencies>=a) & (frequencies<b)].sum()) for a,b in zip(bounds,bounds[1:])]
    one_hot = [CLASS_ROWS[class_index] == row for row in ROWS]
    return np.asarray([*activations[frames].ravel(), *bands, *one_hot], dtype=np.float32)


def decode_pcm(path):
    command = ["ffmpeg", "-nostdin", "-v", "error", "-i", str(path),
               "-ac", "1", "-ar", str(RATE), "-f", "f32le", "pipe:1"]
    return np.frombuffer(subprocess.check_output(command), dtype="<f4")


def event_candidates(activations, threshold=.08):
    for cls, values in enumerate(activations.T):
        last = -3
        for frame, score in enumerate(values):
            if score < threshold or frame <= last+2:
                continue
            average = np.mean(values[max(0,frame-10):frame+2])
            prominence = score-average
            if prominence >= threshold and score == max(values[max(0,frame-2):frame+2]):
                last=frame
                yield cls,frame,float(score),float(prominence)


def filter_probability(model, features):
    w1,b1,w2,b2 = model["weights"]
    x=(features-model["mean"])/model["std"]
    logit=(w2 @ np.maximum(0,w1 @ x+b1)+b2)[0]
    return 1/(1+np.exp(-np.clip(logit,-40,40)))


def accept_event(threshold, margin, row, prominence, probability):
    return (prominence >= THRESHOLDS[CLASS_ROWS.index(row)] + margin
            or probability >= threshold)


def detect(activations, origin, duration, pcm=None, event_filter=None):
    if event_filter is not None:
        for cls,frame,score,prominence in event_candidates(activations):
            row=CLASS_ROWS[cls]
            time=frame/100-origin
            if not -.025 <= time < duration:
                continue
            if row in ROWS:
                probability = filter_probability(event_filter,event_features(activations,pcm,frame,cls))
                if not accept_event(event_filter["threshold"], event_filter.get("keepMargin", 1),
                                    row, prominence, probability):
                    continue
            elif prominence < THRESHOLDS[cls]:
                continue
            yield {"row":row,"time":round(time,3),"score":round(score,4)}
        return

    for row, threshold, values in zip(CLASS_ROWS, THRESHOLDS, activations.T, strict=True):
        last = -3
        for frame, score in enumerate(values):
            time = frame / 100 - origin
            if time < -0.025 or time >= duration or frame <= last + 2:
                continue
            average = np.mean(values[max(0, frame - 10):frame + 2])
            if score >= average + threshold and score == max(values[max(0, frame - 2):frame + 2]):
                last = frame
                yield {"row": row, "time": round(time, 3), "score": round(float(score), 4)}


def drum_session(model):
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 1
    return ort.InferenceSession(model, opts, providers=["CPUExecutionProvider"])


def predict(session, pcm):
    activations, = session.run(["activations"], {"waveform": pcm[None, :]})
    return activations[0]


def choose_bar(audio, session, start, bpm):
    # Estimate the grid from a stretch of the recording, then select a bar
    # with repeated kick/snare evidence instead of always using its intro.
    end = 76
    command = ["ffmpeg", "-nostdin", "-v", "error", "-ss", str(start), "-i", str(audio),
               "-t", str(end), "-ac", "1", "-ar", str(RATE), "-f", "f32le", "pipe:1"]
    pcm = np.frombuffer(subprocess.check_output(command), dtype="<f4")
    hits = []
    for offset in range(0,len(pcm),8*RATE):
        left=max(0,offset-RATE//2)
        right=min(len(pcm),offset+8*RATE+RATE//2)
        data=pcm[left:right]
        if len(data) < RATE:
            continue
        hits.extend((offset/RATE+h["time"],h["row"],h["score"])
                    for h in detect(predict(session,data),(offset-left)/RATE, min(8,(len(pcm)-offset)/RATE))
                    if h["time"] >= 0)
    rhythmic = [(time, row, score) for time,row,score in hits if row in ROWS]
    if len(rhythmic) < 6:
        raise ValueError("所选音频段落鼓击太少。请选择鼓声清楚的段落，或指定小节起点。")
    times = np.asarray([time for time,_,_ in rhythmic])
    weights = np.asarray([score * (1 if row in {"kick","snare"} else .33)
                          for _,row,score in rhythmic])
    if bpm is None:
        tempos = np.arange(65,151,.05)
        angles = times[None,:]*tempos[:,None]*np.pi/30
        # Half-time hip-hop is commonly counted as 70–110 BPM.
        pulse = abs(np.exp(1j*angles) @ weights) + .35*abs(np.exp(2j*angles) @ weights)
        bpm = float(tempos[np.argmax(pulse)])
    period=60/bpm
    kicks=[time for time,row,_ in rhythmic if row=="kick"]
    candidates=kicks or [float(t) for t in times]
    def quality(anchor):
        bar = [(time,row,score) for time,row,score in rhythmic
               if anchor-.028 <= time < anchor+4*period-.050]
        cells = {row:set() for row in ROWS}
        for time,row,_ in bar:
            grid=(time-anchor)/period
            if abs(grid-round(grid*4)/4) <= .10:
                cells[row].add(round(4*grid))
        # A usable four-beat bar has a backbeat, kick, and hat anchors.
        snare=sum(any(abs(cell-beat)<=1 for cell in cells["snare"]) for beat in (4,12))
        return (3*snare + min(3,len(cells["kick"])) + .22*min(10,len(cells["closedHat"])),
                -anchor)
    full = [t for t in candidates if t+4*period <= len(pcm)/RATE]
    if not full:
        raise ValueError("音频不足一小节，请调整起点或 BPM。")
    return start+max(full,key=quality),round(bpm,1)


def make_draft(audio, model, start, bpm, event_filter=None, auto=False):
    if not (math.isfinite(start) and start >= 0 and (bpm is None or 30 <= bpm <= 300)):
        raise ValueError("需要非负的一拍起点，以及 30–300 BPM")
    session = drum_session(model)
    if auto:
        start,bpm = choose_bar(audio,session,start,bpm)
    if bpm is None:
        raise ValueError("请输入 BPM，或启用自动寻找小节。")
    step = 15 / bpm
    pcm, origin = read_bar(audio, start, 16 * step)
    hits = sorted(detect(predict(session,pcm), origin, 16 * step, pcm, event_filter), key=lambda hit: hit["time"])
    masks = dict.fromkeys(CLASS_ROWS, 0)
    for hit in hits:
        cell = max(0, math.floor(hit["time"] / step + 0.5))
        if cell < 16:
            masks[hit["row"]] |= 1 << cell
    return {
        "format": "tw-sampler-drum-draft-v1", "bpm": bpm,
        "startSeconds": start, "pattern": masks, "hits": hits,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("audio")
    parser.add_argument("--model", required=True, help="ADTOF Frame_RNN ONNX with embedded frontend")
    parser.add_argument("--start", type=float, required=True, help="First beat of the chosen bar, in seconds")
    parser.add_argument("--bpm", type=float)
    parser.add_argument("--auto",action="store_true")
    parser.add_argument("--event-filter", type=Path, help="Optional trained drum-event filter")
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if not (math.isfinite(args.start) and args.start >= 0 and (args.bpm is None and args.auto or args.bpm is not None and 30 <= args.bpm <= 300)):
        parser.error("需要非负的一拍起点，以及 30–300 BPM")
    event_filter = json.loads(args.event_filter.read_text()) if args.event_filter else None
    draft = make_draft(args.audio, args.model, args.start, args.bpm, event_filter, args.auto)
    args.output.write_text(json.dumps(draft, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
