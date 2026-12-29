import test from 'node:test';
import assert from 'node:assert/strict';
import {referenceHairAlpha,maskReferenceRGBA,PHOTO_FACE_OVAL,PHOTO_INNER_FACE} from '../web/browser-hair/photo-hair.mjs';
import {prepareReferenceTextureRGBA} from '../web/browser-hair/edge-rgb.mjs';

function fixture(){
  const width=20,height=20,confidenceMasks=Array.from({length:6},()=>new Float32Array(width*height));confidenceMasks[1].fill(1);
  const landmarks=Array.from({length:478},()=>({x:.5,y:.5}));
  PHOTO_FACE_OVAL.forEach((index,i)=>{const theta=i/PHOTO_FACE_OVAL.length*Math.PI*2;landmarks[index]={x:.5+Math.cos(theta)*.22,y:.51+Math.sin(theta)*.30};});
  PHOTO_INNER_FACE.slice(0,10).forEach((index,i)=>{landmarks[index]={x:.30+i/9*.40,y:.35};});
  return {width,height,maskWidth:width,maskHeight:height,confidenceMasks,landmarks};
}

test('real model-scale foreground thresholds accept confident hair but reject background, protected classes and identity pixels',()=>{
  const input=fixture();
  for(let i=0;i<5;i++)input.confidenceMasks[1][i]=.90;
  input.confidenceMasks[0][0]=.025;input.confidenceMasks[3][0]=.025;
  input.confidenceMasks[0][1]=.026;input.confidenceMasks[2][2]=.026;input.confidenceMasks[1][3]=.89;input.confidenceMasks[3][4]=NaN;
  input.confidenceMasks[1][5*20+10]=.96;
  const result=referenceHairAlpha(input);
  assert.equal(result.foregroundSeeds[0],1,'the nominal .90/.025 boundary survives float32 storage');
  for(const i of [1,2,3,4,8*20+8,5*20+10])assert.equal(result.foregroundSeeds[i],0);
  assert.equal(result.protectedMask[2],1);assert.equal(result.protectedMask[4],1);
  for(const i of [8*20+8,5*20+10]){assert.equal(result.alpha[i],0);assert.equal(result.protectedMask[i],1);}
  assert.ok(result.foregroundSeedPixels>0);
});

test('identity-protected source face stays zero RGBA after actual mask and RGB padding preparation',()=>{
  const input=fixture(),extracted=referenceHairAlpha(input),rgba=new Uint8ClampedArray(20*20*4);
  for(let i=0;i<400;i++)rgba.set(extracted.protectedMask[i]?[255,0,255,255]:[30,20,10,255],i*4);
  const before=maskReferenceRGBA(rgba,extracted.alpha),prepared=prepareReferenceTextureRGBA({rgba,alpha:extracted.alpha,foregroundSeeds:extracted.foregroundSeeds,protectedMask:extracted.protectedMask,width:20,height:20});
  for(let i=0;i<400;i++){
    assert.equal(prepared.rgba[i*4+3],before[i*4+3]);
    if(extracted.protectedMask[i]&&!extracted.alpha[i])assert.deepEqual([...prepared.rgba.subarray(i*4,i*4+4)],[0,0,0,0]);
  }
  for(const [x,y] of [[8,8],[12,8],[10,10],[10,13]])assert.deepEqual([...prepared.rgba.subarray((y*20+x)*4,(y*20+x)*4+4)],[0,0,0,0]);
});
