/** Synthetic ground-truth diagnostics only. No learned/photorealistic quality score. */
export function maskDiagnostics({ sourceHair, targetHair, appliedHair, cleanup, protectedFace, alphaThreshold = 20 }) {
  const masks = [sourceHair, targetHair, appliedHair, cleanup, protectedFace];
  if (!Number.isInteger(alphaThreshold) || alphaThreshold < 0 || alphaThreshold > 255 || !masks.every(a => a instanceof Uint8ClampedArray) || !masks.every(a => a.length === masks[0].length) || !masks[0].length) throw new TypeError('Equal non-empty Uint8ClampedArray masks required');
  let eligibleOriginal = 0, residualOriginal = 0, protectedPixels = 0, intrudedFace = 0, edgeCount = 0, edgeAbsoluteError = 0;
  for (let i = 0; i < sourceHair.length; i++) {
    if (sourceHair[i] > alphaThreshold && targetHair[i] <= alphaThreshold) {
      eligibleOriginal++;
      if (sourceHair[i] * (1 - cleanup[i] / 255) > alphaThreshold && appliedHair[i] <= alphaThreshold) residualOriginal++;
    }
    if (protectedFace[i] > alphaThreshold) {
      protectedPixels++;
      if (appliedHair[i] > alphaThreshold) intrudedFace++;
    }
    if ((targetHair[i] > 0 && targetHair[i] < 255) || (appliedHair[i] > 0 && appliedHair[i] < 255)) {
      edgeCount++;
      edgeAbsoluteError += Math.abs(targetHair[i] - appliedHair[i]);
    }
  }
  return { eligibleOriginalPixels: eligibleOriginal, residualOriginalPixels: residualOriginal, residualOriginalRatio: eligibleOriginal ? residualOriginal / eligibleOriginal : null, protectedFacePixels: protectedPixels, intrudedFacePixels: intrudedFace, faceIntrusionRatio: protectedPixels ? intrudedFace / protectedPixels : null, edgeSamplePixels: edgeCount, syntheticEdgeAlphaMAE: edgeCount ? edgeAbsoluteError / edgeCount : null };
}

export function anchorError(actual, expected, faceWidth) {
  if (!actual || !expected || ![actual.x, actual.y, expected.x, expected.y, faceWidth].every(Number.isFinite) || faceWidth <= 0) return null;
  return Math.hypot(actual.x - expected.x, actual.y - expected.y) / faceWidth;
}

/** Cleanup strength is coverage of restoration, not a second source-hair alpha. */
export function cleanupAlpha({mode,sourceHair,targetHair,width,height}) {
  if(!['off','partial','oracle'].includes(mode)||!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||!(sourceHair instanceof Uint8ClampedArray)||!(targetHair instanceof Uint8ClampedArray)||sourceHair.length!==width*height||targetHair.length!==width*height)throw new TypeError('Invalid cleanup inputs');
  const output=new Uint8ClampedArray(sourceHair.length);
  if(mode==='off')return output;
  for(let i=0;i<sourceHair.length;i++){
    if(!sourceHair[i])continue;
    // Oracle is an upper bound: all source hair, including soft edges, is
    // replaced by the known clean plate. Reusing source alpha here would mix
    // remaining original hair into a second semi-transparent restoration.
    if(mode==='oracle'){output[i]=255;continue;}
    const x=i%width,y=Math.floor(i/width),outsideCore=x<width*.28||x>width*.72||y>height*.69;
    if(targetHair[i]<230&&outsideCore)output[i]=Math.min(sourceHair[i],200);
  }
  return output;
}

export function summarize(values) {
  const valid = values.filter(Number.isFinite).sort((a,b) => a-b);
  if (!valid.length) return { count: 0, mean: null, p95: null, max: null };
  return { count: valid.length, mean: valid.reduce((a,b) => a+b,0)/valid.length, p95: valid[Math.max(0,Math.ceil(valid.length*.95)-1)], max: valid.at(-1) };
}

export const STYLES = Object.freeze([
  { id:'layered', label:'쇄골 레이어드', length:255, width:157, wave:7, color:'#49372f', fringe:26 },
  { id:'bob', label:'슬릭 보브', length:133, width:153, wave:0, color:'#2b2422', fringe:44 },
  { id:'parting', label:'내추럴 가르마', length:53, width:139, wave:5, color:'#352923', fringe:20 },
  { id:'softbob', label:'소프트 단발', length:123, width:158, wave:4, color:'#4f3a30', fringe:30 },
  { id:'wave', label:'에어리 웨이브', length:340, width:168, wave:17, color:'#4e382c', fringe:32 },
  { id:'color', label:'소프트 애쉬 브라운', length:290, width:155, wave:4, color:'#958371', fringe:18 },
]);

export const SCENARIOS = Object.freeze([
  { id:'still', label:'정지 · 미세 흔들림', duration:3 },
  { id:'turn', label:'고개 좌우 돌리기', duration:4 },
  { id:'distance', label:'가까이 · 멀리', duration:4 },
  { id:'occlusion', label:'손이 얼굴 앞을 통과', duration:4 },
  { id:'lighting', label:'좌우 조명 변화', duration:4 },
]);

/** Analytic fixture has known pose; real camera ground truth is not inferred here. */
export function fixturePose(time, scenario) {
  const base = { x:320, y:319, scale:1, yaw:0, roll:0, handX:null, light:0.85 };
  if (scenario === 'still') return { ...base, x:320+Math.sin(time*2)*.7, y:319+Math.cos(time*2.7)*.6 };
  if (scenario === 'turn') return { ...base, x:320+Math.sin(time*1.5)*35, yaw:Math.sin(time*1.5)*.65, roll:Math.sin(time*.9)*.08 };
  if (scenario === 'distance') return { ...base, scale:1+Math.sin(time*1.5)*.22, y:319+Math.sin(time*.8)*14 };
  if (scenario === 'occlusion') return { ...base, handX:130+(Math.sin(time*1.5)+1)*190, yaw:Math.sin(time)*.12 };
  if (scenario === 'lighting') return { ...base, light:.68+(Math.sin(time*1.4)+1)*.24 };
  throw new TypeError('Unknown synthetic scenario');
}

export function delayedPose(time, scenario, delay, scale, lift) {
  if (![time,delay,scale,lift].every(Number.isFinite) || delay < 0 || scale <= 0) throw new TypeError('Invalid pose parameters');
  const pose = fixturePose(Math.max(0,time-delay),scenario);
  return { ...pose, scale:pose.scale*scale, y:pose.y+lift };
}
