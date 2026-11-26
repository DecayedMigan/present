// One-time import from the previous build, whose bank and order lived only in
// its module closure. Intercept the old duplicate action before it writes.
import { savePreset, readMix, listPresets } from "./presets.js";
export async function recoverSession() {
  const $ = (id) => document.getElementById(id);
  if ($("savePreset")) throw new Error("新版页面请直接点击保存制作人预设");
  const copy = document.querySelector(".pad .actions button");
  const track =
    document.querySelector("#tabs .selected")?.dataset.track || "local";
  let file;
  if (track === "local") {
    file = await new Promise((resolve, reject) => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = ".mp3,.wav,.ogg";
      input.onchange = () => resolve(input.files[0]);
      input.oncancel = () => reject(new Error("未选择原音频"));
      input.click();
    });
    if (file.name !== $("title").textContent)
      throw new Error("请选择当前页面使用的原音频");
  }
  let bank = [],
    order = [];
  if (copy) {
    const n = $("bank").children.length,
      count = $("line").children.length;
    let capturedBank = false,
      capturedOrder = false;
    const push = Array.prototype.push,
      map = Array.prototype.map;
    try {
      Array.prototype.push = function (...args) {
        const candidate = args[0];
        if (
          !capturedBank &&
          args.length === 1 &&
          this.length === n &&
          typeof candidate?.id === "string" &&
          Number.isFinite(candidate.start) &&
          Number.isFinite(candidate.end) &&
          this.every(
            (s) => typeof s?.id === "string" && Number.isFinite(s.start),
          )
        ) {
          bank = structuredClone(this);
          capturedBank = true;
          // The old render can now run without changing its working bank.
          return this.length;
        }
        return push.apply(this, args);
      };
      Array.prototype.map = function (...args) {
        if (
          capturedBank &&
          !capturedOrder &&
          this.length === count &&
          this.every((id) => bank.some((s) => s.id === id))
        ) {
          order = this.slice();
          capturedOrder = true;
        }
        return map.apply(this, args);
      };
      copy.click();
    } finally {
      Array.prototype.push = push;
      Array.prototype.map = map;
    }
    if (!capturedBank || !capturedOrder)
      throw new Error("无法读取完整编排，请保持旧页面打开");
  }
  const name = $("title").textContent + " · 旧版编排";
  const record = {
    key: crypto.randomUUID(),
    name,
    track,
    file,
    bank,
    sequence: order,
    mix: readMix(),
    tail: 0,
    savedAt: Date.now(),
  };
  await savePreset(record);
  const stored = (await listPresets()).find((r) => r.key === record.key);
  if (
    JSON.stringify(stored?.bank) !== JSON.stringify(bank) ||
    JSON.stringify(stored?.sequence) !== JSON.stringify(order)
  )
    throw new Error("预设回读校验失败，请保留旧页面");
  $("status").textContent = "旧版素材与编排已保存，可刷新进入新版。";
  return { name, slices: bank.length, clips: order.length };
}
