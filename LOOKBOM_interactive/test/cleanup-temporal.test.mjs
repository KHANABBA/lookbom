import test from 'node:test';
import assert from 'node:assert/strict';
import { createObservedBackgroundCache } from '../web/browser-hair/cleanup-temporal.mjs';

function frame(timestamp=0,width=16,height=12) {
  const count=width*height,rgba=new Uint8ClampedArray(count*4),confidenceMasks=Array.from({length:6},()=>new Float32Array(count));
  for(let i=0;i<count;i++){rgba.set([100+i%width,140,180,255],i*4);confidenceMasks[0][i]=1;}
  return {rgba,width,height,confidenceMasks,timestamp};
}
function classify(f,index,category,probability=1) {
  for(const mask of f.confidenceMasks)mask[index]=0;
  f.confidenceMasks[category][index]=probability;
  if(category===1)f.rgba.set([16,9,5,255],index*4);
}
function patch(f,indices=[]) {
  const count=f.width*f.height,writable=new Uint8Array(count);
  for(const i of indices)writable[i]=1;
  return {rgba:new Uint8ClampedArray(f.rgba),alpha:new Uint8ClampedArray(count),writable};
}

test('only directly observed background can fill a later eligible hair pixel, without changing inputs',()=>{
  const cache=createObservedBackgroundCache(),first=frame(10),target=30;
  const original=new Uint8ClampedArray(first.rgba);
  assert.equal(cache.process(first,patch(first)).temporalCacheStatus,'warming');
  const second=frame(30);classify(second,target,1);
  const source=new Uint8ClampedArray(second.rgba),masks=second.confidenceMasks.map(m=>new Float32Array(m)),result=patch(second,[target]);
  const stats=cache.process(second,result);
  assert.equal(stats.temporalCacheStatus,'stable');assert.equal(stats.temporalFilledPixels,1);assert.equal(stats.temporalNewlyFilledPixels,1);
  assert.equal(result.alpha[target],255);assert.deepEqual(result.rgba.slice(target*4,target*4+4),original.slice(target*4,target*4+4));
  assert.deepEqual(second.rgba,source);assert.deepEqual(second.confidenceMasks,masks);
  for(let i=0;i<second.width*second.height;i++)if(i!==target)assert.equal(result.alpha[i],0);
  cache.dispose();
});

test('calibrated .90 background boundary admits low-risk observations but .899 and protected probabilities above .025 do not',()=>{
  const target=30;
  const scenarios=[{background:.90,other:.02,expected:1},{background:.899,other:.0202,expected:0},...[2,3,4,5].map(category=>({background:.90,other:.02,protectedCategory:category,expected:0}))];
  for(const scenario of scenarios){
    const cache=createObservedBackgroundCache(),first=frame(10);
    first.confidenceMasks[0][target]=scenario.background;
    for(let category=1;category<6;category++)first.confidenceMasks[category][target]=scenario.other;
    if(scenario.protectedCategory){first.confidenceMasks[scenario.protectedCategory][target]=.026;first.confidenceMasks[1][target]=.014;}
    const sum=first.confidenceMasks.reduce((value,mask)=>value+mask[target],0);assert.ok(Math.abs(sum-1)<1e-6);
    cache.process(first,patch(first));
    const second=frame(30);classify(second,target,1);const p=patch(second,[target]),stats=cache.process(second,p);
    assert.equal(stats.temporalFilledPixels,scenario.expected,JSON.stringify(scenario));
    assert.equal(p.alpha[target],scenario.expected?255:0);cache.dispose();
  }
});

test('warming frames and never-seen surfaces cannot generate background',()=>{
  const cache=createObservedBackgroundCache(),target=30,first=frame(10);classify(first,target,1);
  const a=patch(first,[target]);assert.equal(cache.process(first,a).temporalFilledPixels,0);assert.equal(a.alpha[target],0);
  const second=frame(30);classify(second,target,1);const b=patch(second,[target]);
  assert.equal(cache.process(second,b).temporalFilledPixels,0);assert.equal(b.alpha[target],0);assert.deepEqual(b.rgba,second.rgba);
});

test('current face, torso, skin, accessories and uncertain classification remain protected',()=>{
  for(const category of [2,3,4,5]){
    const cache=createObservedBackgroundCache(),target=30,first=frame(10);cache.process(first,patch(first));
    const second=frame(30);classify(second,target,1,.8);second.confidenceMasks[category][target]=.2;
    const p=patch(second,[target]);assert.equal(cache.process(second,p).temporalFilledPixels,0);assert.deepEqual(p.rgba,second.rgba);
  }
  for(const value of [.65,NaN,Infinity,-1,1.1]){
    const cache=createObservedBackgroundCache(),target=30,first=frame(10);cache.process(first,patch(first));
    const second=frame(30);classify(second,target,1,value);const p=patch(second,[target]);
    assert.equal(cache.process(second,p).temporalFilledPixels,0);assert.equal(p.alpha[target],0);
  }
  const cache=createObservedBackgroundCache(),target=30,first=frame(10);cache.process(first,patch(first));
  const second=frame(30);classify(second,target,1);const p=patch(second); // caller's protection wins even for high-confidence hair
  assert.equal(cache.process(second,p).temporalFilledPixels,0);assert.deepEqual(p.rgba,second.rgba);
});

test('cached reconstruction never becomes new evidence, and an expired observation stays unresolved',()=>{
  const cache=createObservedBackgroundCache({ttlMs:300,maxFrameGapMs:100}),first=frame(0),target=30;
  cache.process(first,patch(first));
  for(const timestamp of [100,200,300]){
    const next=frame(timestamp);classify(next,target,1);const p=patch(next,[target]);
    assert.equal(cache.process(next,p).temporalFilledPixels,1);
  }
  const expired=frame(400);classify(expired,target,1);const p=patch(expired,[target]),stats=cache.process(expired,p);
  assert.equal(stats.temporalFilledPixels,0);assert.equal(stats.temporalExpiredPixels,1);assert.equal(p.alpha[target],0);
});

test('frame gaps and non-increasing timestamps invalidate previous background',()=>{
  for(const timestamp of [10,9,300]){
    const cache=createObservedBackgroundCache(),first=frame(10),target=30;cache.process(first,patch(first));
    const next=frame(timestamp);classify(next,target,1);const p=patch(next,[target]),stats=cache.process(next,p);
    assert.equal(stats.temporalCacheStatus,'invalidated');assert.equal(stats.temporalCacheReason,timestamp===300?'frame_gap':'timestamp');
    assert.equal(stats.temporalFilledPixels,0);assert.deepEqual(p.rgba,next.rgba);
  }
});

test('scene or exposure changes reject stale observations before applying any fill',()=>{
  const cache=createObservedBackgroundCache(),first=frame(10),target=30;cache.process(first,patch(first));
  const next=frame(30);for(let i=0;i<next.width*next.height;i++){next.rgba[i*4]+=40;next.rgba[i*4+1]+=40;}classify(next,target,1);
  const p=patch(next,[target]),stats=cache.process(next,p);
  assert.equal(stats.temporalCacheStatus,'invalidated');assert.equal(stats.temporalCacheReason,'scene_change');assert.equal(stats.temporalFilledPixels,0);assert.deepEqual(p.rgba,next.rgba);
});

test('too little common observed background fails closed',()=>{
  const cache=createObservedBackgroundCache(),first=frame(10),target=30;cache.process(first,patch(first));
  const next=frame(30);for(let i=0;i<next.width*next.height;i++)if(i>8)classify(next,i,1);
  const p=patch(next,[target]),stats=cache.process(next,p);
  assert.equal(stats.temporalCacheReason,'insufficient_background');assert.equal(stats.temporalFilledPixels,0);assert.equal(p.alpha[target],0);
});

test('existing spatial fills are replaced with observed temporal colour without double-counting new fills',()=>{
  const cache=createObservedBackgroundCache(),first=frame(10),target=30;cache.process(first,patch(first));
  const next=frame(30);classify(next,target,1);const p=patch(next,[target]);p.alpha[target]=128;p.rgba.set([240,240,240,255],target*4);
  const stats=cache.process(next,p);assert.equal(stats.temporalFilledPixels,1);assert.equal(stats.temporalNewlyFilledPixels,0);assert.equal(p.alpha[target],255);
  assert.deepEqual(p.rgba.slice(target*4,target*4+3),first.rgba.slice(target*4,target*4+3));
});

test('resize, explicit reset, invalid data and disposal cannot leak an earlier observation',()=>{
  const cache=createObservedBackgroundCache(),first=frame(10);cache.process(first,patch(first));
  const resized=frame(30,18,12);classify(resized,30,1);let p=patch(resized,[30]);
  assert.equal(cache.process(resized,p).temporalCacheStatus,'warming');assert.equal(p.alpha[30],0);
  cache.reset('camera_changed');const reset=frame(50,18,12);classify(reset,30,1);p=patch(reset,[30]);
  assert.equal(cache.process(reset,p).temporalCacheReason,'camera_changed');assert.equal(p.alpha[30],0);
  assert.throws(()=>cache.process({...reset,timestamp:NaN},p),/invalid_temporal_timestamp/);
  const later=frame(70,18,12);classify(later,30,1);p=patch(later,[30]);assert.equal(cache.process(later,p).temporalCacheReason,'invalid_frame');
  assert.throws(()=>cache.process(frame(80),{}),/invalid_temporal_patch/);
  cache.dispose();cache.dispose();assert.throws(()=>cache.process(first,patch(first)),/temporal_cache_disposed/);
});

test('unsafe temporal cache configuration is rejected',()=>{
  for(const options of [{ttlMs:0},{ttlMs:3000},{maxFrameGapMs:1000},{minCommonBackground:0},{outlierFractionLimit:2}])assert.throws(()=>createObservedBackgroundCache(options),/invalid_temporal_options/);
});
