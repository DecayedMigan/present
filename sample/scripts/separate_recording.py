"""Separate a local recording into aligned vocals, accompaniment and drums."""
import argparse
import hashlib
from pathlib import Path
import subprocess

import numpy as np
from scipy.io import wavfile
import torch

from demucs.apply import apply_model
from demucs.states import load_model

HTDEMUCS_SHA256 = {
    "8726e21a993978c7ba086d3872e7608d7d5bfca646ca4aca459ffda844faa8b4",
    "34c22ccb381c6f9fdbf324f04e1e2fe21aaaf293f5ded163a162697ff9a02ddd",
}


def separate(recording, checkpoint, output, limit=None):
    digest = hashlib.file_digest
    with Path(checkpoint).open("rb") as file:
        if digest(file, "sha256").hexdigest() not in HTDEMUCS_SHA256:
            raise ValueError("请使用校验通过的官方 HTDemucs 权重。")
    package = torch.load(checkpoint, map_location="cpu", weights_only=False)
    model = load_model(package)
    model.eval()
    rate = model.samplerate
    command = ["ffmpeg", "-nostdin", "-v", "error", "-i", str(recording),
               "-ac", "2", "-ar", str(rate)]
    if limit is not None:
        command += ["-t",str(limit)]
    command += ["-f","f32le","pipe:1"]
    data = np.frombuffer(subprocess.check_output(command), dtype="<f4").reshape(-1,2).T.copy()
    waveform = torch.from_numpy(data)
    mono = waveform.mean(0)
    mean, scale = mono.mean(), mono.std().clamp_min(1e-6)
    device = "cuda" if torch.cuda.is_available() else "cpu"
    with torch.inference_mode():
        normalized = (waveform - mean) / scale
        stems = apply_model(model, normalized.unsqueeze(0), device=device, shifts=0,
                            split=True, overlap=.25, progress=True)[0].cpu().numpy()
    result = {name: stem.T * scale.item() for name,stem in zip(model.sources,stems,strict=True)}
    result["instrumental"] = sum(track for key,track in result.items() if key != "vocals")
    output.mkdir(parents=True,exist_ok=True)
    written = ("vocals","instrumental","drums") if "piano" not in result else tuple(result)
    for name in written:
        wavfile.write(output / (name + ".wav"),rate,result[name])
    return {"device":device,"seconds":len(data.T)/rate,"sampleRate":rate}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("audio",type=Path)
    parser.add_argument("--checkpoint",type=Path,required=True)
    parser.add_argument("--output",type=Path,required=True)
    args=parser.parse_args()
    print(separate(args.audio,args.checkpoint,args.output))
