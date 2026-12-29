import test from 'node:test';
import assert from 'node:assert/strict';
import {generateReferenceHairSurface,referenceDepthPrior,photoExposureGain} from '../web/browser-hair/photo-depth.mjs';
import {setPhotoHairExposure} from '../web/browser-hair/photo-hair.mjs';
import {HAIR_STYLE_IDS} from '../web/browser-hair/styles.mjs';

function matrix(yaw=0,roll=0){const cy=Math.cos(yaw),sy=Math.sin(yaw),cr=Math.cos(roll),sr=Math.sin(roll);return [cr*cy,sr*cy,-sy,0,-sr,cr,0,0,cr*sy,sr*sy,cy,0,1.1,-2.4,-45,1];}
function project(m,fit,p){return [fit.scale*(m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12])+fit.tx,-fit.scale*(m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13])+fit.ty];}
const fit={valid:true,scale:16.3,tx:210,ty:140};

test('all six curved photo styles preserve the actual yawed and rolled reference projection',()=>{
  const m=matrix(.43,-.18);
  for(const styleId of HAIR_STYLE_IDS){
    const data=generateReferenceHairSurface({matrix:m,fit,styleId});
    assert.equal(data.stats.triangles,1536);assert.equal(data.stats.projection,'reference-curved-surface');
    assert.equal(data.stats.unseenHairReconstructed,false);assert.ok(data.stats.maxDepth-data.stats.minDepth>4);
    assert.ok(data.stats.maxReferenceProjectionError<1e-9);
    for(let i=0;i<data.positions.length/3;i++){
      const [x,y]=project(m,fit,data.positions.slice(i*3,i*3+3));
      assert.ok(Math.abs(x-data.uvs[i*2]*512)<.0001);
      assert.ok(Math.abs(y-(1-data.uvs[i*2+1])*512)<.0001);
    }
  }
});

test('curved reference has real depth parallax while the explicit flat mode stays planar',()=>{
  const m=matrix(.25,.08),curved=generateReferenceHairSurface({matrix:m,fit,styleId:'softbob'}),flat=generateReferenceHairSurface({matrix:m,fit,styleId:'softbob',curved:false});
  assert.equal(flat.stats.projection,'reference-front-plane');assert.equal(flat.stats.minDepth,5);assert.equal(flat.stats.maxDepth,5);
  const turned=matrix(-.35,.08);let maximumDifference=0;
  for(let i=0;i<curved.positions.length;i+=3){const a=project(turned,fit,curved.positions.slice(i,i+3)),b=project(turned,fit,flat.positions.slice(i,i+3));maximumDifference=Math.max(maximumDifference,Math.hypot(a[0]-b[0],a[1]-b[1]));}
  assert.ok(maximumDifference>20,'a changed viewpoint must reveal the bounded depth prior');
  assert.ok(referenceDepthPrior(0,5,'softbob')>referenceDepthPrior(11,5,'softbob')+4);
});

test('curved surface topology stays finite, bounded and non-degenerate',()=>{
  const data=generateReferenceHairSurface({matrix:matrix(.4,-.1),fit,styleId:'wave'}),p=data.positions;
  assert.ok([...p,...data.uvs].every(Number.isFinite));assert.ok([...data.uvs].every(n=>n>=0&&n<=1));
  for(let i=0;i<data.indices.length;i+=3){
    const [a,b,c]=[...data.indices.slice(i,i+3)].map(n=>n*3),u=[p[b]-p[a],p[b+1]-p[a+1],p[b+2]-p[a+2]],v=[p[c]-p[a],p[c+1]-p[a+1],p[c+2]-p[a+2]];
    assert.ok(Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])>1e-6);
  }
  for(const args of [{columns:0},{rows:65},{width:0},{fit:{...fit,scale:0}},{matrix:Array(16).fill(NaN)}])assert.throws(()=>generateReferenceHairSurface({matrix:matrix(),fit,styleId:'bob',...args}));
});

test('photo exposure is bounded, neutral on unknown samples and applies without touching the texture',()=>{
  assert.equal(photoExposureGain(.4,.4),1);assert.equal(photoExposureGain(.4,.01),1);assert.equal(photoExposureGain(NaN,.4),1);
  assert.equal(photoExposureGain(.8,.05),.72);assert.equal(photoExposureGain(.1,.8),1.22);
  const colorCalls=[],texture={ownedPixels:'unchanged'},material={map:texture,color:{setRGB:(...args)=>colorCalls.push(args)}};
  const group={userData:{photoTexture:true},traverse(fn){fn({material});}};
  assert.equal(setPhotoHairExposure(group,2),true);assert.deepEqual(colorCalls.at(-1),[1.22,1.22,1.22]);assert.equal(material.map,texture);
  assert.equal(setPhotoHairExposure({userData:{}},1),false);assert.throws(()=>setPhotoHairExposure(group,NaN),{code:'reference_exposure_invalid'});
});
