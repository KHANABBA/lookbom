import test from 'node:test';
import assert from 'node:assert/strict';
import {referenceHairTransform,referencePixelToCanonical,referenceHairAlpha,maskReferenceRGBA,PHOTO_FACE_OVAL,PHOTO_INNER_FACE} from '../web/browser-hair/photo-hair.mjs';

const identity=()=>[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
test('reference photo inverse preserves top/bottom, left/right and canonical depth',()=>{
  const transform=referenceHairTransform(identity(),{valid:true,scale:12,tx:256,ty:220},5);
  assert.deepEqual(referencePixelToCanonical(transform,256,220),{x:0,y:0,z:5});
  const top=referencePixelToCanonical(transform,232,160),bottom=referencePixelToCanonical(transform,280,280);
  assert.ok(top.x<0&&top.y>0);assert.ok(bottom.x>0&&bottom.y<0);
  assert.equal(top.x,-2);assert.equal(top.y,5);
});

test('rotated translated reference plane round-trips through the actual affine pose',()=>{
  const yaw=0.43,roll=-0.18,cy=Math.cos(yaw),sy=Math.sin(yaw),cr=Math.cos(roll),sr=Math.sin(roll);
  const m=[cr*cy,sr*cy,-sy,0,-sr,cr,0,0,cr*sy,sr*sy,cy,0,1.1,-2.4,-45,1];
  const fit={valid:true,scale:16.3,tx:210,ty:140},t=referenceHairTransform(m,fit,5);
  for(const [x,y] of [[0,12],[-9,-24],[12,-8]]){
    const sx=fit.scale*(m[0]*x+m[4]*y+m[8]*5+m[12])+fit.tx;
    const syPixel=-fit.scale*(m[1]*x+m[5]*y+m[9]*5+m[13])+fit.ty;
    const p=referencePixelToCanonical(t,sx,syPixel);assert.ok(Math.abs(p.x-x)<1e-10);assert.ok(Math.abs(p.y-y)<1e-10);
  }
});

test('singular side-facing and projective reference transforms are rejected without fake fitting',()=>{
  const fit={valid:true,scale:10,tx:200,ty:200};
  const side=identity();side[0]=0.01;assert.throws(()=>referenceHairTransform(side,fit),{code:'reference_pose_unsupported'});
  const projective=identity();projective[3]=0.1;assert.throws(()=>referenceHairTransform(projective,fit),{code:'reference_alignment_invalid'});
  assert.throws(()=>referenceHairTransform(identity(),{...fit,valid:false}),{code:'reference_alignment_invalid'});
});

function fixture(width=20,height=20){
  const confidenceMasks=Array.from({length:6},()=>new Float32Array(width*height));confidenceMasks[1].fill(1);
  const landmarks=Array.from({length:478},()=>({x:0.5,y:0.5}));
  PHOTO_FACE_OVAL.forEach((index,i)=>{const theta=i/PHOTO_FACE_OVAL.length*Math.PI*2;landmarks[index]={x:0.5+Math.cos(theta)*0.22,y:0.51+Math.sin(theta)*0.30};});
  PHOTO_INNER_FACE.slice(0,10).forEach((index,i)=>{landmarks[index]={x:0.30+i/9*0.40,y:0.35};});
  return {width,height,maskWidth:width,maskHeight:height,confidenceMasks,landmarks};
}
test('source face, brows, eyes, nose and mouth are excluded even when the model calls them hair',()=>{
  const input=fixture(),result=referenceHairAlpha(input);
  for(const [x,y] of [[8,8],[12,8],[10,10],[10,13]])assert.equal(result.alpha[y*20+x],0);
  assert.equal(result.alpha[1*20+1],255);assert.ok(result.protectedFacePixels>50);
});

test('only highly confident hair survives above the protected brow line to retain curtain fringe',()=>{
  const clearHair=fixture();assert.equal(referenceHairAlpha(clearHair).alpha[5*20+10],255);
  const uncertain=fixture();uncertain.confidenceMasks[1][5*20+10]=0.96;assert.equal(referenceHairAlpha(uncertain).alpha[5*20+10],0);
  const skin=fixture();skin.confidenceMasks[3][5*20+10]=0.04;assert.equal(referenceHairAlpha(skin).alpha[5*20+10],0);
});

test('skin, clothing, others, uncertain hair and background never become transferred pixels',()=>{
  for(const category of [2,3,4,5]){
    const input=fixture();input.confidenceMasks[category][0]=0.22;
    assert.equal(referenceHairAlpha(input).alpha[0],0);
  }
  const uncertain=fixture();uncertain.confidenceMasks[1][0]=0.6;assert.equal(referenceHairAlpha(uncertain).alpha[0],0);
  const background=fixture();background.confidenceMasks[1][0]=0.8;background.confidenceMasks[0][0]=0.7;assert.equal(referenceHairAlpha(background).alpha[0],0);
  const invalid=fixture();invalid.confidenceMasks[3][0]=NaN;assert.equal(referenceHairAlpha(invalid).alpha[0],0);
});

test('mask resampling handles a lower-resolution SDK output and requires a valid reference face',()=>{
  const input=fixture();input.maskWidth=input.maskHeight=10;input.confidenceMasks=Array.from({length:6},()=>new Float32Array(100));input.confidenceMasks[1].fill(1);
  const result=referenceHairAlpha(input);assert.equal(result.alpha.length,400);assert.equal(result.alpha[0],255);assert.equal(result.alpha[210],0);
  assert.throws(()=>referenceHairAlpha({...input,landmarks:[]}),{code:'reference_face_missing'});
});

test('hidden source pixels have zero RGB while visible hair preserves the original photograph',()=>{
  const source=new Uint8ClampedArray([220,170,160,255,12,8,7,255,99,100,101,255]);
  const rgba=maskReferenceRGBA(source,new Uint8ClampedArray([0,212,0]));
  assert.deepEqual([...rgba],[0,0,0,0,12,8,7,212,0,0,0,0]);
  assert.deepEqual([...source],[220,170,160,255,12,8,7,255,99,100,101,255]);
});
