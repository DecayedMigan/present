const database = new Promise((resolve, reject) => {
  const req = indexedDB.open("tw-sampler-studio", 1);
  req.onupgradeneeded = () =>
    req.result.createObjectStore("presets", { keyPath: "key" });
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});
export function isAutomaticDraft(record) {
  if (record.referenceMix) return true;
  if (record.automaticDraft != null) return record.automaticDraft;
  return record.reconstruction && /^(自动重建|自动拟合版|精修重建|手工五击版|分轨草稿|重建) · /.test(record.name);
}

function isOldDemoDraft(record,identity) {
  const title=identity==="hotdog" ? /[轻輕]熟女\s*27/ : /[关關][于於]小熊/;
  return isAutomaticDraft(record) && (record.projectIdentity === identity ||
    title.test(record.name) || title.test(record.referenceFile?.name ?? ""));
}

export async function savePreset(record, {finalDemo=false, migrating=false, producer}={}) {
  const db = await database;
  await new Promise((resolve, reject) => {
    const tx = db.transaction("presets", "readwrite");
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error);
    const store = tx.objectStore("presets");
    if (!finalDemo) {
      store.put(record);
      return;
    }
    const read = store.getAll();
    read.onsuccess = () => {
      const rows = read.result;
      const current = rows.find(row=>row.key === record.key);
      if (!migrating || current?.rebuildVersion !== record.rebuildVersion) store.put(record);
      if (producer && !rows.some(row=>row.track===producer.track)) store.put(producer);
      for (const row of rows) {
        if (row.key !== record.key && isOldDemoDraft(row,record.projectIdentity)) store.delete(row.key);
      }
    };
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
