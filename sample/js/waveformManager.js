import WaveSurfer from "wavesurfer.js";
import Regions from "wavesurfer.js/dist/plugins/regions.esm.js";
import Zoom from "wavesurfer.js/dist/plugins/zoom.esm.js";
const by = (id) => document.getElementById(id);
export function waveform(onSelect, height = 132) {
  const regions = Regions.create();
  const wave = WaveSurfer.create({
    container: "#wave",
    height,
    waveColor: "#d5cdc1",
    progressColor: "#ed735d",
    cursorColor: "#f99c86",
    normalize: true,
    sampleRate: 44100,
    plugins: [regions, Zoom.create({ scale: 0.15, maxZoom: 1200 })],
  });
  let selection,
    light,
    decoded;
  let anchor = null, lastEnd = 0;
  function show(a, b, position = a) {
    lastEnd = b;
    if (selection) selection.setOptions({ start: a, end: b, resizeStart: anchor == null });
    else
      selection = regions.addRegion({ id:"selection", start:a, end:b, resizeStart:anchor == null, drag:false, color:"#e86a4e55" });
    onSelect(a, b, position);
  }
  function snap(t) {
    const data = decoded.getChannelData(0),
      rate = decoded.sampleRate,
      n = Math.floor(t * rate);
    let best = Math.min(data.length - 1, Math.max(0, n));
    for (
      let i = Math.max(0, n - Math.floor(0.005 * rate));
      i <= Math.min(data.length - 1, n + Math.floor(0.005 * rate));
      i++
    ) {
      if (Math.abs(data[i]) < Math.abs(data[best])) best = i;
    }
    return best / rate;
  }
  function bounds(a, b) {
    a = anchor ?? (a <= 0 ? 0 : snap(a));
    if (b <= a) return null;
    b = b >= decoded.duration ? decoded.duration : snap(b);
    if (b <= a) return null;
    return [a, b];
  }
  function commit(r) {
    if (selection !== r) {
      selection?.remove();
      selection = r;
    }
    const pair = bounds(r.start, r.end);
    if (pair) show(...pair);
    else if (anchor != null) show(anchor,lastEnd);
    else {
      r.remove();
      selection = null;
      onSelect(0, 0);
    }
  }
  regions.enableDragSelection({ drag:false, color: "#e86a4e55", minLength: 0.012 });
  regions.on("region-created", (r) => {
    if (!r.id.startsWith("region-")) return;
    // Drag selections also emit region-updated on release.
    if (selection !== r) {
      selection?.remove();
      selection = r;
      commit(r);
    }
  });
  regions.on("region-updated", commit);
  wave.on("click", (relative) => {
    if (!decoded) return;
    const t = Math.min(decoded.duration, relative * decoded.duration);
    if (anchor != null) {
      const pair = bounds(anchor,t);
      if (pair) show(...pair);
      else wave.setTime(anchor);
      return;
    }
    if (selection && t >= selection.start && t < selection.end) {
      onSelect(selection.start, selection.end, t);
    } else if(t < decoded.duration) {
      show(t, decoded.duration);
    }
  });
  function highlight(slice) {
    light?.remove();
    light = null;
    if (slice) {
      light = regions.addRegion({
        id: "light",
        start: slice.start,
        end: slice.end,
        color: "#ff977575",
        drag: false,
        resize: false,
      });
      wave.setTime(slice.start);
    }
  }
  wave.on("zoom", (z) => (by("zoom").value = z));
  return {
    wave,
    show,
    bounds,
    setAnchor(t) {
      anchor=t;
      selection?.setOptions({resizeStart:t==null});
    },
    highlight,
    init(buffer) {
      regions.clearRegions();
      selection = null;
      light = null;
      anchor = null;
      decoded = buffer;
      wave.zoom(1);
    },
  };
}
