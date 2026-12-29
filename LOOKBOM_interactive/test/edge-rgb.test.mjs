import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareReferenceTextureRGBA} from '../web/browser-hair/edge-rgb.mjs';

function fixture(width,height=1){
  return {width,height,rgba:new Uint8ClampedArray(width*height*4),alpha:new Uint8ClampedArray(width*height),foregroundSeeds:new Uint8Array(width*height),protectedMask:new Uint8Array(width*height)};
}
function pixel(input,i,rgb,alpha=255,sourceAlpha=255){input.rgba.set([...rgb,sourceAlpha],i*4);input.alpha[i]=alpha;}
function masked(input){const result=new Uint8ClampedArray(input.rgba.length);for(let i=0;i<input.alpha.length;i++)if(input.alpha[i]){result.set(input.rgba.subarray(i*4,i*4+3),i*4);result[i*4+3]=Math.min(input.alpha[i],input.rgba[i*4+3]);}return result;}
const composite=(rgb,a,bg)=>rgb.map((value,i)=>value*a+bg[i]*(1-a));
const error=(a,b)=>a.reduce((sum,value,i)=>sum+Math.abs(value-b[i]),0);

test('known foreground and alpha fixture reduces white-background edge colour error on new backgrounds',()=>{
  const input=fixture(7),foreground=[28,19,14],coverage=[255,192,128,64,0,0,0];
  for(let i=0;i<coverage.length;i++)pixel(input,i,foreground.map(value=>Math.round(value*coverage[i]/255+255*(1-coverage[i]/255))),coverage[i]);
  input.foregroundSeeds[0]=1;
  const source=new Uint8ClampedArray(input.rgba),alpha=new Uint8ClampedArray(input.alpha),result=prepareReferenceTextureRGBA(input),before=masked(input);
  for(const bg of [[0,0,0],[18,30,70],[230,220,210]]){
    let priorError=0,nextError=0;
    for(let i=1;i<=3;i++){
      const a=coverage[i]/255,target=composite(foreground,a,bg);
      priorError+=error(composite([...before.subarray(i*4,i*4+3)],a,bg),target);
      nextError+=error(composite([...result.rgba.subarray(i*4,i*4+3)],a,bg),target);
    }
    assert.ok(nextError<priorError*.85,`${nextError} should improve on ${priorError}`);
  }
  assert.deepEqual(input.rgba,source);assert.deepEqual(input.alpha,alpha);
  assert.deepEqual([...result.rgba.filter((_,i)=>i%4===3)],[...before.filter((_,i)=>i%4===3)]);
  assert.equal(result.stats.correctedEdgePixels,3);assert.equal(result.stats.physicalUnmix,false);
});

test('original seeds, opaque highlights and source alpha limits are preserved exactly',()=>{
  const input=fixture(5);pixel(input,0,[18,12,8],210);pixel(input,1,[240,224,190],230);pixel(input,2,[30,20,10],255);pixel(input,3,[170,160,150],220,120);pixel(input,4,[11,20,30],0);
  input.foregroundSeeds[0]=input.foregroundSeeds[2]=1;
  const result=prepareReferenceTextureRGBA({...input,paddingRadius:0});
  for(const i of [0,1,2])assert.deepEqual(result.rgba.subarray(i*4,i*4+4),masked(input).subarray(i*4,i*4+4));
  assert.equal(result.rgba[15],120);assert.equal(result.rgba[19],0);
});

test('transparent foreground RGB extension reduces the half-texel black halo without expanding alpha',()=>{
  const input=fixture(3),foreground=[80,60,40];pixel(input,0,foreground);pixel(input,1,[255,255,255],0);pixel(input,2,[255,255,255],0);input.foregroundSeeds[0]=1;
  const before=masked(input),result=prepareReferenceTextureRGBA({...input,paddingRadius:1});
  function sample(array){return Array.from({length:4},(_,channel)=>(array[channel]+array[4+channel])/2);}
  const prior=sample(before),next=sample(result.rgba),target=foreground.map(v=>v*.5);
  assert.equal(prior[3],next[3]);
  assert.ok(error(next.slice(0,3).map(v=>v*next[3]/255),target)<error(prior.slice(0,3).map(v=>v*prior[3]/255),target)*.01);
  assert.deepEqual([...result.rgba.subarray(4,8)],[...foreground,0]);assert.deepEqual([...result.rgba.subarray(8,12)],[0,0,0,0]);
  assert.equal(result.stats.paddedTransparentPixels,1);
});

test('protected source face and skin colours cannot donate, carry a path or receive transparent padding',()=>{
  const input=fixture(7);pixel(input,0,[20,15,10]);pixel(input,1,[150,145,140],100);pixel(input,2,[255,0,255],0);pixel(input,3,[0,255,0],0);pixel(input,4,[255,0,255],200);pixel(input,5,[80,160,220],100);pixel(input,6,[255,255,255],0);
  input.foregroundSeeds[0]=input.foregroundSeeds[2]=input.foregroundSeeds[4]=1;input.protectedMask[2]=input.protectedMask[3]=input.protectedMask[4]=1;
  const result=prepareReferenceTextureRGBA(input);
  assert.deepEqual([...result.rgba.subarray(8,16)],[0,0,0,0,0,0,0,0]);
  assert.deepEqual([...result.rgba.subarray(16,24)],[255,0,255,200,80,160,220,100]);
  assert.deepEqual([...result.rgba.subarray(24,28)],[0,0,0,0]);
  assert.equal(result.stats.foregroundSeedPixels,1);assert.equal(result.stats.protectedTransparentPixels,2);assert.equal(result.stats.noDonorEdgePixels,1);
});

test('visible components do not borrow across transparent gaps even when a different hair colour is nearby',()=>{
  const input=fixture(9);
  for(let i=0;i<9;i++)pixel(input,i,[200,190,180],[255,100,100,0,90,90,0,100,255][i]);
  pixel(input,0,[150,30,15]);pixel(input,8,[15,40,160]);input.foregroundSeeds[0]=input.foregroundSeeds[8]=1;
  const result=prepareReferenceTextureRGBA(input);
  assert.deepEqual([...result.rgba.subarray(16,24)],[200,190,180,90,200,190,180,90]);
  assert.equal(result.stats.noDonorEdgePixels,2);
  assert.ok(result.rgba[4]>result.rgba[6]);assert.ok(result.rgba[30]>result.rgba[28]);
});

test('donor paths and transparent extension stop at their configured radii and image borders',()=>{
  const input=fixture(6);for(let i=0;i<6;i++)pixel(input,i,[200,190,180],i===5?0:i===0?255:100);pixel(input,0,[20,15,10]);input.foregroundSeeds[0]=1;
  const result=prepareReferenceTextureRGBA({...input,donorRadius:2,paddingRadius:2});
  assert.ok(result.rgba[4]<200);assert.ok(result.rgba[8]<200);assert.equal(result.rgba[12],200);assert.equal(result.rgba[16],200);assert.equal(result.rgba[20],0);
  const border=fixture(3,2);pixel(border,2,[80,60,40]);pixel(border,3,[200,190,180],100);border.foregroundSeeds[2]=1;
  const edge=prepareReferenceTextureRGBA({...border,paddingRadius:0});assert.equal(edge.rgba[12],200,'row ends cannot become neighbours');
});

test('missing or unusable seeds preserve masked RGB and report fallback without borrowing hidden source colours',()=>{
  const input=fixture(4);pixel(input,0,[20,10,5],100);pixel(input,1,[255,0,255],0);pixel(input,2,[0,255,0],0);pixel(input,3,[17,18,19],100,0);input.foregroundSeeds[1]=input.foregroundSeeds[3]=1;
  const result=prepareReferenceTextureRGBA(input);
  assert.deepEqual(result.rgba,masked(input));assert.equal(result.stats.seedFallback,true);assert.equal(result.stats.foregroundSeedPixels,0);assert.equal(result.stats.noDonorEdgePixels,1);assert.equal(result.stats.paddedTransparentPixels,0);
});

test('invalid dimensions, masks and search ranges fail before processing',()=>{
  const input=fixture(2);
  for(const override of [{width:0},{height:2049},{rgba:new Uint8Array(8)},{alpha:new Uint8ClampedArray(1)},{foregroundSeeds:new Uint8Array(1)},{protectedMask:null},{donorRadius:0},{donorRadius:13},{paddingRadius:5},{paddingRadius:NaN}])assert.throws(()=>prepareReferenceTextureRGBA({...input,...override}),{code:'reference_edge_rgb_invalid'});
});
