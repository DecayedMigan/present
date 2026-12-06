// Playback-only handles. The editable clips keep their exact beat and source bounds.
export function smoothJoins(phrases, sourceDuration, reconstructed=false) {
  const previous = new Map();
  for (const phrase of phrases) {
    const left = previous.get(phrase.lane);
    previous.set(phrase.lane, phrase);
    if (!left || left.s.drum || phrase.s.drum || left.s.stem || phrase.s.stem ||
        [left.s.source,phrase.s.source].some(source=>["replayed-notes","recorded-samples"].includes(source))) continue;
    const gap = phrase.start-left.end;
    if (Math.abs(gap) > (reconstructed ? .003 : 1e-7)) continue;
    const preferred = phrase.s.retrigger ? .006 : reconstructed ? .024 : .016;
    const window = Math.min(preferred, (left.end-left.start)/3, (phrase.end-phrase.start)/3);
    // Use the outgoing recording's natural tail first. At the end of the
    // recording, borrow available pre-roll from the incoming phrase instead.
    const tail = Math.min(window+gap, Math.max(0, sourceDuration-left.s.end)/left.s.speed);
    const lead = Math.min(window+gap-tail, phrase.s.start/phrase.s.speed);
    const overlap = tail+lead-gap;
    if (overlap < 0.001) continue;
    left.s.end += tail*left.s.speed;
    phrase.s.start -= lead*phrase.s.speed;
    left.fadeOut = phrase.fadeIn = overlap;
    // Keep nominal boundaries for locating subsequent joins.
    left.playEnd = left.end+tail;
    phrase.playStart = phrase.start-lead;
  }
}
