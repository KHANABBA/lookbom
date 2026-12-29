import { photoExposureGain } from './photo-depth.mjs';

// Small cheek patches, below the eyes and away from lips/brows/fringe. The
// baseline always belongs to the current camera user, never a catalogue model.
const CHEEKS = [50, 101, 280, 330];
export function sampleFaceLuminance(rgba, width, height, landmarks) {
  if (!rgba || rgba.length !== width*height*4 || !Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || !landmarks?.length) return null;
  const samples = [];
  for (const index of CHEEKS) {
    const point = landmarks[index];
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y) || point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1) continue;
    const cx = Math.min(width-1, Math.floor(point.x*width)), cy = Math.min(height-1, Math.floor(point.y*height));
    for (let y = Math.max(0, cy-1); y <= Math.min(height-1, cy+1); y++) for (let x = Math.max(0,cx-1); x <= Math.min(width-1,cx+1); x++) {
      const i=(y*width+x)*4;
      if (rgba[i+3] < 200) continue;
      const luma=(rgba[i]*.2126+rgba[i+1]*.7152+rgba[i+2]*.0722)/255;
      if (Number.isFinite(luma) && luma >= .025 && luma <= .95) samples.push(luma);
    }
  }
  if (samples.length < 12) return null;
  samples.sort((a,b)=>a-b);
  return samples[Math.floor(samples.length/2)];
}

/** Bounded, gradual uniform exposure adjustment; no claim of physical relight. */
export function createExposureTracker() {
  let reference=null, previousTimestamp=null, gain=1;
  function reset() { reference=previousTimestamp=null; gain=1; }
  function update(luminance, timestamp) {
    if (!Number.isFinite(luminance) || luminance < .025 || luminance > .95 || !Number.isFinite(timestamp)) { reset(); return 1; }
    const gap=previousTimestamp===null?Infinity:timestamp-previousTimestamp;
    if (reference===null || gap<=0 || gap>250) { reference=luminance; gain=1; previousTimestamp=timestamp; return gain; }
    const target=photoExposureGain(reference,luminance);
    gain += (target-gain)*(1-Math.exp(-gap/180));
    previousTimestamp=timestamp;
    return gain;
  }
  return Object.freeze({update,reset});
}
