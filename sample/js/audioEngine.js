import { kitSounds } from "./kitSounds.js";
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
export const filter = new Tone.Filter(20000, "lowpass").connect(mix);
export const volume = new Tone.Volume(-6).connect(filter);
export const beatvol = new Tone.Volume(-14).connect(mix);
// Bring the sampled kit forward at the existing saved fader setting.
const kitBus = new Tone.Volume(9).connect(beatvol);
let buffer;
const voices = new Set();
export function setAudio(decoded) {
  buffer = decoded;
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
  if (step % 2 === 0 || (style === "jazzhop" && step % 8 === 5)) kitHit("closedHat",time);
  if (step % 8 === 4) kitHit("snare",time);
  if (step === 0 || step === (style === "boombap" ? 10 : 7)) kitHit("kick",time);
}

const kitBuffers = new Map();
let loadingKit;
function clapBuffer() {
  const rate=Tone.getContext().sampleRate;
  const out=Tone.getContext().createBuffer(1,Math.ceil(rate*.26),rate);
  const samples=out.getChannelData(0);
  let low=0,high=0;
  for(let i=0;i<samples.length;i++){
    const t=i/rate, noise=Math.random()*2-1;
    low+=(1-Math.exp(-2*Math.PI*1400/rate))*(noise-low);
    high+=(1-Math.exp(-2*Math.PI*6500/rate))*(noise-high);
    const burst=t<.034 ? Math.exp(-(t%.011)/.003) : Math.exp(-(t-.034)/.045);
    samples[i]=1.5*(high-low)*burst*Math.min(1,t/.001,(samples.length-i)/(rate*.006));
  }
  return out;
}
export function prepareKit(){
  if(!loadingKit){
    loadingKit=Promise.all(kitSounds.map(async ({id,file})=>{
      if(kitBuffers.has(id))return;
      if(!file){kitBuffers.set(id,clapBuffer());return}
      const response=await fetch("audio/kit/"+file+".wav");
      if(!response.ok)throw new Error("鼓采样载入失败："+file);
      const decoded=await Tone.getContext().decodeAudioData(await response.arrayBuffer());
      kitBuffers.set(id,decoded);
    })).catch(error=>{loadingKit=undefined;throw error});
  }
  return loadingKit;
}

const drumVoices = new Set();
const openHats = new Set();
export function kitHit(id,time=Tone.now()){
  const url=kitBuffers.get(id);
  if(!url)return;
  if(id==="closedHat" || id==="openHat"){
    for(const hat of openHats)hat.stop(time);
    openHats.clear();
  }
  const player=new Tone.ToneBufferSource({url,fadeOut:.008,onended:()=>{
    drumVoices.delete(player);
    openHats.delete(player);
    player.dispose();
  }}).connect(kitBus);
  drumVoices.add(player);
  if(id==="openHat")openHats.add(player);
  player.start(time);
}
