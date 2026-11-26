const database = new Promise((resolve, reject) => {
  const req = indexedDB.open("tw-sampler-studio", 1);
  req.onupgradeneeded = () =>
    req.result.createObjectStore("presets", { keyPath: "key" });
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});
export async function savePreset(record) {
  const db = await database;
  await new Promise((resolve, reject) => {
    const tx = db.transaction("presets", "readwrite");
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error);
    tx.objectStore("presets").put(record);
  });
}
export async function listPresets() {
  const db = await database;
  return new Promise((resolve, reject) => {
    const req = db.transaction("presets").objectStore("presets").getAll();
    req.onsuccess = () =>
      resolve(req.result.sort((a, b) => b.savedAt - a.savedAt));
    req.onerror = () => reject(req.error);
  });
}
export function readMix() {
  return Object.fromEntries(
    ["bpm", "drums", "volume", "beatvol", "filter", "loop"].map((id) => {
      const el = document.getElementById(id);
      return [id, el.type === "checkbox" ? el.checked : el.value];
    }),
  );
}
