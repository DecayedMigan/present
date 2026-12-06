"""Fit a small drum-event filter on labelled mixtures, with split-isolated audio."""
import argparse
import json
from pathlib import Path

import numpy as np
import onnxruntime as ort
import torch
from scipy import signal
from torch import nn

from transcribe_drums import (CLASS_ROWS, RATE, ROWS, accept_event, decode_pcm, event_candidates,
                              event_features, filter_probability)

WIDTH = 5 * 5 + 8 + 3


def examples(session, spec, rng, count):
    backgrounds = [decode_pcm(item) for item in spec["backgrounds"]]
    kits = {row:[decode_pcm(path) for path in spec["drums"][row]] for row in ROWS}
    for i in range(count):
        source = backgrounds[i % len(backgrounds)]
        offset = rng.integers(0, len(source)-RATE*5+1)
        pcm = source[offset:offset+RATE*5].copy()
        pcm *= rng.uniform(.24,.85) / max(.15,abs(pcm).max())
        truth = {row:[] for row in ROWS}
        bpm = rng.uniform(72,140)
        grid = np.arange(.28,4.7,15/bpm)
        for row, chance, strength in zip(ROWS,[.28,.22,.59],[.38,.35,.19],strict=True):
            for t in grid:
                if i % 5 == 0 or rng.random() > chance:
                    continue
                when = float(t+rng.uniform(-.015,.015))
                hit = kits[row][rng.integers(len(kits[row]))]
                hit = signal.resample(hit, round(len(hit)*rng.uniform(.93,1.06)))
                pos=round(when*RATE)
                hit=hit[:len(pcm)-pos]
                pcm[pos:pos+len(hit)] += hit * strength * rng.uniform(.55,1.45)
                truth[row].append(when)
        np.clip(pcm,-1,1,out=pcm)
        yield truth, extract_events(session, pcm)


def extract_events(session, pcm):
    activations, = session.run(["activations"], {"waveform": pcm[None,:]})
    events = []
    for cls,frame,score,prominence in event_candidates(activations[0],threshold=.08):
        row = CLASS_ROWS[cls]
        if row in ROWS:
            features = event_features(activations[0], pcm, frame, cls)
            events.append((row, frame / 100, prominence, features))
    return events


def annotated_examples(session, files):
    labels = {"KD":"kick", "SD":"snare", "HH":"closedHat"}
    for file in files:
        references = {row:[] for row in ROWS}
        for line in Path(file["annotations"]).read_text().splitlines():
            onset, key = line.split()
            if key in labels:
                references[labels[key]].append(float(onset))
        pcm = decode_pcm(file["audio"])
        for offset in range(0,len(pcm),8*RATE):
            part = pcm[offset:offset+8*RATE]
            if len(part) < RATE:
                continue
            time = offset/RATE
            truth = {row:[t-time for t in times if time<=t<time+len(part)/RATE]
                     for row,times in references.items()}
            yield truth, extract_events(session, part)


def metrics(examples, gate):
    tp = fp = misses = 0
    for truth, events in examples:
        remaining = {row:timings.copy() for row,timings in truth.items()}
        for row,time,prominence,x in events:
            if not gate(row,prominence,x):
                continue
            times = remaining[row]
            candidates = [(abs(t-time),j) for j,t in enumerate(times) if abs(t-time)<=.05]
            if candidates:
                tp += 1
                times.pop(min(candidates)[1])
            else:
                fp += 1
        misses += sum(map(len,remaining.values()))
    precision = tp / max(1,tp+fp)
    recall = tp / max(1,tp+misses)
    return {"tp":tp,"fp":fp,"misses":misses,"precision":precision,"recall":recall,
            "f1":2*tp/max(1,2*tp+fp+misses)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest",type=Path)
    parser.add_argument("model")
    parser.add_argument("--output",type=Path,required=True)
    args = parser.parse_args()
    specs=json.loads(args.manifest.read_text())
    rng=np.random.default_rng(414)
    torch.manual_seed(414)
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 1
    session=ort.InferenceSession(args.model,opts,providers=["CPUExecutionProvider"])
    train=list(examples(session,specs["train"],rng,160))
    train.extend(annotated_examples(session,specs["train"].get("annotated",[])))
    validation=list(annotated_examples(session,specs["validation"].get("annotated",[])))
    if not validation:
        validation=list(examples(session,specs["validation"],rng,36))
    test=list(annotated_examples(session,specs["test"].get("annotated",[])))
    if not test:
        test=list(examples(session,specs["test"],rng,48))
    x=[];y=[]
    for truth,events in train:
        for row,t,_,features in events:
            x.append(features)
            y.append(any(abs(ref-t)<=.05 for ref in truth[row]))
    x=np.stack(x)
    mean=x.mean(axis=0)
    std=np.maximum(.02,x.std(axis=0))
    device="cuda" if torch.cuda.is_available() else "cpu"
    X=torch.tensor((x-mean)/std,device=device)
    Y=torch.tensor(y,dtype=torch.float32,device=device)
    model=nn.Sequential(nn.Linear(WIDTH,32),nn.ReLU(),nn.Linear(32,1)).to(device)
    optimizer=torch.optim.AdamW(model.parameters(),lr=.002)
    for _ in range(20):
        for indices in torch.randperm(len(X),device=device).split(256):
            loss=nn.functional.binary_cross_entropy_with_logits(model(X[indices])[:,0],Y[indices])
            optimizer.zero_grad()
            loss.backward()
            optimizer.step()
    weights=[p.detach().cpu().numpy() for p in model.parameters()]
    gate={"mean":mean.tolist(),"std":std.tolist(),"weights":[w.tolist() for w in weights]}
    probabilities = [(truth, [(row,t,p,float(filter_probability(gate,x))) for row,t,p,x in events])
                     for truth,events in validation]
    candidates = [
        (float(threshold), margin)
        for threshold in np.arange(.3,.96,.05) for margin in (0, .08, .16, 1.0)
    ]
    gate["threshold"], gate["keepMargin"] = max(candidates, key=lambda pair: metrics(
        probabilities, lambda row,p,prob: accept_event(*pair,row,p,prob))["f1"])
    baseline={"kick":.22,"snare":.24,"closedHat":.22}
    results={"device":device,"threshold":gate["threshold"],"examples":len(x),
             "baseline":metrics(test,lambda row,p,x:p>=baseline[row]),
             "trained":metrics(test,lambda row,p,x:accept_event(
                 gate["threshold"],gate["keepMargin"],row,p,filter_probability(gate,x))),
             "keepMargin":gate["keepMargin"]}
    args.output.write_text(json.dumps(gate))
    print(json.dumps(results,indent=2))


if __name__ == "__main__":
    main()
