"""Analyze the exact audio served by the sampler. Times are in seconds."""
import json
import sys
import librosa
import numpy as np


def analyze(path):
    y, sr = librosa.load(path, sr=None)
    tempo, _ = librosa.beat.beat_track(y=y, sr=sr)
    frames = librosa.onset.onset_detect(y=y, sr=sr, backtrack=True)
    return dict(bpm=round(float(np.asarray(tempo).item()), 1),
                autoMarkers=np.round(librosa.frames_to_time(frames, sr=sr), 3).tolist())


if __name__ == "__main__":
    print(json.dumps(analyze(sys.argv[1]), indent=2))
