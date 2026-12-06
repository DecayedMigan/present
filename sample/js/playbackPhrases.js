import { smoothJoins } from "./phraseJoins.js";

export function playbackPhrases(clips, sourceDuration, reconstructed) {
  const phrases = [];
  const laneTails = new Map();
  for (const clip of [...clips].sort((a,b)=>a.start-b.start)) {
    const prev = laneTails.get(clip.lane);
    if (!clip.s.drum && !clip.s.stem && prev && prev.s.source===clip.s.source &&
        !prev.s.drum && !prev.s.stem && Math.abs(prev.end-clip.start)<1e-7 &&
        Math.abs(prev.s.end-clip.s.start)<1e-7 && prev.s.speed===clip.s.speed &&
        prev.s.pitch===clip.s.pitch && prev.s.gain===clip.s.gain) {
      prev.end=clip.end;
      prev.s.end=clip.s.end;
    } else {
      const phrase={lane:clip.lane,start:clip.start,end:clip.end,s:{...clip.s}};
      phrases.push(phrase);
      laneTails.set(clip.lane,phrase);
    }
  }
  smoothJoins(phrases,sourceDuration,reconstructed);
  return phrases;
}
