import { kitSounds } from "./kitSounds.js";
const initial = {kick:0x0101, snare:0x1010, closedHat:0x5555};

export function drumMachine(audition) {
  const grid=document.getElementById("drumGrid");
  const cells=new Map();
  const headers=[];
  let pattern={}, previousStep=-1;
  grid.append(document.createElement("span"));
  for(let step=0;step<16;step++){
    const header=document.createElement("span");
    header.className="step-number";
    header.textContent=step+1;
    grid.append(header);
    headers.push(header);
  }
  for(const {id,name} of kitSounds){
    const pad=document.createElement("button");
    pad.textContent="▶ "+name;
    pad.setAttribute("aria-label","试听"+name);
    pad.onclick=()=>audition(id);
    grid.append(pad);
    const row=[];
    for(let step=0;step<16;step++){
      const cell=document.createElement("button");
      cell.className="drum-step";
      cell.setAttribute("aria-label",name+" 第 "+(step+1)+" 步");
      cell.onclick=()=>{
        pattern[id]^=1<<step;
        const active=Boolean(pattern[id] & (1<<step));
        cell.setAttribute("aria-pressed",String(active));
      };
      grid.append(cell);
      row.push(cell);
    }
    cells.set(id,row);
  }
  function restore(saved=initial){
    pattern={};
    for(const {id} of kitSounds){
      pattern[id]=(saved?.[id] ?? 0) & 0xffff;
      cells.get(id).forEach((cell,i)=>cell.setAttribute("aria-pressed",String(Boolean(pattern[id] & (1<<i)))));
    }
  }
  restore();
  document.getElementById("clearDrums").onclick=()=>restore({});
  return {
    restore, snapshot:()=>({...pattern}),
    importDraft(draft) {
      const masks = draft?.pattern;
      if (draft?.format !== "tw-sampler-drum-draft-v1" ||
          !Number.isFinite(draft.bpm) || draft.bpm < 30 || draft.bpm > 300 ||
          !masks || typeof masks !== "object" || Array.isArray(masks) ||
          !Object.keys(masks).length ||
          !Object.entries(masks).every(([id,mask]) =>
            cells.has(id) && Number.isInteger(mask) && mask >= 0 && mask <= 0xffff)) {
        throw new Error("无法读取鼓点草稿，请选择工作台的鼓点 JSON。");
      }
      restore(masks);
    },
    trigger(step,time,hit){
      for(const {id} of kitSounds)if(pattern[id] & (1<<step))hit(id,time);
    },
    highlight(step){
      if(step===previousStep)return;
      headers[previousStep]?.classList.remove("current-step");
      headers[step]?.classList.add("current-step");
      previousStep=step;
    }
  };
}
