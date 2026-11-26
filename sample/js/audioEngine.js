import * as Tone from "tone";
export const transport = Tone.getTransport();
export const unlock = () => Tone.start();
// Leave normal levels linear. Bend only the highest peaks toward a ceiling
// before the browser converts the floating-point mix to device samples.
const peakGuard = new Tone.WaveShaper(x => {
  const sample = x * 4;
  const level = Math.abs(sample);
  if (level <= 0.85) return sample;
  return Math.sign(sample) * (0.85 + 0.13 * Math.tanh((level - 0.85) / 0.13));
}, 16385).toDestination();
peakGuard.oversample = "2x";
const mix = new Tone.Gain(0.25).connect(peakGuard);
export const filter = new Tone.Filter(20000, "lowpass").connect(mix);
export const volume = new Tone.Volume(-6).connect(filter);
export const beatvol = new Tone.Volume(-14).connect(mix);
const kick = new Tone.MembraneSynth({
  envelope: { attack: 0.001, decay: 0.14, sustain: 0, release: 0.04 },
}).connect(beatvol);
const snare = new Tone.NoiseSynth({
  envelope: { attack: 0.001, decay: 0.12, sustain: 0 },
}).connect(beatvol);
const hat = new Tone.NoiseSynth({
  volume: -10,
  envelope: { attack: 0.001, decay: 0.035, sustain: 0 },
}).connect(new Tone.Filter(7000, "highpass").connect(beatvol));
let buffer;
const voices = new Set();
export function setAudio(decoded) {
  buffer = decoded;
}
export function silence() {
  for (const { player, gain } of voices) {
    player.dispose();
    gain.dispose();
  }
  voices.clear();
}
export function sound(slice, time = Tone.now(), envelope = {}) {
  const duration = (slice.end - slice.start) / slice.speed;
  const gain = new Tone.Gain(0).connect(volume);
  const attack = Math.min(envelope.fadeIn ?? 0.005, duration / 2);
  const release = Math.min(envelope.fadeOut ?? 0.005, duration / 2);
  gain.gain.setValueAtTime(0, time);
  gain.gain.linearRampToValueAtTime(1, time + attack);
  gain.gain.setValueAtTime(1, time + duration - release);
  gain.gain.linearRampToValueAtTime(0, time + duration);
  // Native resampling reproduces the requested pitch when it matches the
  // speed ratio (within half a cent), without introducing grain boundaries.
  const nativePitch = 12 * Math.log2(slice.speed);
  const native = Math.abs(nativePitch - slice.pitch) < 0.005;
  const player = native
    ? new Tone.ToneBufferSource({url:buffer, playbackRate:slice.speed}).connect(gain)
    : grainSource(slice,gain);
  const voice = { player, gain };
  voices.add(voice);
  player.start(time, native ? slice.start : 0, duration);
  Tone.getContext().setTimeout(
    () => {
      if (voices.delete(voice)) {
        player.dispose();
        gain.dispose();
      }
    },
    time - Tone.now() + duration + 0.12,
  );
}
function grainSource(slice,gain) {
  // Crop before granulation so shifted grains cannot read the adjacent phrase.
  const start = Math.floor(slice.start * buffer.sampleRate);
  const size = Math.max(
    1,
    Math.min(
      buffer.length - start,
      Math.round((slice.end - slice.start) * buffer.sampleRate),
    ),
  );
  const crop = Tone.getContext().createBuffer(
    buffer.numberOfChannels,
    size,
    buffer.sampleRate,
  );
  for (let c = 0; c < crop.numberOfChannels; c++)
    crop.copyToChannel(
      buffer.getChannelData(c).subarray(start, start + size),
      c,
    );
  return new Tone.GrainPlayer({
    url: crop,
    grainSize: 0.045,
    overlap: 0.012,
    detune: slice.pitch * 100,
    playbackRate: slice.speed,
  }).connect(gain);
}
export function draw(fn, time) {
  Tone.getDraw().schedule(fn, time);
}
export function drum(step, time, style) {
  if (style === "off") return;
  if (step % 2 === 0 || (style === "jazzhop" && step % 8 === 5))
    hat.triggerAttackRelease(0.035, time);
  if (step % 8 === 4) snare.triggerAttackRelease(0.09, time);
  if (step === 0 || step === (style === "boombap" ? 10 : 7))
    kick.triggerAttackRelease("C1", 0.11, time);
}
