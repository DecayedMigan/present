// Playback-only handles. The editable clips keep their exact beat and source bounds.
export function smoothJoins(phrases, sourceDuration) {
  const previous = new Map();
  for (const phrase of phrases) {
    const left = previous.get(phrase.lane);
    previous.set(phrase.lane, phrase);
    if (!left || Math.abs(left.end - phrase.start) > 1e-7) continue;

    const window = Math.min(0.016, (left.end-left.start)/3, (phrase.end-phrase.start)/3);
    // Use the outgoing recording's natural tail first. At the end of the
    // recording, borrow available pre-roll from the incoming phrase instead.
    const tail = Math.min(window, Math.max(0, sourceDuration-left.s.end)/left.s.speed);
    const lead = Math.min(window-tail, phrase.s.start/phrase.s.speed);
    const overlap = tail+lead;
    if (overlap < 0.001) continue;
    left.s.end += tail*left.s.speed;
    phrase.s.start -= lead*phrase.s.speed;
    left.fadeOut = phrase.fadeIn = overlap;
    // Keep nominal boundaries for locating subsequent joins.
    left.playEnd = left.end+tail;
    phrase.playStart = phrase.start-lead;
  }
}
