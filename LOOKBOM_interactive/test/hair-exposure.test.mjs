import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleFaceLuminance,createExposureTracker} from '../web/browser-hair/exposure.mjs';

test('cheek luminance ignores a bright background and tolerates a clipped patch',()=>{
  const pixels=new Uint8ClampedArray(64*64*4).fill(255), landmarks=[];
  for (const index of [50,101,280,330]) landmarks[index]={x:.5,y:.5};
  for(let y=30;y<=34;y++)for(let x=30;x<=34;x++)pixels.set([80,80,80,255],(y*64+x)*4);
  assert.ok(Math.abs(sampleFaceLuminance(pixels,64,64,landmarks)-80/255)<1e-10);
  landmarks[50]={x:-1,y:0};
  assert.ok(sampleFaceLuminance(pixels,64,64,landmarks)<.4);
  assert.equal(sampleFaceLuminance(pixels,63,64,landmarks),null);
  assert.equal(sampleFaceLuminance(pixels,64,64,[]),null);
});

test('exposure adapts to the same user gradually and resets across missing frames',()=>{
  const tracker=createExposureTracker();
  assert.equal(tracker.update(.25,0),1);
  const first=tracker.update(.5,50);
  assert.ok(first>1&&first<1.22);
  let gain=first;
  for(let t=100;t<=1000;t+=50)gain=tracker.update(.5,t);
  assert.ok(gain>1.2&&gain<=1.22);
  assert.equal(tracker.update(.7,2000),1,'a gap establishes a new current-user baseline');
  assert.equal(tracker.update(null,2050),1);
  assert.equal(tracker.update(.1,2100),1);
  tracker.reset(); assert.equal(tracker.update(.8,2150),1);
});
