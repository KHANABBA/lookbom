import {discardBoundedEvidence,emptySupplementalStats} from './supplemental-discard.mjs';
// A short, in-memory record of directly observed BACKGROUND pixels only.
// This is a screen-space stationary-camera heuristic, not optical-flow tracking
// or generative restoration of skin, clothing, ears, or never-seen background.
const fail = code => Object.assign(new Error(code), { code });
const smooth = (a,b,v) => { const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t); };

function validateFrame({rgba,width,height,confidenceMasks,timestamp}) {
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>512||height>512)throw fail('invalid_temporal_dimensions');
  const count=width*height;
  if(!(rgba instanceof Uint8ClampedArray)||rgba.length!==count*4||!Array.isArray(confidenceMasks)||confidenceMasks.length!==6||confidenceMasks.some(m=>!(m instanceof Float32Array)||m.length!==count))throw fail('invalid_temporal_frame');
  if(!Number.isFinite(timestamp)||timestamp<0)throw fail('invalid_temporal_timestamp');
}
function validProbabilities(masks,index) {
  for(const mask of masks)if(!Number.isFinite(mask[index])||mask[index]<0||mask[index]>1)return false;
  return true;
}
function confidentBackground(masks,rgba,index) {
  return validProbabilities(masks,index)&&rgba[index*4+3]>=250&&masks[0][index]>=Math.fround(.90)&&masks[1][index]<=.025&&Math.max(masks[2][index],masks[3][index],masks[4][index],masks[5][index])<=.025;
}

function invalidateChangedHairComponents({masks,writable,known,changed,width,height}) {
  const count=width*height,eligible=new Uint8Array(count),visited=new Uint8Array(count),queue=new Int32Array(count);
  let eligiblePixels=0,visitedPixels=0,neighborChecks=0,components=0,touchedComponents=0,invalidatedKnownPixels=0;
  // This graph describes CURRENT eligibility, never known/age/opacity history.
  for(let i=0;i<count;i++) {
    if(writable[i]!==1||!validProbabilities(masks,i)||masks[1][i]<.72||masks[0][i]>.15)continue;
    if(Math.max(masks[2][i],masks[3][i],masks[4][i],masks[5][i])>=.12)continue;
    eligible[i]=1;eligiblePixels++;
  }
  for(let seed=0;seed<count;seed++) {
    if(!eligible[seed]||visited[seed])continue;
    components++;let head=0,tail=1,touched=false;queue[0]=seed;visited[seed]=1;
    while(head<tail) {
      const i=queue[head++],x=i%width,y=Math.floor(i/width);visitedPixels++;
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++) {
        if(!dx&&!dy)continue;const nx=x+dx,ny=y+dy;if(nx<0||nx>=width||ny<0||ny>=height)continue;
        neighborChecks++;const n=ny*width+nx;if(changed[n])touched=true;
        if(eligible[n]&&!visited[n]){visited[n]=1;queue[tail++]=n;}
      }
    }
    if(touched) {
      touchedComponents++;
      for(let j=0;j<tail;j++){const i=queue[j];if(known[i]){known[i]=0;invalidatedKnownPixels++;}}
    }
  }
  return {scannedCells:count,eligiblePixels,visitedPixels,neighborChecks,components,touchedComponents,invalidatedKnownPixels,queueCapacity:count};
}

export function createObservedBackgroundCache({ttlMs=750,maxFrameGapMs=250,minCommonBackground=64,meanDifferenceLimit=8,pixelDifferenceLimit=24,outlierFractionLimit=.18}={}) {
  if(!Number.isFinite(ttlMs)||ttlMs<1||ttlMs>2000||!Number.isFinite(maxFrameGapMs)||maxFrameGapMs<1||maxFrameGapMs>ttlMs||!Number.isInteger(minCommonBackground)||minCommonBackground<1||!Number.isFinite(meanDifferenceLimit)||meanDifferenceLimit<0||!Number.isFinite(pixelDifferenceLimit)||pixelDifferenceLimit<0||!Number.isFinite(outlierFractionLimit)||outlierFractionLimit<0||outlierFractionLimit>1)throw fail('invalid_temporal_options');
  let width=0,height=0,pixels=null,seenAt=null,known=null,previousPixels=null,previousBackground=null,previousTimestamp=null,disposed=false,lastReason='initial';
  function clear(reason='manual') {
    pixels?.fill(0);seenAt?.fill(-Infinity);known?.fill(0);previousPixels=null;previousBackground=null;previousTimestamp=null;lastReason=reason;
  }
  function reset(reason='manual') { if(!disposed)clear(reason); }
  function dispose() { if(disposed)return;clear('disposed');disposed=true;pixels=seenAt=known=previousPixels=previousBackground=null;width=height=0; }
  function process(frame,patch) {
    if(disposed)throw fail('temporal_cache_disposed');
    try{validateFrame(frame);}catch(error){clear('invalid_frame');throw error;}
    const {rgba,confidenceMasks,timestamp}=frame,count=frame.width*frame.height;
    if(!patch||!(patch.rgba instanceof Uint8ClampedArray)||patch.rgba.length!==count*4||!(patch.alpha instanceof Uint8ClampedArray)||patch.alpha.length!==count||!(patch.writable instanceof Uint8Array)||patch.writable.length!==count) {clear('invalid_patch');throw fail('invalid_temporal_patch');}
    if(width!==frame.width||height!==frame.height){width=frame.width;height=frame.height;pixels=new Uint8ClampedArray(count*4);seenAt=new Float64Array(count);known=new Uint8Array(count);clear('dimensions');}
    const currentBackground=new Uint8Array(count);
    for(let i=0;i<count;i++)if(confidentBackground(confidenceMasks,rgba,i))currentBackground[i]=1;
    let common=0,channelDifference=0,outliers=0,canReuse=false,status='warming',reason=lastReason;
    let changedBackground=null,changedBackgroundPixels=0;
    if(previousTimestamp!==null) {
      const gap=timestamp-previousTimestamp;
      if(gap<=0||gap>maxFrameGapMs){clear(gap<=0?'timestamp':'frame_gap');status='invalidated';reason=lastReason;}
      else {
        for(let i=0;i<count;i++)if(currentBackground[i]&&previousBackground[i]){
          const p=i*4,dr=Math.abs(rgba[p]-previousPixels[p]),dg=Math.abs(rgba[p+1]-previousPixels[p+1]),db=Math.abs(rgba[p+2]-previousPixels[p+2]);
          common++;channelDifference+=dr+dg+db;if(Math.max(dr,dg,db)>pixelDifferenceLimit){outliers++;if(!changedBackground)changedBackground=new Uint8Array(count);changedBackground[i]=1;changedBackgroundPixels++;}
        }
        const mean=common?channelDifference/(common*3):Infinity,fraction=common?outliers/common:1;
        if(common<minCommonBackground){clear('insufficient_background');status='invalidated';reason=lastReason;}
        else if(mean>meanDifferenceLimit||fraction>outlierFractionLimit){clear('scene_change');status='invalidated';reason=lastReason;}
        else {canReuse=true;status='stable';reason=null;}
      }
    }
    // Invalidate only temporal evidence before reuse; existing spatial patches are untouched.
    const local=canReuse&&changedBackgroundPixels>0
      ?invalidateChangedHairComponents({masks:confidenceMasks,writable:patch.writable,known,changed:changedBackground,width,height})
      :{scannedCells:0,eligiblePixels:0,visitedPixels:0,neighborChecks:0,components:0,touchedComponents:0,invalidatedKnownPixels:0,queueCapacity:0};
    const supplemental=canReuse&&changedBackgroundPixels>0?discardBoundedEvidence({masks:confidenceMasks,writable:patch.writable,known,changed:changedBackground,width,height,minCueSize:3}):emptySupplementalStats(3);
    let temporalFilledPixels=0,temporalNewlyFilledPixels=0,temporalExpiredPixels=0,observedBackgroundPixels=0;
    // Existing explicit face/torso/accessory eligibility is the final authority.
    // A known background colour does NOT make a currently protected cell writable.
    if(canReuse)for(let i=0;i<count;i++){
      if(!known[i])continue;
      const age=timestamp-seenAt[i];
      if(age>ttlMs||age<0){known[i]=0;temporalExpiredPixels++;continue;}
      if(age===0||patch.writable[i]!==1||!validProbabilities(confidenceMasks,i)||confidenceMasks[1][i]<.72||confidenceMasks[0][i]>.15)continue;
      const protectedProbability=Math.max(confidenceMasks[2][i],confidenceMasks[3][i],confidenceMasks[4][i],confidenceMasks[5][i]);
      if(protectedProbability>=.12)continue;
      const opacity=Math.round(255*smooth(.72,.90,confidenceMasks[1][i])*(1-smooth(.06,.12,protectedProbability)));
      if(!opacity)continue;
      if(!patch.alpha[i])temporalNewlyFilledPixels++;
      patch.alpha[i]=Math.max(patch.alpha[i],opacity);
      const p=i*4;patch.rgba[p]=pixels[p];patch.rgba[p+1]=pixels[p+1];patch.rgba[p+2]=pixels[p+2];temporalFilledPixels++;
    }
    // Only original, directly observed pixels enter the cache. A reconstructed
    // output can never recursively become evidence for another reconstruction.
    for(let i=0;i<count;i++){
      if(known[i]&&(timestamp-seenAt[i]>ttlMs||timestamp<seenAt[i])){known[i]=0;temporalExpiredPixels++;}
      if(currentBackground[i]){
        const p=i*4;pixels[p]=rgba[p];pixels[p+1]=rgba[p+1];pixels[p+2]=rgba[p+2];pixels[p+3]=rgba[p+3];seenAt[i]=timestamp;known[i]=1;observedBackgroundPixels++;
      }
    }
    previousPixels=new Uint8ClampedArray(rgba);previousBackground=currentBackground;previousTimestamp=timestamp;lastReason=reason;
    const mean=common?channelDifference/(common*3):null;
    return {...supplemental,temporalChangedCommonBackgroundPixels:changedBackgroundPixels,temporalLocalInvalidationScannedCells:local.scannedCells,temporalLocalInvalidationEligiblePixels:local.eligiblePixels,temporalLocalInvalidationVisitedPixels:local.visitedPixels,temporalLocalInvalidationNeighborChecks:local.neighborChecks,temporalLocalInvalidationComponents:local.components,temporalLocallyInvalidatedComponents:local.touchedComponents,temporalLocallyInvalidatedKnownPixels:local.invalidatedKnownPixels,temporalLocalInvalidationQueueCapacity:local.queueCapacity,temporalCacheStatus:status,temporalCacheReason:reason,temporalFilledPixels,temporalNewlyFilledPixels,temporalExpiredPixels,temporalObservedBackgroundPixels:observedBackgroundPixels,temporalCommonBackgroundPixels:common,temporalSceneDifference:mean===null?null:Math.round(mean*100)/100,temporalCacheTTL:ttlMs,temporalAssumption:'stationary-screen-background',temporalGenerativeRestoration:false};
  }
  return Object.freeze({process,reset,dispose});
}
