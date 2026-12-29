// Portable black-box regression draft. Copy to the app test/ directory only
// after the held candidate qualifies; this file has not been run here.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createObservedBackgroundCache} from '../web/browser-hair/cleanup-temporal.mjs';

function scene({width=24,height=20,cues=[[5,9],[5,10],[6,10]],firstHair=9,lastHair=17}={}) {
  const count=width*height,rgba=new Uint8ClampedArray(count*4);
  for(let i=0;i<count;i++)rgba.set([215,215,215,255],i*4);
  const background=Array.from({length:6},()=>new Float32Array(count).fill(.002));
  background[0].fill(.99);
  const masks=background.map(a=>a.slice()),current=rgba.slice(),writable=new Uint8Array(count),hair=[];
  for(let x=firstHair;x<=lastHair;x++) {
    const i=10*width+x;hair.push(i);masks[0][i]=.002;masks[1][i]=.99;
    writable[i]=1;current.set([20,30,40,255],i*4);
  }
  for(const[x,y]of cues)current[(y*width+x)*4]=80;
  return {width,height,count,hair,writable,
    warmup:{width,height,rgba,confidenceMasks:background,timestamp:1000},
    current:{width,height,rgba:current,confidenceMasks:masks,timestamp:1080}};
}
function patch(frame,writable) {
  return {rgba:frame.rgba.slice(),alpha:new Uint8ClampedArray(writable.length),writable:writable.slice()};
}
function start(s) {
  const cache=createObservedBackgroundCache();
  cache.process(s.warmup,patch(s.warmup,new Uint8Array(s.count)));
  return cache;
}
function color(p,i){return [...p.rgba.subarray(i*4,i*4+3)];}
function filled(p,i){return p.alpha[i]>0;}

test('two connected background changes keep previously observed remote hair evidence',()=>{
  const s=scene({cues:[[5,10],[6,10]]}),c=start(s),p=patch(s.current,s.writable);
  try {
    const stats=c.process(s.current,p);
    assert.equal(stats.temporalFilledPixels,9);
    for(const i of s.hair){assert.ok(filled(p,i));assert.deepEqual(color(p,i),[215,215,215]);}
  } finally {c.dispose();}
});

test('qualified changes stop nearby reuse while retaining the far part of one hair component',()=>{
  const s=scene(),c=start(s),p=patch(s.current,s.writable);
  try {
    const stats=c.process(s.current,p);
    assert.equal(stats.temporalFilledPixels,7);
    for(const i of s.hair.slice(0,2)){assert.equal(p.alpha[i],0);assert.deepEqual(color(p,i),[20,30,40]);}
    for(const i of s.hair.slice(2)){assert.ok(filled(p,i));assert.deepEqual(color(p,i),[215,215,215]);}
  } finally {c.dispose();}
});

test('diagonally connected changes qualify without extending reuse suppression beyond four cells',()=>{
  const s=scene({cues:[[5,9],[6,10],[7,11]]}),c=start(s),p=patch(s.current,s.writable);
  try {
    assert.equal(c.process(s.current,p).temporalFilledPixels,6);
    for(const i of s.hair.slice(0,3))assert.equal(p.alpha[i],0);
    for(const i of s.hair.slice(3))assert.ok(filled(p,i));
  } finally {c.dispose();}
});

test('opposite row edges do not connect unrelated background changes',()=>{
  const s=scene({cues:[[23,9],[0,10],[0,11]],firstHair:3,lastHair:11}),c=start(s),p=patch(s.current,s.writable);
  try {
    assert.equal(c.process(s.current,p).temporalFilledPixels,9);
    for(const i of s.hair)assert.ok(filled(p,i));
  } finally {c.dispose();}
});

test('three total outliers in smaller disconnected groups do not qualify as one signal',()=>{
  const s=scene({cues:[[5,8],[5,9],[6,12]]}),c=start(s),p=patch(s.current,s.writable);
  try {
    assert.equal(c.process(s.current,p).temporalFilledPixels,9);
    for(const i of s.hair)assert.ok(filled(p,i));
  } finally {c.dispose();}
});

test('nonwritable and protected evidence survives a nearby change for later eligible reuse',()=>{
  const s=scene(),c=start(s),m=s.current.confidenceMasks;
  s.writable[s.hair[0]]=0;
  m[2][s.hair[1]]=.125;
  m[3][s.hair[2]]=NaN;
  m[0][s.hair[3]]=.2;
  m[1][s.hair[4]]=.70;
  const original=s.current.rgba.slice(),maskCopies=m.map(a=>a.slice()),flags=s.writable.slice(),p=patch(s.current,s.writable);
  try {
    assert.equal(c.process(s.current,p).temporalFilledPixels,4);
    for(const i of s.hair.slice(0,5))assert.equal(p.alpha[i],0);
    assert.deepEqual(s.current.rgba,original);
    assert.deepEqual(m,maskCopies);
    assert.deepEqual(s.writable,flags);
    assert.deepEqual(p.writable,flags);
    // No new background observations occur at these cells in this next frame.
    const nextMasks=m.map(a=>a.slice()),nextFlags=s.writable.slice();
    for(const i of s.hair){nextFlags[i]=1;for(let k=0;k<6;k++)nextMasks[k][i]=.002;nextMasks[1][i]=.99;}
    const next={...s.current,confidenceMasks:nextMasks,timestamp:1160},after=patch(next,nextFlags);
    assert.equal(c.process(next,after).temporalFilledPixels,9);
    for(const i of s.hair){assert.ok(filled(after,i));assert.deepEqual(color(after,i),[215,215,215]);}
  } finally {c.dispose();}
});

test('larger legacy cache frames retain original reuse outside the supplemental analysis scope',()=>{
  const s=scene({width:257}),c=start(s),p=patch(s.current,s.writable);
  try {
    assert.equal(c.process(s.current,p).temporalFilledPixels,9);
    for(const i of s.hair){assert.ok(filled(p,i));assert.deepEqual(color(p,i),[215,215,215]);}
  } finally {c.dispose();}
});
