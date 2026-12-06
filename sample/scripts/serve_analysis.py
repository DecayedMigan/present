"""Serve the built sampler and local audio-analysis endpoints on loopback."""
import argparse
import hashlib
import shutil
from urllib.parse import quote
from email.parser import BytesParser
from email.policy import default
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import math
from pathlib import Path
import subprocess
import tempfile
import threading
import uuid

from match_samples import compare

ROOT = Path(__file__).resolve().parents[2]
LIBRARY = {"轻熟女 27 展示源": "qingshunv.mp3", "关于小熊 展示源": "xiaoxiong.mp3"}
LIMIT = 48 * 1024 * 1024
WORK = threading.Semaphore(1)


def audio_file(folder, name):
    compressed = folder/(name+".flac")
    return compressed if compressed.is_file() else folder/(name+".wav")


def flac(source, destination):
    subprocess.run(["ffmpeg","-nostdin","-v","error","-i",str(source),
                    "-c:a","flac","-sample_fmt","s16",str(destination)],check=True,timeout=90)


class AnalysisHandler(SimpleHTTPRequestHandler):
    def reply(self, body, media="application/json", status=200):
        if media == "application/json":
            body = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", media)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/api/analysis-status":
            return self.reply({"sampleMatch": True, "drumDraft": bool(self.server.model),
                               "demo": self.server.demo is not None, "bearDemo": self.server.bear is not None,
                               "instrumentAudit": self.server.instrument_model is not None,
                               "stemAnalysis": self.server.demucs is not None or self.server.demo_project is not None})
        if self.path == "/api/demo-draft":
            if self.server.demo_project and self.server.demo_project.get("analysis")=="accompaniment-v5":
                return self.reply(self.demo_draft())
            return self.reply({"error":"本机未配置最终重建。"},status=404)
        if self.path == "/api/bear-draft":
            if self.server.bear_project:
                return self.reply(self.bear_draft())
            return self.reply({"error":"本机未配置《关于小熊》的重建。"},status=404)
        demo_files = {"/api/demo-reference": self.server.demo[0],
                      "/api/demo-target": self.server.demo[1]} if self.server.demo else {}
        if self.server.demo_stems:
            demo_files.update({"/api/demo-vocals": self.server.demo_stems / "vocals.wav",
                               "/api/demo-intro": self.server.demo_stems / "intro-vocals.wav",
                               "/api/demo-instrumental": audio_file(self.server.demo_stems,"instrumental"),
                               "/api/demo-drums": self.server.demo_stems / "drums.wav"})
        if self.server.bear:
            ref,target,stems,_=self.server.bear
            demo_files.update({"/api/bear-reference":ref,"/api/bear-target":target,
                               "/api/bear-instrumental":stems/"rough-backing.flac",
                               "/api/bear-vocals":stems/"lead.flac"})
        if self.server.bear_instruments:
            for group,folder in zip(("source","mix"),self.server.bear_instruments,strict=True):
                for stem in ("vocals","instrumental","piano","other"):
                    demo_files[f"/api/bear-{group}-{stem}"]=audio_file(folder,stem)
        parts=self.path.split("/")
        if len(parts)==4 and parts[1]=="analysis-audio":
            allowed={"verified-piano","verified-other","backing","instrumental"}
            token,kind=parts[2:]
            if len(token)==32 and all(c in "0123456789abcdef" for c in token) and kind in allowed:
                demo_files[self.path]=self.server.analysis_cache/token/(kind+".flac")
        path=demo_files.get(self.path)
        if path is None or not path.is_file():
            return super().do_GET()
        with path.open("rb") as audio:
            self.send_response(200)
            self.send_header("Content-Type", self.guess_type(path.name))
            self.send_header("Content-Length", str(path.stat().st_size))
            self.send_header("X-Audio-Filename", quote(path.name, safe=""))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            shutil.copyfileobj(audio, self.wfile)

    def pack_verified(self, result, reference, target):
        from reconstruct_project import drum_track
        bpm,notes=drum_track(target/"drums.wav",self.server.model)
        token=uuid.uuid4().hex
        folder=self.server.analysis_cache/token
        folder.mkdir()
        sources={kind:reference/(kind.removeprefix("verified-")+".wav")
                 for kind in {m["source"] for m in result["matches"]}}
        assets=[]
        for kind,path in sources.items():
            file=folder/(kind+".flac")
            flac(path,file)
            item={"kind":kind,"url":f"/analysis-audio/{token}/{kind}"}
            assets.append(item)
        return {**result,"bpm":bpm,"drums":notes,"auxiliary":assets}

    def pack_accompaniment(self, project, donor, instrumental):
        token=uuid.uuid4().hex
        folder=self.server.analysis_cache/token
        folder.mkdir()
        assets=[{"kind":"backing","url":f"/analysis-audio/{token}/backing"}]
        try:
            flac(donor,folder/"backing.flac")
            flac(instrumental,folder/"instrumental.flac")
        except (OSError,subprocess.SubprocessError):
            shutil.rmtree(folder)
            raise
        return {**project,"auxiliary":assets,"comparison":f"/analysis-audio/{token}/instrumental"}

    def demo_draft(self):
        project = self.server.demo_project
        if project.get("analysis")!="accompaniment-v5":
            raise ValueError("请更新本机的原曲采样重建结果。")
        return {"analysis":project["analysis"],"rebuildVersion":project["rebuildVersion"],
                "projectIdentity":"hotdog","bpm":project["bpm"],
                "matches":[{k:v for k,v in clip.items() if k!="source"} for clip in project["matches"]],
                "automaticRollStart":project.get("automaticRollStart"),"tripletStart":project.get("tripletStart")}

    def bear_draft(self):
        result=dict(self.server.bear_project)
        result["projectIdentity"]="bear"
        result["referenceStems"]=bool(self.server.bear_instruments)
        separated_sources={m["source"] for m in result["matches"] if m.get("source") in {"verified-piano","verified-other"}}
        result["auxiliary"]=[{"kind":kind,"url":"/api/bear-source-"+kind.removeprefix("verified-")}
                             for kind in sorted(separated_sources)]
        return result

    def form(self, directory):
        length = int(self.headers["Content-Length"])
        if not 0 < length <= 2 * LIMIT + 65536:
            raise ValueError("每份音频最大 48 MB")
        content = self.headers["Content-Type"]
        if not content or not content.startswith("multipart/form-data;"):
            raise ValueError("请输入音频文件")
        prefix = f"Content-Type: {content}\r\n\r\n".encode()
        form = BytesParser(policy=default).parsebytes(prefix + self.rfile.read(length))
        files, fields = {}, {}
        for part in form.iter_parts():
            key = part.get_param("name", header="content-disposition")
            if part.get_filename():
                if key not in {"reference","target"} or key in files:
                    raise ValueError("无法读取分析输入")
                data = part.get_payload(decode=True)
                if not 0 < len(data) <= LIMIT:
                    raise ValueError("每份音频需在 48 MB 以内")
                files[key] = directory / key
                files[key].write_bytes(data)
            else:
                fields[key] = part.get_content()
        return files, fields

    def matching_demo(self, source, digest):
        if source is None or not digest:
            return False
        with source.open("rb") as file:
            return hashlib.file_digest(file,"sha256").digest() == digest

    def do_POST(self):
        if self.path not in {"/api/sample-match", "/api/sample-render", "/api/phrase-render", "/api/drum-draft", "/api/sample-reconstruct"}:
            return self.reply({"error": "没有这个分析接口"}, status=404)
        if self.headers.get("X-Sampler-Request") != "local-analysis":
            return self.reply({"error": "请从本地采样台打开分析工具"}, status=403)
        if not WORK.acquire(blocking=False):
            return self.reply({"error": "有一项分析正在运行，请稍后再试"}, status=429)
        try:
            with tempfile.TemporaryDirectory() as name:
                files, fields = self.form(Path(name))
                if self.path == "/api/phrase-render":
                    from render_clips import render_batch
                    output = Path(name) / "phrases.wav"
                    if "reference" not in files:
                        raise ValueError("缺少待渲染的原曲。")
                    render_batch(files["reference"], json.loads(fields["phrases"]), output)
                    return self.reply(output.read_bytes(),"audio/wav")
                if self.path.endswith("-render"):
                    path = files.get("reference")
                    if path is None and fields.get("source") in LIBRARY:
                        path = ROOT / "public/sample/audio/originals" / LIBRARY[fields["source"]]
                    if path is None:
                        raise ValueError("缺少待重建的来源音频")
                    start, end, speed, pitch = (float(fields[key]) for key in
                                                ("sourceStart","sourceEnd","speed","pitch"))
                    if not (0 <= start < end and math.isfinite(end) and end-start <= 450
                            and .55 <= speed <= 1.65 and -12.5 <= pitch <= 12.5):
                        raise ValueError("重建参数超出分析范围")
                    from render_clips import render_batch
                    wav = Path(name) / "render.wav"
                    render_batch(path,[{"start":start,"end":end,"speed":speed,"pitch":pitch}],wav)
                    return self.reply(wav.read_bytes(),"audio/wav")
                if "target" not in files:
                    raise ValueError("请选择要分析的作品")
                def is_demo(which):
                    if not self.server.demo or which not in files:
                        return False
                    slot = int(which == "target")
                    with files[which].open("rb") as file:
                        return hashlib.file_digest(file,"sha256").digest() == self.server.demo_hashes[slot]
                if self.path.endswith("drum-draft"):
                    if not self.server.model:
                        raise ValueError("本地分析服务尚未配置 ADTOF 模型")
                    from transcribe_drums import make_draft
                    start = float(fields.get("start",0))
                    bpm = float(fields["bpm"]) if fields.get("bpm") else None
                    drums = files["target"]
                    if self.server.demo_stems and is_demo("target"):
                        drums = self.server.demo_stems / "drums.wav"
                    if self.server.bear and self.matching_demo(files["target"],self.server.bear_hashes[1]):
                        drums = self.server.bear[2]/"drums.wav"
                    draft = make_draft(drums, self.server.model, start, bpm,
                                       self.server.event_filter, fields.get("auto") == "true")
                    if not any(draft["pattern"].values()):
                        raise ValueError("这一小节没有可用鼓点。开启自动寻找小节，或调整起点。")
                    return self.reply(draft)
                if self.path.endswith("-reconstruct"):
                    if "reference" not in files:
                        raise ValueError("重建需要选定候选来源。")
                    if self.server.demo_project and is_demo("reference") and is_demo("target"):
                        return self.reply(self.demo_draft())
                    if (self.server.bear
                            and self.matching_demo(files["reference"],self.server.bear_hashes[0])
                            and self.matching_demo(files["target"],self.server.bear_hashes[1])):
                        result=dict(self.server.bear_project)
                        # Older saved diagnostics are not accepted as verified audio placements.
                        if result.get("analysis") not in {"instrument-alignment-audit-v2","bear-reviewed-loop-v1","bear-reviewed-loop-v2"} or result.get("coverage") != "whole":
                            raise ValueError("此曲需要运行分乐器核验后再打开。")
                        return self.reply(self.bear_draft())
                    if fields.get("instrumentAudit") == "true":
                        if not self.server.instrument_model:
                            raise ValueError("当前分析服务尚未配置乐器分离模型。")
                        from separate_recording import separate
                        from reconstruct_bear import build_audit
                        ref_dir,target_dir=Path(name)/"reference",Path(name)/"target"
                        separate(files["reference"],self.server.instrument_model,ref_dir)
                        separate(files["target"],self.server.instrument_model,target_dir)
                        audit=build_audit(ref_dir,target_dir)
                        if audit["matches"] and self.server.model:
                            audit=self.pack_verified(audit,ref_dir,target_dir)
                        return self.reply(audit)
                    if not self.server.demucs or not self.server.model:
                        raise ValueError("整曲重建需要本机 Demucs 和鼓点模型。")
                    from separate_recording import separate
                    from reconstruct_project import build_project
                    from scipy.io import wavfile
                    stems = Path(name) / "stems"
                    separate(files["target"],self.server.demucs,stems)
                    donor = Path(name) / "donor"
                    separate(files["reference"],self.server.demucs,donor)
                    rate, music=wavfile.read(donor/"instrumental.wav",mmap=True)
                    _, reference_drums=wavfile.read(donor/"drums.wav",mmap=True)
                    backing=donor/"backing.wav"
                    wavfile.write(backing,rate,music-reference_drums)
                    result = build_project(files["reference"],stems,self.server.model,reference_backing=backing)
                    return self.reply(self.pack_accompaniment(result,backing,stems/"instrumental.wav"))
                if "reference" in files:
                    refs = [(None, files["reference"])]
                else:
                    refs = [(label, ROOT / "public/sample/audio/originals" / filename)
                            for label,filename in LIBRARY.items()]
                matches = [{"source": label, **match} for label,path in refs
                           for match in compare(path, files["target"])]
                return self.reply({"matches": sorted(matches,key=lambda row: row["targetStart"])})
        except (ValueError, KeyError, TypeError, OSError, subprocess.SubprocessError) as error:
            if not isinstance(error,ValueError):
                self.log_error("Analysis failed with %s: %s",type(error).__name__,error)
            self.reply({"error": str(error) if isinstance(error, ValueError) else "无法分析所选音频"}, status=400)
        finally:
            WORK.release()


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port",type=int,default=18788)
    parser.add_argument("--directory",type=Path,default=ROOT/"dist")
    parser.add_argument("--model",type=Path)
    parser.add_argument("--event-filter",type=Path)
    parser.add_argument("--demo", nargs=2, metavar=("REFERENCE", "TARGET"), type=Path)
    parser.add_argument("--demo-stems",type=Path)
    parser.add_argument("--demo-project",type=Path)
    parser.add_argument("--demucs-checkpoint",type=Path)
    parser.add_argument("--instrument-model",type=Path)
    parser.add_argument("--bear-instruments",nargs=2,type=Path)
    parser.add_argument("--bear",nargs=4,metavar=("REFERENCE","TARGET","STEMS","PROJECT"),type=Path)
    args=parser.parse_args()
    if not (args.directory/"sample/index.html").is_file():
        parser.error("请先构建网页，或指定包含 sample/index.html 的构建目录")
    if args.demo and not all(p.is_file() for p in args.demo):
        parser.error("演示来源和作品都需要存在于本机")
    with tempfile.TemporaryDirectory(prefix="sampler-stems-") as cache, ThreadingHTTPServer(("127.0.0.1",args.port),
                             partial(AnalysisHandler,directory=str(args.directory))) as server:
        server.analysis_cache=Path(cache)
        server.demo = args.demo
        server.demo_hashes = []
        for path in args.demo or []:
            with path.open("rb") as file:
                server.demo_hashes.append(hashlib.file_digest(file,"sha256").digest())
        server.demo_stems = args.demo_stems if args.demo else None
        server.demo_project = json.loads(args.demo_project.read_text()) if args.demo and args.demo_project else None
        server.instrument_model=args.instrument_model
        server.bear_instruments=args.bear_instruments
        server.bear=args.bear
        server.bear_hashes=[]
        for path in (args.bear or [])[:2]:
            with path.open("rb") as file:
                server.bear_hashes.append(hashlib.file_digest(file,"sha256").digest())
        server.bear_project=json.loads(args.bear[3].read_text()) if args.bear else None
        server.demucs = args.demucs_checkpoint
        server.model = str(args.model) if args.model else None
        server.event_filter = json.loads(args.event_filter.read_text()) if args.event_filter else None
        print(f"http://127.0.0.1:{args.port}/sample/",flush=True)
        server.serve_forever()


if __name__ == "__main__":
    main()
