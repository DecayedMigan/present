const $ = (id) => document.getElementById(id);
const uid = () => crypto.randomUUID();
export const secondsPerBeat = () => 60 / (Number($("bpm").value) || 90);

export function makeClip(s, beat, lane = 0) {
  return { uid: uid(), sliceId: s.id, lane, beat, in: s.start, out: s.end };
}
export function span(c, bank) {
  return (
    (c.out - c.in) /
    bank.find((s) => s.id === c.sliceId).speed /
    secondsPerBeat()
  );
}
export function lastBeat(clips, bank) {
  return clips.reduce((end, c) => Math.max(end, c.beat + span(c, bank)), 0);
}
// Compare raw pointer positions before quantizing to the beat grid.
export function nearestJoin(members, targets, shift, laneShift, tolerance, min, max, edge) {
  let best = null;
  for (const member of members) {
    for (const target of targets) {
      const lanesApart = Math.abs(member.lane + laneShift - target.lane);
      if (lanesApart > 1) continue;
      const consider = (anchor, boundary) => {
        const offset = boundary - anchor;
        const distance = Math.abs(offset - shift);
        if (offset < min || offset > max || distance > tolerance) return;
        if (!best || distance < best.distance ||
            (distance === best.distance && lanesApart < best.lanesApart)) {
          best = {offset, boundary, distance, lanesApart};
        }
      };
      if (edge !== "right") consider(member.start, target.end);
      if (edge !== "left") consider(member.end, target.start);
    }
  }
  return best;
}
export function sequence(ids, bank) {
  let at = 0;
  return ids.map((id) => {
    const c = makeClip(
      bank.find((s) => s.id === id),
      at,
    );
    at += span(c, bank);
    return c;
  });
}
export function timeline(getClips, getBank, stop, onSeek) {
  const selected = new Set();
  let clipboard = [], drag;
  let laneCount=4;
  let laneNames=[];
  const laneLabel=i=>laneNames[i] ?? "音轨 "+(i+1);
  function setLaneCount(count){
    laneCount=count;
    const current=Number($("targetLane").value);
    $("targetLane").replaceChildren(...Array.from({length:count},(_,i)=>new Option(laneLabel(i),i)));
    $("targetLane").value=Math.min(current,count-1);
  }
  setLaneCount(laneCount);
  $("addLane").onclick=()=>{stop();setLaneCount(laneCount+1);$("targetLane").value=laneCount-1;render()};
  const selection = () => getClips().filter(c=>selected.has(c.uid));
  const selectedClip = () => selected.size === 1 ? selection()[0] : null;
  function cutPoint(c){
    if (!c || cue == null) return null;
    const speed=getBank().find(s=>s.id===c.sliceId).speed;
    const point=c.in+(cue-c.beat)*secondsPerBeat()*speed;
    return point-c.in>=.001 && c.out-point>=.001 ? point : null;
  }
  const px = () => Number($("scale").value);
  // Beat-based CSS lengths resize together without replacing playing clip nodes.
  const beatLength = beats => `calc(${beats} * var(--beat))`;
  function updateScale() {
    $("trackCanvas").style.setProperty("--beat", px() + "px");
  }
  let cue = null;
  function cursor(beat = cue) {
    $("head").hidden = beat == null;
    if (beat != null) $("head").style.left = beatLength(beat);
  }
  function seekAt(clientX) {
    const end = lastBeat(getClips(), getBank()) + Number($("tail").value);
    if (!end) return;
    const beat = (clientX - $("trackCanvas").getBoundingClientRect().left) / px();
    cue = Math.max(0, Math.min(beat, end));
    cursor();
    inspect();
    onSeek();
  }
  $("trackCanvas").onpointerdown = e => {
    if (e.button === 0 && !e.target.closest(".block")) {
      const label=e.target.closest(".lane-label");
      if(label)$("targetLane").value=[...$("line").querySelectorAll(".lane-label")].indexOf(label);
      $("trackCanvas").focus({preventScroll:true});
      seekAt(e.clientX);
    }
  };
  function inspect() {
    const c = selectedClip();
    const s = getBank().find((s) => s.id === c?.sliceId);
    $("clipName").textContent = selected.size>1 ? "已选 "+selected.size+" 个片段" : s?.name || "选择片段";
    for (const [id, field] of [
      ["beat", "beat"],
      ["trimIn", "in"],
      ["trimOut", "out"],
    ]) {
      $(id).disabled = !c;
      $(id).value = c ? Number(c[field].toFixed(3)) : "";
    }
    $("duplicate").disabled = $("remove").disabled = !selected.size;
    $("split").disabled = cutPoint(c) == null;
  }
  function showSelection() {
    for(const node of $("line").querySelectorAll(".block")){
      const active=selected.has(node.dataset.uid);
      node.classList.toggle("active",active);
      node.setAttribute("aria-pressed",active);
    }
    inspect();
  }
  function selectOnly(id) {
    selected.clear();
    selected.add(id);
    showSelection();
  }
  function duplicate(group,at) {
    if(!group.length || !group.every(c=>getBank().some(s=>s.id===c.sliceId)))return;
    stop();
    const first=Math.min(...group.map(c=>c.beat));
    const copies=group.map(c=>({...c,uid:uid(),beat:at+(c.beat-first)}));
    getClips().push(...copies);
    selected.clear();
    copies.forEach(c=>selected.add(c.uid));
    render();
    $("trackCanvas").focus({preventScroll:true});
  }
  $("duplicate").onclick=()=>{
    const group=selection();
    duplicate(group,lastBeat(group,getBank()));
  };
  $("remove").onclick=()=>{
    stop();
    const clips=getClips();
    for(let i=clips.length-1;i>=0;i--)if(selected.has(clips[i].uid))clips.splice(i,1);
    selected.clear();render();
  };
  $("split").onclick=()=>{
    const c=selectedClip(),point=cutPoint(c);
    if(point==null)return;
    stop();
    const right={...c,uid:uid(),beat:cue,in:point};
    c.out=point;
    getClips().push(right);
    selected.clear();selected.add(right.uid);
    render();
  };
  $("trackCanvas").onkeydown=e=>{
    if(e.ctrlKey||e.metaKey){
      const key=e.key.toLowerCase();
      if(key==="c" && selected.size){
        e.preventDefault();clipboard=selection().map(c=>({...c}));
      }
      if(key==="v" && clipboard.length){
        e.preventDefault();duplicate(clipboard,cue ?? lastBeat(selection(),getBank()));
      }
    }
    if(e.key==="Delete" && selected.size){e.preventDefault();$("remove").click()}
  };
  for (const [id, field] of [
    ["beat", "beat"],
    ["trimIn", "in"],
    ["trimOut", "out"],
  ]) {
    $(id).onchange = () => {
      const c = selectedClip(),
        n = $(id).valueAsNumber;
      if (!c || !Number.isFinite(n)) return inspect();
      const s = getBank().find((s) => s.id === c.sliceId);
      const minLength = Math.min(0.001, s.end - s.start);
      const limits = {
        beat: [0, 65536],
        in: [s.start, c.out - minLength],
        out: [c.in + minLength, s.end],
      };
      stop();
      c[field] = Math.min(limits[field][1], Math.max(limits[field][0], n));
      render();
    };
  }
  $("scale").oninput = updateScale;
  $("tail").onchange = () => {
    stop();
    $("tail").value = Math.min(65536, Math.max(0, +$("tail").value || 0));
    render();
  };
  function snapJoin(shift, scale, min, max) {
    const join = $("edgeSnap").checked && nearestJoin(
      drag.members, drag.targets, shift, drag.laneShift, 8 / scale, min, max, drag.edge
    );
    $("snapGuide").hidden = !join;
    if (join) $("snapGuide").style.left = beatLength(join.boundary);
    return join?.offset;
  }
  function render() {
    $("snapGuide").hidden = true;
    const clips = getClips(),
      bank = getBank();
    const length = Math.max(
      16,
      Math.ceil(lastBeat(clips, bank) + Number($("tail").value) + 8),
    );
    $("trackCanvas").style.width = beatLength(length);
    updateScale();
    const ticks = [];
    const interval = Math.max(4, 4 * Math.ceil(length / 2048));
    for (let beat = 0; beat < length; beat += interval) {
      const tick = document.createElement("span");
      tick.style.left = beatLength(beat);
      tick.textContent = beat / 4 + 1 + " 小节";
      ticks.push(tick);
    }
    $("ticks").replaceChildren(...ticks);
    const lanes=Array.from({length:laneCount},()=>({ends:[],top:0,height:0}));
    const rows=new Map();
    for(const c of [...clips].sort((a,b)=>a.beat-b.beat)){
      const ends=lanes[c.lane ?? 0].ends;
      let row=ends.findIndex(end=>end<=c.beat+.000001);
      if(row<0)row=ends.length;
      ends[row]=c.beat+span(c,bank);
      rows.set(c.uid,row);
    }
    let height=0;
    const labels=lanes.map((lane,i)=>{
      lane.top=height;lane.height=18+46*Math.max(1,lane.ends.length);height+=lane.height;
      const label=document.createElement("div");label.className="lane-label";
      label.style.top=lane.top+"px";label.style.height=lane.height+"px";
      const tag=document.createElement("span");tag.textContent=laneLabel(i);
      label.append(tag);return label;
    });
    const blocks = [...clips]
      .sort((a, b) => a.beat - b.beat)
      .map((c) => {
        const s = bank.find((s) => s.id === c.sliceId),
          duration = span(c, bank);
        const lane=c.lane ?? 0;
        const row=rows.get(c.uid);
        const node = document.createElement("button");
        node.className = "block";
        node.dataset.uid = c.uid;
        node.textContent = s.name;
        node.title =
          s.name +
          " · " +
          c.beat.toFixed(3) +
          " 拍开始 · " +
          duration.toFixed(3) +
          " 拍";
        Object.assign(node.style, {
          left: beatLength(c.beat),
          width: beatLength(duration),
          top: lanes[lane].top + 20 + row * 46 + "px",
        });
        for(const edge of ["left","right"]){
          const handle=document.createElement("span");
          handle.className="clip-edge "+edge;handle.dataset.edge=edge;
          handle.title=edge==="left"?"拖动裁剪入点":"拖动裁剪出点";
          node.append(handle);
        }
        node.onfocus = () => { if(!selected.has(c.uid))selectOnly(c.uid) };
        node.onpointerdown = (e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          if(e.shiftKey||e.ctrlKey||e.metaKey){
            $("trackCanvas").focus({preventScroll:true});
            if(selected.has(c.uid))selected.delete(c.uid);else selected.add(c.uid);
            showSelection();return;
          }
          const edge = e.target.dataset.edge;
          if (edge || !selected.has(c.uid)) selectOnly(c.uid);
          const group = selection();
          const members = group.map(clip => ({
            clip, start:clip.beat, end:clip.beat+span(clip,bank),
            node: $("line").querySelector(`[data-uid="${clip.uid}"]`),
            lane: clip.lane ?? 0,
          }));
          node.focus({preventScroll:true});
          node.setPointerCapture(e.pointerId);
          drag = {
            members, beatShift:0, laneShift:0,
            targets: clips.filter(clip=>!selected.has(clip.uid)).map(clip=>({
              start:clip.beat, end:clip.beat+span(clip,bank), lane:clip.lane ?? 0
            })),
            minShift:-Math.min(...group.map(clip=>clip.beat)),
            maxShift:65536-Math.max(...group.map(clip=>clip.beat)),
            minLaneShift:-Math.min(...members.map(member=>member.lane)),
            maxLaneShift:laneCount-1-Math.max(...members.map(member=>member.lane)),
            endBeat:lastBeat(group,bank),
            x: e.clientX, y:e.clientY,
            scroll: $("trackScroll").scrollLeft,
            at: c.beat,
            next: c.beat,
            moved: false,edge,in:c.in,out:c.out,
          };
        };
        node.onpointermove = (e) => {
          if (!drag || !node.hasPointerCapture(e.pointerId)) return;
          const scroller = $("trackScroll"),
            rect = scroller.getBoundingClientRect();
          if (e.clientX > rect.right - 24) scroller.scrollLeft += 20;
          if (e.clientX < rect.left + 24) scroller.scrollLeft -= 20;
          const scale = px();
          const delta = e.clientX - drag.x + scroller.scrollLeft - drag.scroll;
          if (!drag.moved && Math.hypot(delta,e.clientY-drag.y) < 3) return;
          if (!drag.moved) stop();
          drag.moved = true;
          if(drag.edge){
            const left=drag.edge==="left";
            const unit=secondsPerBeat()*s.speed;
            const original=left ? c.beat : c.beat+duration;
            const grid=Number($("snap").value);
            const raw=original+delta/scale;
            const min=Math.min(.001,c.out-c.in);
            const lower=left ? Math.max(-c.beat,(s.start-c.in)/unit) : (c.in+min-c.out)/unit;
            const upper=left ? (c.out-min-c.in)/unit : (s.end-c.out)/unit;
            const shift=snapJoin(delta/scale,scale,lower,upper);
            const change=(shift ?? ((grid?Math.round(raw/grid)*grid:raw)-original))*unit;
            if(left){
              drag.in=Math.max(s.start,c.in-c.beat*unit,Math.min(c.out-min,c.in+change));
              drag.next=c.beat+(drag.in-c.in)/unit;
            }else drag.out=Math.min(s.end,Math.max(c.in+min,c.out+change));
            node.style.left=beatLength(drag.next);
            node.style.width=beatLength((drag.out-drag.in)/unit);
            $("beat").value=drag.next.toFixed(3);
            $("trimIn").value=drag.in.toFixed(3);
            $("trimOut").value=drag.out.toFixed(3);
            return;
          }
          const at = drag.at + delta / scale,
            snap = Number($("snap").value);
          const snapped = snap ? Math.round(at / snap) * snap : at;
          const shift = Math.abs(delta) < 3 ? 0 : snapped - drag.at;
          const y = e.clientY - $("line").getBoundingClientRect().top;
          const target = lanes.findIndex(l => y < l.top + l.height);
          const laneShift = (target < 0 ? laneCount - 1 : target) - lane;
          drag.laneShift = Math.max(drag.minLaneShift, Math.min(drag.maxLaneShift, laneShift));
          const join = snapJoin(delta/scale, scale, drag.minShift, drag.maxShift);
          drag.beatShift = join ?? Math.max(drag.minShift, Math.min(drag.maxShift, shift));
          for (const member of drag.members) {
            const dest = lanes[member.lane + drag.laneShift];
            const subrow = drag.laneShift ? 0 : rows.get(member.clip.uid);
            member.node.style.top = (dest.top + 20 + subrow * 46) + "px";
            member.node.style.left = beatLength(member.clip.beat + drag.beatShift);
          }
          if (drag.members.length === 1) $("beat").value = (c.beat + drag.beatShift).toFixed(3);
          const end = drag.endBeat + drag.beatShift;
          if (end + 2 > length) $("trackCanvas").style.width = beatLength(end + 8);
        };
        node.onpointerup = (e) => {
          if (!drag) return;
          if (!drag.moved) {
            drag = null;
            selectOnly(c.uid);
            seekAt(e.clientX);
            return;
          }
          if (drag.edge) {
            c.in = drag.in;
            c.out = drag.out;
            c.beat = drag.next;
          } else {
            for (const member of drag.members) {
              member.clip.beat += drag.beatShift;
              member.clip.lane = member.lane + drag.laneShift;
            }
          }
          drag = null;
          render();
          document
            .querySelector(".block.active")
            ?.focus({ preventScroll: true });
        };
        node.onpointercancel = () => {
          drag = null;
          render();
        };
        node.onkeydown = (e) => {
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            e.preventDefault();
            stop();
            const step = Number($("snap").value) || 0.001;
            c.beat = Math.max(
              0,
              c.beat + (e.key === "ArrowLeft" ? -step : step),
            );
            render();
            document.querySelector(".block.active")?.focus();
          }
        };
        return node;
      });
    $("line").replaceChildren(...labels,...blocks);
    $("line").style.height = height + "px";
    if (cue != null) cue = Math.min(cue, lastBeat(clips,bank) + Number($("tail").value));
    cursor();
    for(const id of selected)if(!clips.some(c=>c.uid===id))selected.delete(id);
    showSelection();
  }
  return {
    render, setLaneCount,
    setLaneNames(names){ laneNames=names; },
    get laneCount(){return laneCount},
    get lane(){return Number($("targetLane").value)},
    forgetCopiedSlice(id) { if (clipboard.some(c=>c.sliceId===id)) clipboard=[]; },
    reset() {
      selected.clear();clipboard=[];drag=cue=null;
      cursor();
    },
    setStartBeat(beat) {
      cue = Math.max(0,Math.min(beat,lastBeat(getClips(),getBank())));
      cursor();
    },
    get startBeat() { return cue ?? 0; },
    cursor,
  };
}
