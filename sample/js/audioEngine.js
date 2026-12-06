import { kitSounds } from "./kitSounds.js";
import { recordedKit } from "./recordedKit.js";
import * as Tone from "tone";
export const transport = Tone.getTransport();
export const unlock = () => Tone.start();
// Leave normal levels linear. Bend only the highest peaks toward a ceiling
// before the browser converts the floating-point mix to device samples.
// The oversampling filter can overshoot on stacked transients. Catch those
// reconstructed peaks at the device sample rate after the soft knee.
const outputCeiling = new Tone.WaveShaper(x=>Math.max(-.98,Math.min(.98,x)),4097).toDestination();
const peakGuard = new Tone.WaveShaper(x => {
  const sample = x * 4;
  const level = Math.abs(sample);
  if (level <= 0.85) return sample;
  return Math.sign(sample) * (0.85 + 0.13 * Math.tanh((level - 0.85) / 0.13));
}, 16385).connect(outputCeiling);
peakGuard.oversample = "2x";
const mix = new Tone.Gain(0.25).connect(peakGuard);
export function setArrangementTrim(decibels=0) {
  mix.gain.value = 0.25 * Tone.dbToGain(decibels);
}
export const filter = new Tone.Filter(20000, "lowpass").connect(mix);
export const volume = new Tone.Volume(-6).connect(filter);
export const beatvol = new Tone.Volume(-14).connect(mix);
// Bring the sampled kit forward at the existing saved fader setting.
const kitBus = new Tone.Volume(9).connect(beatvol);
const recordedKitBus = new Tone.Volume(6).connect(beatvol);
let buffer, stems={};
const voices = new Set();
export function setAudio(decoded, auxiliary) {
  buffer = decoded;
  stems = auxiliary ?? {};
}
export function silence() {
  for (const player of drumVoices) player.dispose();
  drumVoices.clear();
  openHats.clear();
  for (const { player, gain } of voices) {
    player.dispose();
    gain.dispose();
  }
  voices.clear();
}
export function sound(slice, time = Tone.now(), envelope = {}) {
  const duration = (slice.end - slice.start) / slice.speed;
  if (slice.drum) {
    kitHit(slice.drum,time,{offset:slice.start,duration,velocity:slice.velocity,recording:slice.drumRecording});
    return;
  }
  const gain = new Tone.Gain(0).connect(slice.percussion ? beatvol : volume);
  const attack = Math.min(envelope.fadeIn ?? 0.005, duration / 2);
  const release = Math.min(envelope.fadeOut ?? 0.005, duration / 2);
  const level = (slice.gain ?? 1)*(slice.rendered?.gain ?? 1);
  gain.gain.setValueAtTime(0, time);
  gain.gain.linearRampToValueAtTime(level, time + attack);
  gain.gain.setValueAtTime(level, time + duration - release);
  gain.gain.linearRampToValueAtTime(0, time + duration);
  // Native resampling reproduces the requested pitch when it matches the
  // speed ratio (within half a cent), without introducing grain boundaries.
  const nativePitch = 12 * Math.log2(slice.speed);
  const rendered = slice.rendered;
  const native = rendered || slice.stem || Math.abs(nativePitch - slice.pitch) < 0.005;
  const sourceBuffer = rendered?.buffer ?? stems[slice.stem ?? slice.source] ?? buffer;
  const player = native
    ? new Tone.ToneBufferSource({url:sourceBuffer, playbackRate:rendered ? 1 : slice.speed}).connect(gain)
    : grainSource(slice,gain,sourceBuffer);
  const voice = { player, gain };
  voices.add(voice);
  player.start(time, rendered ? rendered.offset + (slice.renderedSeek ?? 0) : native ? slice.start : 0, duration);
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
function grainSource(slice,gain,buffer) {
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
  if (step % 2 === 0 || (style === "jazzhop" && step % 8 === 5)) kitHit("closedHat",time);
  if (step % 8 === 4) kitHit("snare",time);
  if (step === 0 || step === (style === "boombap" ? 10 : 7)) kitHit("kick",time);
}

const kitBuffers = new Map();
let loadingKit;
function prepareLegacyKit(){
  if(!loadingKit){
    loadingKit=Promise.all(kitSounds.map(async ({id,file,gain=1})=>{
      if(kitBuffers.has(id))return;
      const response=await fetch("audio/kit/"+file+".wav");
      if(!response.ok)throw new Error("鼓采样载入失败："+file);
      const decoded=await Tone.getContext().decodeAudioData(await response.arrayBuffer());
      kitBuffers.set(id,{buffer:decoded,gain});
    })).catch(error=>{loadingKit=undefined;throw error});
  }
  return loadingKit;
}
let recordedKitBuffer, loadingRecordedKit;
function drumRecording(profile,id) {
  if (!recordedKit[profile]) return undefined;
  return recordedKit[profile][id] ?? recordedKit.room[id] ?? recordedKit.close[id];
}
function prepareRecordedKit() {
  return loadingRecordedKit ??= (async () => {
    const response = await fetch("audio/kit/virtuosity-reconstruction.flac");
    if (!response.ok) throw new Error("无法读取实录鼓组。");
    recordedKitBuffer = await Tone.getContext().decodeAudioData(await response.arrayBuffer());
  })().catch(error => {
    loadingRecordedKit = undefined;
    throw error;
  });
}
export function prepareKit(recording,ids) {
  if (!recording || !ids?.some(id=>drumRecording(recording,id))) return prepareLegacyKit();
  if (ids.every(id=>drumRecording(recording,id))) return prepareRecordedKit();
  return Promise.all([prepareRecordedKit(),prepareLegacyKit()]);
}

const drumVoices = new Set();
const openHats = new Set();
export function kitHit(id,time=Tone.now(),{offset=0,duration,velocity=1,recording}={}){
  const strikes=drumRecording(recording,id);
  let sample=kitBuffers.get(id);
  if (strikes) {
    const [first,frames] = strikes[velocity<.74 ? 0 : 1];
    duration = Math.min(duration ?? Infinity,frames / 44100 - offset);
    if (!recordedKitBuffer || duration<=0) return;
    offset += first / 44100;
    sample = {buffer:recordedKitBuffer,gain:1};
  }
  if(!sample)return;
  if(id==="closedHat" || id==="openHat"){
    for(const hat of openHats)hat.stop(time);
    openHats.clear();
  }
  const player=new Tone.ToneBufferSource({url:sample.buffer,fadeIn:strikes ? .001 : 0,fadeOut:.008,onended:()=>{
    drumVoices.delete(player);
    openHats.delete(player);
    player.dispose();
  }}).connect(strikes ? recordedKitBus : kitBus);
  drumVoices.add(player);
  if(id==="openHat")openHats.add(player);
  player.start(time,offset,duration,sample.gain*velocity);
}
