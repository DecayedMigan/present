"""Render sample phrases outside the playback clock for clean edits and seeking."""
from concurrent.futures import ThreadPoolExecutor
import math
import subprocess

import numpy as np
from scipy.io import wavfile

RATE = 44100


def validate(spec):
    if not isinstance(spec, list) or not 1 <= len(spec) <= 160:
        raise ValueError("请选择有效的待渲染片段。")
    total = 0
    for clip in spec:
        start, end, speed, pitch = (float(clip[key]) for key in ("start","end","speed","pitch"))
        if not (0 <= start < end and math.isfinite(end) and .5 <= speed <= 1.65 and -12.5 <= pitch <= 12.5):
            raise ValueError("片段参数超出渲染范围。")
        total += (end-start)/speed
    if total > 450:
        raise ValueError("渲染音频超出时长上限。")


def render_batch(path, spec, output):
    validate(spec)
    def render(clip):
        start,end,speed,pitch = (float(clip[key]) for key in ("start","end","speed","pitch"))
        duration=(end-start)/speed
        ratio=2**(pitch/12)
        processing = (
            f"rubberband=tempo={speed}:pitch={ratio}:pitchq=quality:channels=together"
            if abs(ratio-speed) > .0005 else f"asetrate={RATE*speed},aresample={RATE}"
        )
        frames = max(1,round(duration*RATE))
        # Warm up the stretcher on real source audio, with a release handle
        # after the edit. Crop its output back to the exact timeline length.
        lead = min(start,.24*speed)
        trail = .16*speed
        first = round(lead/speed*RATE)
        last = first+frames
        chain = (f"aresample={RATE},atrim=duration={end-start+lead+trail},"
                 f"{processing},apad=whole_len={last},atrim=start_sample={first}:end_sample={last}")
        command=["ffmpeg","-nostdin","-v","error","-ss",str(start-lead),"-i",str(path),
                 "-af",chain,"-ac","2","-ar",str(RATE),"-f","f32le","pipe:1"]
        result=subprocess.run(command,check=True,capture_output=True,timeout=45)
        data=np.frombuffer(result.stdout,dtype="<f4").reshape(-1,2)
        if len(data) != frames:
            raise ValueError("渲染后的片段长度无效。")
        return data
    with ThreadPoolExecutor(max_workers=4) as workers:
        parts=list(workers.map(render,spec))
    wavfile.write(output,RATE,np.concatenate(parts))
