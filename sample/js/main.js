import { drumMachine } from "./drumMachine.js";
import { sliceSource } from "./sliceSource.js";
import { smoothJoins } from "./phraseJoins.js";
import {
  timeline,
  makeClip,
  sequence,
  lastBeat,
  secondsPerBeat,
} from "./sequencer.js";
import { listPresets, savePreset, readMix } from "./presets.js";
import { getContext } from "tone";
import * as audio from "./audioEngine.js";
import { waveform } from "./waveformManager.js";
const $ = (id) => document.getElementById(id);
const keys = "QWERASDF";
const tracks = await (await fetch("data/presets.json")).json();
const producer = await (await fetch(tracks.qingshunv.producerUrl)).json();
let track,
  source,
  bank = [],
  line = [],
  playing = false,
  revision = 0,
  epoch = 0,
  loaded = false,
  local,
  localFile,
  savedRecords = [];
const rail = timeline(
  () => line,
  () => bank,
  stop,
  () => { if (playing) play(); },
);
const refs = new Map();
const refPlayer = new Audio();
refPlayer.loop = true;
const status = (msg) => ($("status").textContent = msg);
let drumSolo=false;
const drumEditor=drumMachine(async id=>{
  const token=epoch;
  try { await Promise.all([audio.unlock(),audio.prepareKit()]); }
  catch(e){status(e.message);return}
  if(token===epoch)audio.kitHit(id);
});
function showDrumPanel(){
  if($("drums").value!=="off")audio.prepareKit().catch(e=>status(e.message));
  $("drumPanel").hidden=$("drums").value!=="custom";
}
$("drums").onchange=()=>{
  if(drumSolo)stop();
  showDrumPanel();
  drumEditor.highlight(-1);
};
$("previewDrums").onclick=()=>drumSolo?stop():play(true);
let range = [0, 0];
let editingId = null;
let continuing = false, lastCutId = null;
const editor = waveform((a, b, position = a) => {
  range = [a, b];
  const wave = editor.wave;
  if (wave.isPlaying() && position < b) {
    wave.play(position,b).catch(e=>{if(e.name!=="AbortError")status("原音播放失败 · "+e.message)});
  } else {
    wave.pause();
    wave.setTime(position);
  }
  $("start").value = a.toFixed(3);
  $("end").value = b.toFixed(3);
});
function stopPlaybackExceptOriginal() {
  epoch++;
  playing = false;
  drumSolo=false;
  drumEditor.highlight(-1);
  $("previewDrums").textContent="▶ 单听鼓组";
  rail.cursor();
  audio.transport.stop();
  audio.transport.cancel();
  audio.transport.position = 0;
  audio.silence();
  refPlayer.pause();
  editor.highlight(null);
  $("compare").classList.remove("on");
  $("play").textContent = "▶ 播放";
  document.querySelectorAll(".lit").forEach((el) => el.classList.remove("lit"));
}
function stop() {
  editor.wave.pause();
  stopPlaybackExceptOriginal();
}
editor.wave.on("timeupdate", (t) => {
  $("position").textContent = t.toFixed(3) + " s";
});
editor.wave.on("play", () => ($("original").textContent = "Ⅱ 暂停"));
editor.wave.on("pause", () => ($("original").textContent = "▶ 播放选区"));
$("original").onclick = async () => {
  const wave = editor.wave;
  if (!loaded || range[1] <= range[0]) return;
  if (wave.isPlaying()) return wave.pause();
  stopPlaybackExceptOriginal();
  const t = wave.getCurrentTime();
  const start = t >= range[0] && t < range[1] - 0.002 ? t : range[0];
  try {
    await wave.play(start, range[1]);
  } catch (e) {
    if (e.name !== "AbortError") status("原音播放失败 · " + e.message);
  }
};
let fullSource, sourcePath=[], viewOffset=0, viewVersion=0, renameId=null;
function updateSourceLabel(){
  $("sourceLabel").textContent=["原始音频",...sourcePath.map(item=>bank.find(s=>s.id===item.id)?.name ?? item.name)].join(" › ");
  $("backSource").hidden=!sourcePath.length;
  $("rootSource").hidden=sourcePath.length<2;
  $("whole").textContent=sourcePath.length?"选择整段":"选择全曲";
}
async function showSource(path) {
  if (!fullSource) return false;
  const version=++viewVersion;
  stop(); endContinuation(); editingId=null; lastCutId=null; loaded=false;
  $("whole").disabled=$("original").disabled=true;
  try {
    const item=path.at(-1);
    const view=item ? sliceSource(fullSource.buffer,item.start,item.end,getContext()) : fullSource;
    const {buffer,blob}=view;
    await editor.wave.loadBlob(blob,Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i)),buffer.duration);
    if(version!==viewVersion)return false;
    sourcePath=path;viewOffset=view.offset;editor.init(buffer);
    editor.show(0,buffer.duration);$("length").textContent=buffer.duration.toFixed(3)+" s";
    loaded=true;$("whole").disabled=$("original").disabled=false;
    render();$("original").scrollIntoView({block:"center"});
    return true;
  }catch(e){if(version===viewVersion)status("采样源载入失败 · "+e.message);return false}
}
$("backSource").onclick=()=>showSource(sourcePath.slice(0,-1));
$("rootSource").onclick=()=>showSource([]);
function enterSource(s){
  if(!loaded)return;
  const parent=sourcePath.at(-1);
  if(parent?.id===s.id)return;
  const path=parent && s.start>=parent.start && s.end<=parent.end ? sourcePath : [];
  showSource([...path,{id:s.id,name:s.name,start:s.start,end:s.end}]);
}
function highlightSlice(s){
  if(!s)return editor.highlight(null);
  const start=Math.max(0,s.start-viewOffset),end=Math.min(editor.wave.getDuration(),s.end-viewOffset);
  editor.highlight(end>start?{start,end}:null);
}
function renameSlice(s){
  renameId=s.id;
  $("sliceName").value=s.name;
  $("renameDialog").returnValue="";
  $("renameDialog").showModal();$("sliceName").select();
}
$("renameDialog").onclose=()=>{
  const s=bank.find(s=>s.id===renameId),name=$("sliceName").value.trim();
  if(s && name && $("renameDialog").returnValue==="save")edit(()=>s.name=name);
  renameId=null;
};
function previousCut() {
  const candidates=bank.filter(s=>s.start>=viewOffset && s.end<=viewOffset+editor.wave.getDuration()+1e-7);
  return candidates.find(s=>s.id===lastCutId) ?? candidates.at(-1);
}
function updateContinueButton() {
  const cut=previousCut();
  $("continueSlice").disabled=!loaded || !cut || cut.end - viewOffset + .001 >= editor.wave.getDuration();
  $("continueSlice").hidden=Boolean(editingId);
  $("continueSlice").textContent=continuing ? "退出接续" : "从上一段终点继续";
  $("start").readOnly=continuing;
}
function endContinuation() {
  continuing=false;
  editor.setAnchor(null);
  updateContinueButton();
}
$("continueSlice").onclick=()=>{
  if (continuing) { endContinuation(); return; }
  const cut=previousCut();
  if(!cut)return;
  stop();
  continuing=true;
  const start=cut.end-viewOffset;
  editor.setAnchor(start);
  const end=Math.min(editor.wave.getDuration(),start+Math.max(.012,cut.end-cut.start));
  const pair=editor.bounds(start,end) ?? [start,end];
  editor.show(...pair);
  editor.wave.setScrollTime(Math.max(0,start-.1*editor.wave.getWidth()/Number($("zoom").value)));
  updateContinueButton();
  status("起点已接上上一段终点。点击波形或输入终点，再加入素材库。");
};
$("whole").onclick = () => {
  endContinuation();
  editor.show(0,editor.wave.getDuration());
};
function edit(fn) {
  stop();
  fn();
  render();
}
function button(label, fn) {
  const el = document.createElement("button");
  el.textContent = label;
  el.onclick = fn;
  return el;
}
function param(s, field, name, min, max, step) {
  const label = document.createElement("label"),
    value = document.createElement("span"),
    input = document.createElement("input");
  Object.assign(input, { type: "range", min, max, step, value: s[field] });
  function update() {
    value.textContent = name + " " + s[field];
  }
  input.oninput = () => {
    stop();
    s[field] = +input.value;
    update();
    rail.render();
  };
  update();
  label.append(value, input);
  return label;
}
async function preview(s) {
  stop();
  const token = epoch;
  await audio.unlock();
  if (token !== epoch) return;
  audio.sound(s);
  highlightSlice(s);
  setTimeout(
    () => {
      if (token === epoch) editor.highlight(null);
    },
    (1000 * (s.end - s.start)) / s.speed,
  );
}
async function locateSlice(s) {
  if(!loaded || (sourcePath.length && !(await showSource([]))))return;
  stop();
  endContinuation();
  editingId = s.id;
  render();
  editor.show(s.start, s.end);
  const width = editor.wave.getWidth();
  const scale = Math.min(1200, Math.max(1, width / (2 * (s.end - s.start))));
  editor.wave.zoom(scale);
  editor.wave.setScrollTime(Math.max(0, s.start - width / (4 * scale)));
  $("original").scrollIntoView({block:"center"});
  $("original").focus({preventScroll:true});
}

$("cancelSlice").onclick = () => {
  const s = bank.find(s => s.id === editingId);
  stop();
  if (s) editor.show(s.start,s.end);
  editingId = null;
  render();
};
$("applySlice").onclick = () => {
  const s = bank.find(s => s.id === editingId);
  if (!s) return;
  const [start,end] = range;
  if (!selected() || end <= start) return status("请设置有效的起止时间。");
  stop();
  for (const clip of line.filter(c => c.sliceId === s.id)) {
    const left = start + (clip.in - s.start);
    const right = end - (s.end - clip.out);
    clip.in = left < right ? left : start;
    clip.out = left < right ? right : end;
  }
  rail.forgetCopiedSlice(s.id);
  Object.assign(s,{start,end});
  lastCutId=s.id;
  editingId = null;
  render();
  status("已更新「"+s.name+"」；点击保存制作人预设可保留此次修改。");
};
function render() {
  updateSourceLabel();
  const editing = bank.find(s => s.id === editingId);
  if (!editing) editingId = null;
  updateContinueButton();
  $("sliceEdit").hidden = !editing;
  $("editTitle").textContent = editing ? "编辑素材 · " + editing.name : "";
  $("add").hidden = Boolean(editing);
  $("bank").replaceChildren(
    ...bank.map((s, i) => {
      const card = document.createElement("article");
      card.className = editingId === s.id ? "pad editing" : "pad";
      const trigger = button((keys[i] || "♪") + "　▶ " + s.name, () =>
        preview(s),
      );
      trigger.className = "trigger";
      const actions = document.createElement("div");
      actions.className = "actions";
      actions.append(
        button("改名", () => renameSlice(s)),
        button("作为采样源", () => enterSource(s)),
        button("定位并编辑", () => locateSlice(s)),
        button("复制", () =>
          edit(() =>
            bank.push({ ...s, id: crypto.randomUUID(), name: s.name + "′" }),
          ),
        ),
        button("删除", () =>
          edit(() => {
            bank.splice(i, 1);
            line = line.filter((clip) => clip.sliceId !== s.id);
          }),
        ),
        button("＋ 编排", () =>
          edit(() => line.push(makeClip(s, lastBeat(line.filter(c=>(c.lane ?? 0)===rail.lane), bank), rail.lane))),
        ),
      );
      card.append(
        trigger,
        Object.assign(document.createElement("small"),{textContent:s.start.toFixed(3)+" – "+s.end.toFixed(3)+" s"}),
        param(s, "pitch", "半音", -12, 12, 1),
        param(s, "speed", "速度", 0.5, 1.5, 0.01),
        actions,
      );
      return card;
    }),
  );
  rail.render();
}
async function load(id, file, record) {
  if (id === producer.track) {
    record = savedRecords.find(r => r.track === id) ?? producer;
  }
  const ticket = ++revision;
  viewVersion++;fullSource=null;sourcePath=[];viewOffset=0;
  loaded = false;
  lastCutId=null;
  endContinuation();
  stop();
  track = id;
  rail.reset();
  localFile = file;
  $("savePreset").disabled = true;
  $("saved").value = record?.key || "";
  if (local) {
    URL.revokeObjectURL(local);
    local = null;
    if (refs.has("local")) {
      URL.revokeObjectURL(refs.get("local"));
      refs.delete("local");
    }
  }
  refPlayer.removeAttribute("src");
  refPlayer.load();
  if (file) local = URL.createObjectURL(file);
  source = file
    ? {
        title: file.name,
        audioUrl: local,
        bpm: 90,
        drumStyle: "off",
        presetSlices: [],
        presetTimeline: [],
        culturalContext: "本地录音 · 拖选波形，自建切片编排。",
      }
    : tracks[id];
  $("original").disabled = $("whole").disabled = true;
  const url = source.originalUrl || source.audioUrl;
  const offset = source.excerptStart || 0;
  const single = id === producer.track;
  $("presetName").hidden = single;
  $("savePreset").textContent = single ? "保存轻熟女制作人预设" : "保存制作人预设";
  $("preset").textContent = single ? "载入制作人预设" : "↺ 内置预设";
  $("presetName").value = record?.name || source.title;
  $("title").textContent = source.title;
  $("context").textContent = source.culturalContext;
  $("tabs")
    .querySelectorAll("button")
    .forEach((b) => b.classList.toggle("selected", b.dataset.track === id));
  $("preset").disabled = !!file;
  bank = [];
  line = [];
  render();
  status("解码中…");
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error("无法读取音频");
    const blob = await response.blob();
    if (ticket !== revision) return;
    const decoded = await getContext().decodeAudioData(
      await blob.arrayBuffer(),
    );
    if (ticket !== revision) return;
    await editor.wave.loadBlob(
      blob,
      Array.from({ length: decoded.numberOfChannels }, (_, c) =>
        decoded.getChannelData(c),
      ),
      decoded.duration,
    );
    if (ticket !== revision) return;
    fullSource={buffer:decoded,blob,offset:0};
    audio.setAudio(decoded);
    editor.init(decoded);
    bank = record ? structuredClone(record.bank) : structuredClone(source.presetSlices).map((s) => {
      const [start, end] = editor.bounds(s.start + offset, s.end + offset);
      return { ...s, start, end };
    });
    $("bpm").value = source.bpm || 90;
    $("drums").value = source.drumStyle;
    const mix = {
      volume: -6,
      beatvol: -14,
      filter: 20000,
      loop: true,
      ...record?.mix,
    };
    for (const [id, value] of Object.entries(mix)) {
      if (id === "loop") $(id).checked = value;
      else {
        $(id).value = value;
        if (["volume", "beatvol", "filter"].includes(id)) $(id).oninput();
      }
    }
    drumEditor.restore(record?.drumPattern);
    showDrumPanel();
    $("tail").value = record?.tail || 0;
    rail.setLaneCount(record?.laneCount ?? 4);
    line = record?.clips
      ? structuredClone(record.clips)
      : sequence(record?.sequence || source.presetTimeline, bank);
    editor.show(
      bank[0]?.start || 0,
      bank[0]?.end || Math.min(1, decoded.duration),
    );
    $("savePreset").disabled = false;
    $("length").textContent = decoded.duration.toFixed(3) + " s";
    loaded = true;
    $("original").disabled = $("whole").disabled = false;
    render();
    status("就绪 · 点击波形定位，拖选范围制作切片。");
  } catch (e) {
    if (ticket === revision) status("载入失败 · " + e.message);
  }
}
async function play(solo=false) {
  if (!loaded || (!solo && !line.length && $("drums").value!=="custom")) return status("请先把切片加入编排轨。");
  stop();
  const token = epoch;
  try { await Promise.all([audio.unlock(),$("drums").value==="off" ? undefined : audio.prepareKit()]); }
  catch(e){status(e.message);return}
  if (token !== epoch) return;
  const tr = audio.transport;
  tr.bpm.value = +$("bpm").value || 90;
  const beat = secondsPerBeat();
  const drumsOnly=solo || !line.length;
  const offset = drumsOnly ? 4*beat : (lastBeat(line, bank) + Number($("tail").value)) * beat;
  const from = drumsOnly ? 0 : rail.startBeat * beat;
  if (from >= offset) return status("已到编排结尾，请点击更早的位置播放。");
  const clips = (drumsOnly ? [] : line).map((c) => {
    const s = {
      ...bank.find((s) => s.id === c.sliceId),
      start: c.in,
      end: c.out,
    };
    const start = c.beat * beat;

    return {
      s,
      start,
      end: start + (s.end - s.start) / s.speed,
      lane:c.lane ?? 0,
      node: $("line").querySelector('[data-uid="' + c.uid + '"]'),
    };
  });
  // Keep clip highlighting independent, but play a continuous source phrase
  // once when adjacent edits on one lane meet in both song time and source time.
  const phrases = [];
  const laneTails = new Map();
  for (const clip of [...clips].sort((a,b)=>a.start-b.start)) {
    const prev=laneTails.get(clip.lane);
    if (prev && Math.abs(prev.end-clip.start)<1e-7 &&
        Math.abs(prev.s.end-clip.s.start)<1e-7 &&
        prev.s.speed===clip.s.speed && prev.s.pitch===clip.s.pitch) {
      prev.end=clip.end;
      prev.s.end=clip.s.end;
    } else {
      const phrase={lane:clip.lane,start:clip.start,end:clip.end,s:{...clip.s}};
      phrases.push(phrase);
      laneTails.set(clip.lane,phrase);
    }
  }
  smoothJoins(phrases, fullSource.buffer.duration);
  for (const phrase of phrases) {
    tr.schedule(time=>audio.sound(phrase.s,time,phrase),phrase.playStart ?? phrase.start);
  }
  let last;
  function frame() {
    if (token !== epoch) return;
    const t = tr.seconds;
    if(!solo)rail.cursor(t / beat);
    drumEditor.highlight($("drums").value==="custom" ? Math.floor(t*4/beat)%16 : -1);
    let current;
    for (const clip of clips) {
      const active = t >= clip.start && t < clip.end;
      clip.node.classList.toggle("lit", active);
      if (active && (!current || current.start <= clip.start)) current = clip;
    }
    if (current !== last) {
      highlightSlice(current?.s);
      last = current;
    }
    requestAnimationFrame(frame);
  }
  tr.loopEnd = offset;
  tr.loop = solo || $("loop").checked;
  if (!tr.loop)
    tr.schedule(
      (time) =>
        audio.draw(() => {
          if (token === epoch) stop();
        }, time),
      offset,
    );

  tr.scheduleRepeat(
    time=>{
      const step=Math.round(tr.getTicksAtTime(time)/(tr.PPQ/4))%16;
      if($("drums").value==="custom")drumEditor.trigger(step,time,audio.kitHit);
      else audio.drum(step,time,$("drums").value);
    },
    "16n",
  );
  playing = true;
  drumSolo=solo;
  if(solo)$("previewDrums").textContent="■ 停止单听";
  else $("play").textContent = "■ 停止";
  const when = getContext().now();
  // Transport schedules events on its tick grid. Resume only clips whose
  // start tick is behind the seek tick, so boundary hits sound exactly once.
  const fromTick = Math.round(from / beat * tr.PPQ);
  for (const clip of phrases) {
    const start = clip.playStart ?? clip.start;
    if (Math.round(start / beat * tr.PPQ) < fromTick && from < (clip.playEnd ?? clip.end)) {
      audio.sound({...clip.s, start: clip.s.start + (from - start) * clip.s.speed}, when,
        {fadeOut:clip.fadeOut});

    }
  }
  tr.start(when, from);
  frame();
}
function valid(f) {
  if (!f) return false;
  if (f.size > 15 * 1024 * 1024 || !/[.](mp3|wav|ogg)$/i.test(f.name)) {
    status("请选择 15 MB 以内的 MP3、WAV 或 OGG。");
    return false;
  }
  return true;
}
$("tabs").onclick = (e) => {
  if (e.target.dataset.track) load(e.target.dataset.track);
};
$("preset").onclick = () => load(track);
async function refreshSaved() {
  const records = await listPresets();
  const latest = records.find(r => r.track === producer.track);
  const current = latest ? {...latest, key:producer.key, name:producer.name} : producer;
  savedRecords = [...records.filter(r => r.track !== producer.track), current]
    .sort((a,b)=> (b === producer ? 0 : b.savedAt) - (a === producer ? 0 : a.savedAt));
  $("saved").replaceChildren(
    new Option("载入已存预设…", ""),
    ...savedRecords.map((r) => new Option(r.name, r.key)),
  );
}
$("savePreset").onclick = async () => {
  if (!loaded) return;
  const name = track === producer.track ? producer.name : $("presetName").value.trim();
  if (!name) return status("请先输入预设名称。");
  const ticket = revision;
  const record = {
    key: track === producer.track ? producer.key : JSON.stringify([track, localFile?.name || "", name]),
    name,
    track,
    file: localFile,
    bank: structuredClone(bank),
    clips: structuredClone(line),
    laneCount:rail.laneCount,
    tail: Number($("tail").value),
    mix: readMix(),
    drumPattern: drumEditor.snapshot(),
    savedAt: Date.now(),
  };
  try {
    await savePreset(record);
    await refreshSaved();
    if (ticket === revision) {
      $("saved").value = record.key;
      status("已保存制作人预设 · " + name);
    }
  } catch (e) {
    status("预设保存失败 · " + e.message);
  }
};
$("saved").onchange = () => {
  const record = savedRecords.find((r) => r.key === $("saved").value);
  if (record) load(record.track, record.file, record);
};
$("upload").onchange = (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (valid(f)) load("local", f);
};
$("zoom").oninput = (e) => loaded && editor.wave.zoom(+e.target.value);
function selected() {
  if (!loaded) return;
  const a = +$("start").value,
    b = +$("end").value;
  if (a < 0 || b > editor.wave.getDuration() + 0.001 || b <= a) return;
  if ($("start").value === range[0].toFixed(3) && $("end").value === range[1].toFixed(3)) return [...range];
  return editor.bounds(a, b);
}
for (const id of ["start", "end"])
  $(id).onchange = () => {
    const pair = selected();
    if (pair) editor.show(...pair);
  };
$("add").onclick = () => {
  const pair = selected();
  if (!pair) return status("请设置有效的起止时间。");
  const id=crypto.randomUUID();
  edit(() => {
    bank.push({id,name:"切片 "+(bank.length+1),start:viewOffset+pair[0],end:Math.min(sourcePath.at(-1)?.end ?? fullSource.buffer.duration,viewOffset+pair[1]),speed:1,pitch:0});
    lastCutId=id;
    endContinuation();
    editor.show(...pair);
  });
};
$("clear").onclick = () => edit(() => (line = []));
$("play").onclick = () => (playing && !drumSolo ? stop() : play());
$("loop").onchange = stop;
$("bpm").onchange = () => {
  stop();
  $("bpm").value = Math.max(30, Math.min(300, +$("bpm").value || 90));
  rail.render();
};
for (const id of ["volume", "beatvol"])
  $(id).oninput = () => audio[id].volume.rampTo(+$(id).value, 0.02);
$("filter").oninput = () => {
  const hz = +$("filter").value;
  audio.filter.frequency.rampTo(hz, 0.02);
  $("cutoff").textContent = (hz / 1000).toFixed(1) + " kHz";
  $("filter").parentElement.style.setProperty(
    "--angle",
    -135 + (270 * (hz - 500)) / 19500 + "deg",
  );
};
async function compare() {
  if (!loaded) return;
  if (!refPlayer.paused) return play();
  const url = refs.get(track) || source.referenceUrl;
  if (!url) {
    $("ref").click();
    return;
  }
  stop();
  refPlayer.src = url;
  try {
    await refPlayer.play();
    $("compare").classList.add("on");
    status("B · 成品对照播放中，再点一次返回编排。");
  } catch (e) {
    status("成品无法播放 · " + e.message);
  }
}
$("compare").onclick = compare;
$("ref").onchange = (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!valid(f)) return;
  if (refs.has(track)) URL.revokeObjectURL(refs.get(track));
  refs.set(track, URL.createObjectURL(f));
  compare();
};
document.onkeydown = (e) => {
  if (
    e.repeat ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey ||
    ["INPUT", "SELECT"].includes(e.target.tagName)
  )
    return;
  const s = bank[keys.indexOf(e.key.toUpperCase())];
  if (s) preview(s);
};
try {
  await refreshSaved();
} catch (e) {
  status("预设存储不可用 · " + e.message);
}
const latest = savedRecords[0];
load(latest?.track || "qingshunv", latest?.file, latest);
