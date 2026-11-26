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
  for (const player of drumVoices) player.dispose();
  drumVoices.clear();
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

// Short mono one-shots are synthesized locally and cached after the first hit.
const kitBuffers = new Map();
function kitBuffer(id) {
  if (kitBuffers.has(id)) return kitBuffers.get(id);
  const rate = Tone.getContext().sampleRate;
  const lengths = {kick:.4, tom:.46, snare:.24, clap:.26, closedHat:.08, openHat:.42};
  const out = Tone.getContext().createBuffer(1, Math.ceil(rate*lengths[id]), rate);
  const samples = out.getChannelData(0);
  let phase=0, low=0, high=0;
  for (let i=0;i<samples.length;i++) {
    const t=i/rate;
    const noise=Math.random()*2-1;
    low += (1-Math.exp(-2*Math.PI*1400/rate))*(noise-low);
    high += (1-Math.exp(-2*Math.PI*6500/rate))*(noise-high);
    let value;
    if (id==="kick" || id==="tom") {
      const tom=id==="tom";
      phase+=2*Math.PI*((tom ? 112 : 48) + (tom ? 78 : 128)*Math.exp(-t/.025))/rate;
      value=(Math.sin(phase)+(tom ? 0.23*Math.sin(phase*1.53) : 0))*Math.exp(-t/(tom ? 0.105 : 0.083));
    } else if (id==="snare") {
      value=.7*(noise-low)*Math.exp(-t/.046)+.34*Math.sin(2*Math.PI*185*t)*Math.exp(-t/.034);
    } else if (id==="clap") {
      const burst=t<.034?Math.exp(-(t%.011)/.003):Math.exp(-(t-.034)/.045);
      value=1.5*(high-low)*burst;
    } else {
      value=.65*(noise-high)*Math.exp(-t/(id === "openHat" ? 0.085 : 0.015));
    }
    samples[i]=value*Math.min(1,t/.001,(samples.length-i)/(rate*.006));
  }
  kitBuffers.set(id,out);
  return out;
}

const drumVoices = new Set();
export function kitHit(id,time=Tone.now()){
  const player=new Tone.ToneBufferSource({url:kitBuffer(id),onended:()=>{
    drumVoices.delete(player);
    player.dispose();
  }}).connect(beatvol);
  drumVoices.add(player);
  player.start(time);
}
