"""Run from the project root after preparing the audio excerpts."""
from pathlib import Path
import json
from analyze_onsets import analyze

assets = Path(__file__).resolve().parents[2] / "public" / "sample"
tracks = {}
for key, title, style, context in [
    ('qingshunv', '轻熟女 27', 'boombap', '2010 年代的台北都市叙事里，《我只在乎你》的旋律唤起跨世代的听歌记忆。试着重复短句，再把尾音移低，听熟悉的抒情旋律如何改变重音。'),
    ('xiaoxiong', '关于小熊', 'jazzhop', '2009 年的《关于小熊》把爵士音色带入台湾轻饶舌的私密叙事。留意 Ben Webster 乐句里的呼吸与停顿，听它们在循环中怎样为说唱留出空间。')]:
    path = f'audio/samples/{key}_inst.mp3'
    data = analyze(str(assets / path))
    onsets = data.pop("autoMarkers")
    if key == 'qingshunv':
        tracks[key] = dict(title=title, audioUrl=path, excerptStart=12,
                           originalUrl=f"audio/originals/{key}.mp3", referenceUrl=None,
                           drumStyle=style, culturalContext=context,
                           producerUrl="data/qingshunv-producer.json", **data)
        continue
    bounds = [0]
    for t in onsets:
        if t - bounds[-1] >= 1:
            bounds.append(t)
        if len(bounds) == 5:
            break
    slices = [dict(id=f's{i}', name=name, key='QWER'[i], start=a, end=b,
                   pitch=[0, 0, -2, 2][i], speed=[1, 1, .95, 1.05][i])
              for i, (a, b, name) in enumerate(zip(bounds, bounds[1:], ['引子','主句','转折','尾奏']))]
    assert len(slices) == 4
    tracks[key] = dict(title=title, audioUrl=path, excerptStart=12, originalUrl=f"audio/originals/{key}.mp3", referenceUrl=None, drumStyle=style,
                       culturalContext=context, presetSlices=slices,
                       presetTimeline=['s0', 's1', 's1', 's3'], **data)
(assets / 'data/presets.json').write_text(json.dumps(tracks, ensure_ascii=False, indent=2))
