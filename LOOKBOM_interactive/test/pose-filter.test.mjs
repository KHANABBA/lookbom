import test from 'node:test';
import assert from 'node:assert/strict';
import {createHeadPoseFilter,composeHeadPose,decomposeHeadPose} from '../web/browser-hair/pose-filter.mjs';

const pose=(x=0,yaw=0,scale=20)=>({position:[x,180,-900],rotation:[0,Math.sin(yaw/2),0,Math.cos(yaw/2)],scale});
const matrix=(x=0,yaw=0,scale=20)=>composeHeadPose(pose(x,yaw,scale));

test('head pose decomposition round-trips uniformly scaled rotations and rejects reflections/shear',()=>{
  for(const yaw of [-3.1,-.5,0,.7,3.1]){const a=matrix(123,yaw,19),b=composeHeadPose(decomposeHeadPose(a));for(let i=0;i<16;i++)assert.ok(Math.abs(a[i]-b[i])<1e-10);}
  const mirror=matrix();mirror[0]*=-1;assert.throws(()=>decomposeHeadPose(mirror),{code:'pose_filter_invalid'});
  const shear=matrix();shear[4]=10;assert.throws(()=>decomposeHeadPose(shear),{code:'pose_filter_invalid'});
});

test('adaptive filter reduces measured stationary translation and rotation jitter',()=>{
  const filter=createHeadPoseFilter(),raw=[],smoothed=[],rawRotation=[],smoothRotation=[];
  for(let i=0;i<100;i++){
    const x=i%2?1:-1,yaw=i%2?.008:-.008,result=filter.update(matrix(x,yaw),i*50),f=decomposeHeadPose(result.matrix);
    if(i>20){raw.push(x*x);smoothed.push(f.position[0]**2);rawRotation.push(yaw*yaw);smoothRotation.push((2*Math.atan2(f.rotation[1],f.rotation[3]))**2);}
  }
  const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
  assert.ok(Math.sqrt(mean(smoothed))<Math.sqrt(mean(raw))*.75);
  assert.ok(Math.sqrt(mean(smoothRotation))<Math.sqrt(mean(rawRotation))*.85);
});

test('fast head movements raise cutoff instead of dragging an old hair pose behind the face',()=>{
  const filter=createHeadPoseFilter();filter.update(matrix(),0);
  const fast=filter.update(matrix(100,.6),50);
  assert.equal(fast.reset,false);assert.ok(fast.positionAlpha>.98);assert.ok(fast.rotationAlpha>.98);
  assert.ok(fast.translationLagCanonical<.06);assert.ok(fast.rotationLagRadians<.025);
});

test('gaps, reacquisition, resolution/scale jumps and explicit reset do not interpolate stale poses',()=>{
  const filter=createHeadPoseFilter();filter.update(matrix(),0);
  assert.equal(filter.update(matrix(30),300).reset,true);
  assert.equal(filter.update(matrix(30,0,40),350).reset,true);
  assert.equal(filter.update(matrix(800,0,40),400).reset,true);
  filter.reset();const after=filter.update(matrix(-80),450);assert.equal(after.reset,true);assert.equal(after.matrix[12],-80);
  assert.equal(filter.update(matrix(70),10).reset,true);
});

test('quaternion filtering takes the short path across the rotation wrap boundary',()=>{
  const filter=createHeadPoseFilter();filter.update(matrix(0,179*Math.PI/180),0);
  const output=decomposeHeadPose(filter.update(matrix(0,-179*Math.PI/180),50).matrix);
  assert.ok(Math.abs(output.rotation[1])>.999,'rotation stays near 180 degrees instead of passing through zero');
});

test('same-frame redraw reuses a defensive copy and malformed input fails honestly',()=>{
  const filter=createHeadPoseFilter();filter.update(matrix(),0);const a=filter.update(matrix(1),50),expected=a.matrix[12];a.matrix[12]=1e9;
  const reused=filter.update(matrix(1),50);assert.equal(reused.reused,true);assert.equal(reused.matrix[12],expected);
  assert.throws(()=>filter.update(Array(16).fill(NaN),100),{code:'pose_filter_invalid'});
  assert.throws(()=>filter.update(matrix(),NaN),{code:'pose_filter_invalid'});
  assert.throws(()=>createHeadPoseFilter({maxGapMs:0}),{code:'pose_filter_invalid'});
});
