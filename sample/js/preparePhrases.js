// Render once for each distinct cut and retain the PCM while that source is open.
const audioCache = new WeakMap();
const rate = 44100;
const key = s => JSON.stringify([s.start,s.end,s.speed,s.pitch]);
export const packedPhraseKey = s => JSON.stringify([s.source ?? "",
  ...[s.start,s.end,s.speed,s.pitch].map(value=>Math.round(value*1e6))]);
const publishedAudio = new WeakMap();

export async function usePublishedPhrases(published,slices,context,{required=false}={}) {
  const candidates=slices.filter(s=>!s.drum && !s.stem && published.offsets[packedPhraseKey(s)]!=null);
  if (!candidates.length) return;
  let decoded=publishedAudio.get(published);
  if (!decoded) {
    decoded=(async()=>{
      const response=await fetch(published.url);
      if (!response.ok) throw new Error("无法读取高质量切片。");
      return context.decodeAudioData(await response.arrayBuffer());
    })();
    publishedAudio.set(published,decoded);
  }
  try {
    const buffer=await decoded;
    for (const slice of candidates) {
      slice.rendered={buffer,offset:published.offsets[packedPhraseKey(slice)]/rate,gain:published.gain};
    }
  } catch (error) {
    publishedAudio.delete(published);
    if (required) throw error;
  }
}

export async function preparePhrases(source, slices, context) {
  let cache = audioCache.get(source);
  if (!cache) {
    cache = new Map();
    audioCache.set(source,cache);
  }
  const needed = new Map();
  for (const slice of slices) {
    if (!slice.drum && !slice.stem && !cache.has(key(slice))) needed.set(key(slice), slice);
  }
  if (needed.size) {
    const specs = [...needed.values()].map(({start,end,speed,pitch}) => ({start,end,speed,pitch}));
    const body = new FormData();
    body.set("reference",source);
    body.set("phrases",JSON.stringify(specs));
    const response = await fetch("/api/phrase-render",{
      method:"POST",headers:{"X-Sampler-Request":"local-analysis"},body,
    });
    if (!response.ok || !response.headers.get("Content-Type")?.startsWith("audio/")) {
      const detail = await response.json().catch(()=>null);
      throw new Error(detail?.error ?? "高质量渲染需要本地音频分析服务。");
    }
    const buffer = await context.decodeAudioData(await response.arrayBuffer());
    let frames = 0;
    for (const [id,slice] of needed) {
      cache.set(id,{buffer,offset:frames/rate});
      frames += Math.max(1,Math.round((slice.end-slice.start)/slice.speed*rate));
    }
  }
  for (const slice of slices) {
    if (!slice.drum && !slice.stem) slice.rendered=cache.get(key(slice));
  }
}
