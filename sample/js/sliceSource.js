// WaveSurfer plays a local WAV while the bank and sequencer keep positions
// in the full recording. Always crop the original decode, even on deeper levels.
export function sliceSource(root, start, end, context) {
  const rate = root.sampleRate;
  const first = Math.min(root.length - 1, Math.ceil(start * rate - 1e-7));
  const frames = Math.max(1, Math.floor(end * rate + 1e-7) - first);
  const channels = root.numberOfChannels;
  const buffer = context.createBuffer(channels, frames, rate);
  const bytes = new ArrayBuffer(44 + frames * channels * 2);
  const view = new DataView(bytes);
  function label(offset, value) {
    for (let i = 0; i < value.length; i++) view.setUint8(offset+i,value.charCodeAt(i));
  }
  label(0,"RIFF"); view.setUint32(4,bytes.byteLength-8,true); label(8,"WAVE");
  label(12,"fmt "); view.setUint32(16,16,true); view.setUint16(20,1,true);
  view.setUint16(22,channels,true); view.setUint32(24,rate,true);
  view.setUint32(28,rate*channels*2,true); view.setUint16(32,channels*2,true);
  view.setUint16(34,16,true); label(36,"data"); view.setUint32(40,bytes.byteLength-44,true);
  for(let ch=0; ch<channels; ch++) {
    const samples=root.getChannelData(ch).subarray(first,first+frames);
    buffer.copyToChannel(samples,ch);
    for(let i=0;i<samples.length;i++){
      const value=Math.max(-1,Math.min(1,samples[i]));
      view.setInt16(44+2*(i*channels+ch),Math.round(value*(value<0?32768:32767)),true);
    }
  }
  return {buffer,blob:new Blob([bytes],{type:"audio/wav"}),offset:first/rate};
}
