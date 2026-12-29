import test from 'node:test';
import assert from 'node:assert/strict';
import { createObservedBackgroundCache } from '../web/browser-hair/cleanup-temporal.mjs';

// Authored RGB surfaces, not SDK masks or anatomical ground truth. Hidden
// background truth is kept outside the cache input and is never supplied as a donor.
const WIDTH=12, HEIGHT=8, COUNT=WIDTH*HEIGHT;
const at=(x,y)=>y*WIDTH+x;
const affected=[at(3,3),at(4,3)], remote=[at(9,5),at(10,5)], cue=at(2,3);
const changedColor=[160,60,50,255], hairColor=[15,9,6,255];
const pixel=(rgba,index)=>rgba.slice(index*4,index*4+4);

function authoredFrame(timestamp,{covered=false,changed=false}={}) {
  const truth=new Uint8ClampedArray(COUNT*4);
  for(let i=0;i<COUNT;i++)truth.set([40,90,130,255],i*4);
  remote.forEach((i,j)=>truth.set([65+j*7,145+j*3,100+j*5,255],i*4));
  if(changed)for(const i of [cue,...affected])truth.set(changedColor,i*4);
  const frame={width:WIDTH,height:HEIGHT,timestamp,rgba:truth.slice(),confidenceMasks:Array.from({length:6},()=>new Float32Array(COUNT))};
  frame.confidenceMasks[0].fill(1);
  const writable=new Uint8Array(COUNT);
  if(covered)for(const i of [...affected,...remote]) {
    frame.rgba.set(hairColor,i*4);frame.confidenceMasks[0][i]=0;frame.confidenceMasks[1][i]=1;writable[i]=1;
  }
  return {frame,truth,patch:{rgba:frame.rgba.slice(),alpha:new Uint8ClampedArray(COUNT),writable}};
}

function observedCache(t) {
  const cache=createObservedBackgroundCache();t.after(()=>cache.dispose());
  const first=authoredFrame(0);
  assert.equal(cache.process(first.frame,first.patch).temporalCacheStatus,'warming');
  return {cache,first};
}

test('a local exposed-background change cannot reuse its stale hidden donor while the global scene stays stable',t=>{
  const {cache,first}=observedCache(t);
  // One exposed changed pixel leaves ample common background. Its adjacent
  // hidden surface changed too, but only the authored oracle knows that RGB.
  for(const timestamp of [80,160]) {
    const current=authoredFrame(timestamp,{covered:true,changed:true});
    const before=current.patch.rgba.slice(),stats=cache.process(current.frame,current.patch);
    assert.equal(stats.temporalCacheStatus,'stable','this must exercise local abstention, not a global reset');
    for(const i of affected) {
      assert.notDeepEqual(pixel(first.truth,i),pixel(current.truth,i),'the old observed color would be wrong now');
      assert.equal(current.patch.alpha[i],0,'unseen changed background must remain unresolved, including the hold frame');
      assert.deepEqual(pixel(current.patch.rgba,i),pixel(before,i),'abstention must leave the caller patch unchanged');
    }
  }
});

test('a disconnected unaffected hair region retains its exact directly observed donors during the local change',t=>{
  const {cache,first}=observedCache(t),current=authoredFrame(80,{covered:true,changed:true});
  assert.equal(cache.process(current.frame,current.patch).temporalCacheStatus,'stable');
  for(const i of remote) {
    assert.deepEqual(pixel(current.truth,i),pixel(first.truth,i),'this background surface did not change');
    assert.notDeepEqual(pixel(current.frame.rgba,i),pixel(first.truth,i),'the visible hair is not the expected donor color');
    assert.equal(current.patch.alpha[i],255,'local invalidation must not discard every cached region');
    assert.deepEqual(pixel(current.patch.rgba,i),pixel(first.truth,i));
  }
});

test('local invalidation preserves caller face protection, protected classes, existing patch data and all source inputs',t=>{
  const {cache,first}=observedCache(t),current=authoredFrame(80,{covered:true,changed:true}),f=current.frame,p=current.patch;
  // This API receives caller protection through writable, not face landmarks.
  const callerFace=at(6,2),protectedCells=[callerFace];
  f.rgba.set([175,125,105,255],callerFace*4);f.confidenceMasks[0][callerFace]=0;f.confidenceMasks[1][callerFace]=1;p.writable[callerFace]=0;
  for(const category of [2,3,4,5]) {
    const i=at(4+category,4);protectedCells.push(i);
    for(const mask of f.confidenceMasks)mask[i]=0;
    f.confidenceMasks[1][i]=.8;f.confidenceMasks[category][i]=.2;p.writable[i]=1;
    f.rgba.set([170+category,120,100,255],i*4);
  }
  p.rgba.set(f.rgba);
  protectedCells.forEach((i,j)=>{p.alpha[i]=96+j;p.rgba.set([200+j,150,175,255],i*4);});
  const sourceBefore=structuredClone(f),writableBefore=p.writable.slice(),patchRGBBefore=p.rgba.slice(),patchAlphaBefore=p.alpha.slice();
  assert.equal(cache.process(f,p).temporalCacheStatus,'stable');
  assert.deepEqual(f,sourceBefore,'source RGBA, six masks and frame metadata are read-only');
  assert.deepEqual(p.writable,writableBefore);
  for(let i=0;i<COUNT;i++)if(!writableBefore[i]||protectedCells.includes(i)) {
    assert.equal(p.alpha[i],patchAlphaBefore[i]);
    assert.deepEqual(pixel(p.rgba,i),pixel(patchRGBBefore,i));
  }
  // A positive control prevents an implementation that simply disables all fills.
  for(const i of remote){assert.equal(p.alpha[i],255);assert.deepEqual(pixel(p.rgba,i),pixel(first.truth,i));}
});
