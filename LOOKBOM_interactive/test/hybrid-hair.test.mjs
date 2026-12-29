import test from 'node:test';
import assert from 'node:assert/strict';
import {generateHairGeometry} from '../web/browser-hair/geometry.mjs';
import {HAIR_STYLE_IDS,hairStyleProfile} from '../web/browser-hair/styles.mjs';
import {selectHybridSideBackGeometry,generateHybridSideBackGeometry,hybridYawOpacity,createHybridHairLibrary} from '../web/browser-hair/hybrid-hair.mjs';

const variants=new Map(HAIR_STYLE_IDS.map(id=>{const source=generateHairGeometry(id);return [id,{source,data:selectHybridSideBackGeometry(source)}];}));
const radians=degrees=>degrees*Math.PI/180;

test('all six hybrids retain complete source cards and exclude every generated fringe and curtain wisp',()=>{
  for(const [id,{source,data}] of variants){
    const selected=new Set(data.sourceVertexIndices),profile=hairStyleProfile(id);
    const firstFront=profile.cards*profile.layers*3*(profile.segments+1);
    const frontalCount=profile.fringe==='mens'?28:profile.fringe==='curtain'?24:18;
    const frontalVertices=2*frontalCount*3*((profile.fringe==='mens'?18:19)+1)+(profile.fringe==='curtain'?26*3*15:0);
    for(const old of selected)assert.ok(old<firstFront||old>=firstFront+frontalVertices,`${id} copied a front/fringe vertex ${old}`);
    let sourceTriangles=0;
    for(let i=0;i<source.indices.length;i+=3){
      const included=[0,1,2].map(k=>selected.has(source.indices[i+k]));
      assert.ok(included.every(Boolean)||included.every(value=>!value),`${id} clipped part of a connected card`);
      if(included[0])sourceTriangles++;
    }
    assert.equal(data.indices.length/3,sourceTriangles);
    for(const card of data.cards){
      assert.ok(card.frontAngle>=Math.PI/2);assert.ok(card.centroid[2]<=-2);assert.ok(card.normal[2]<=.35);assert.ok(card.maxZ<=-2);assert.ok(card.minFrontAngle>=Math.PI/2);
      for(let v=card.firstVertex;v<card.firstVertex+card.vertices;v++){
        const [x,y,z]=data.positions.subarray(v*3,v*3+3);
        assert.ok(z<=-2,`${id} retained a vertex in front of the scalp back plane`);assert.ok(Math.abs(Math.atan2(x,z+2))>=Math.PI/2);
        assert.ok(!(Math.abs(x)<5.5&&y>3&&y<12&&z>2));
      }
    }
  }
});

test('selection preserves source bytes, all retained strand attributes and deterministic azimuth balance',()=>{
  const source=generateHairGeometry('bob'),before=Object.fromEntries(['positions','normals','uvs','colors','indices'].map(key=>[key,new source[key].constructor(source[key])]));
  const first=selectHybridSideBackGeometry(source),second=selectHybridSideBackGeometry(source);
  for(const key of Object.keys(before))assert.deepEqual(source[key],before[key]);
  assert.deepEqual(first,second);
  for(let v=0;v<first.sourceVertexIndices.length;v++)for(const [key,size] of [['positions',3],['normals',3],['uvs',2],['colors',3]]){
    const old=first.sourceVertexIndices[v];assert.deepEqual(first[key].subarray(v*size,v*size+size),source[key].subarray(old*size,old*size+size));
  }
  for(const {data} of variants.values()){
    assert.ok(data.stats.cards>0&&data.stats.cards<=120);assert.ok(Math.abs(data.stats.leftCards-data.stats.rightCards)<=2);
    assert.ok(data.cards.some(card=>card.azimuth<-2.5)&&data.cards.some(card=>card.azimuth>2.5),'both halves of the back are represented');
  }
});

test('all hybrid geometries are finite, non-degenerate, bounded in cost and retain distinct style lengths',()=>{
  const endings=[];
  for(const [id,{data}] of variants){
    assert.ok(data.stats.triangles>0&&data.stats.triangles<=12000);assert.equal(data.stats.unseenBackReconstructed,false);assert.equal(data.stats.frontReferencePixelsUsed,false);assert.equal(data.stats.representation,'original-procedural-back-volume');assert.ok(data.stats.maxSelectedZ<=-2);assert.ok(data.stats.minSelectedFrontAngle>=Math.PI/2);
    assert.equal(data.positions.length/3,data.stats.vertices);assert.ok(data.indices.every(index=>index<data.stats.vertices));
    for(const array of [data.positions,data.normals,data.uvs,data.colors])assert.ok(array.every(Number.isFinite));
    assert.ok(data.uvs.every(value=>value>=0&&value<=1));
    for(let i=0;i<data.indices.length;i+=3){
      const points=[0,1,2].map(k=>[...data.positions.subarray(data.indices[i+k]*3,data.indices[i+k]*3+3)]),a=points[1].map((v,j)=>v-points[0][j]),b=points[2].map((v,j)=>v-points[0][j]);
      assert.ok(Math.hypot(a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])>1e-8,`${id} has a degenerate triangle`);
    }
    endings.push(data.stats.bounds.min[1]);
  }
  assert.equal(new Set(endings.map(value=>Math.round(value))).size,6);
  assert.ok(variants.get('wave').data.stats.bounds.min[1]<variants.get('bob').data.stats.bounds.min[1]-20);
  assert.ok(variants.get('parting').data.stats.bounds.min[1]>variants.get('bob').data.stats.bounds.min[1]+5);
});

test('subsampling remains whole-card and balanced at a smaller explicit cost limit',()=>{
  const data=generateHybridSideBackGeometry('wave',{maxCards:48});
  assert.equal(data.stats.cards,48);assert.ok(data.stats.triangles<=48*96);assert.ok(Math.abs(data.stats.leftCards-data.stats.rightCards)<=2);
  for(const invalid of [0,121,1.5,NaN])assert.throws(()=>generateHybridSideBackGeometry('bob',{maxCards:invalid}),{code:'hybrid_geometry_invalid'});
  assert.throws(()=>generateHybridSideBackGeometry('unknown'),{code:'style_unavailable'});
  assert.throws(()=>selectHybridSideBackGeometry({...variants.get('bob').source,indices:new Uint32Array([0,1,999999])}),{code:'hybrid_geometry_invalid'});
});

test('yaw fade is exactly hidden through twelve degrees, symmetric and continuous at both transition boundaries',()=>{
  for(const degree of [0,-0,1,-1,11.999,-11.999,12,-12])assert.equal(hybridYawOpacity(radians(degree)),0);
  assert.equal(hybridYawOpacity(radians(45)),.6);assert.equal(hybridYawOpacity(radians(-45)),.6);assert.equal(hybridYawOpacity(radians(60)),.6);
  let previous=0;
  for(let degree=12;degree<=45;degree+=.25){const opacity=hybridYawOpacity(radians(degree));assert.ok(opacity>=previous&&opacity<=.6);assert.equal(opacity,hybridYawOpacity(radians(-degree)));previous=opacity;}
  assert.ok(hybridYawOpacity(radians(12.001))<1e-8);assert.ok(.6-hybridYawOpacity(radians(44.999))<1e-8);
  for(const invalid of [NaN,Infinity,undefined,Math.PI+.01])assert.throws(()=>hybridYawOpacity(invalid),{code:'hybrid_pose_invalid'});
});

function runtimeProbe({duringMaterial}={}){
  const resources={geometries:[],materials:[],textures:[]};
  class Group{constructor(){this.children=[];this.userData={};this.visible=true;this.parent=null;}add(child){this.children.push(child);child.parent=this;}removeFromParent(){if(this.parent)this.parent.children=this.parent.children.filter(child=>child!==this);this.parent=null;}clear(){this.children=[];}}
  class Geometry{constructor(){this.attributes={};this.disposals=0;resources.geometries.push(this);}setAttribute(name,value){this.attributes[name]=value;}setIndex(value){this.index=value;}computeBoundingSphere(){}computeBoundingBox(){}dispose(){this.disposals++;}}
  class Attribute{constructor(array,size){this.array=array;this.itemSize=size;}}
  class Mesh{constructor(geometry,material){this.geometry=geometry;this.material=material;}}
  const createHairMaterial=()=>{const textures=Array.from({length:3},()=>({disposals:0,dispose(){this.disposals++;}}));resources.textures.push(...textures);const material={alphaTest:.28,roughness:.64,specularIntensity:.8,clearcoat:.4,metalness:.2,color:{unchanged:true},disposals:0,textures};resources.materials.push(material);duringMaterial?.();return material;};
  const disposeHairMaterial=material=>{material.disposals++;for(const texture of material.textures)texture.dispose();};
  return {resources,runtime:{THREE:{Group,BufferGeometry:Geometry,BufferAttribute:Attribute,Mesh},createHairMaterial,disposeHairMaterial}};
}

test('the owned hybrid group has zero frontal contribution, a stable fade shader and exact-once resource disposal',async()=>{
  const {resources,runtime}=runtimeProbe(),library=await createHybridHairLibrary({loadRuntime:async()=>runtime});
  const first=library.createStyle('bob'),second=library.createStyle('wave'),mesh=first.children[0],material=mesh.material,color=material.color;
  assert.equal(first.visible,false);assert.equal(material.opacity,0);assert.equal(mesh.name,'LOOKBOM_procedural_side_back_cards');
  for(const degree of [0,-12,12]){assert.equal(library.updateStyle(first,radians(degree)),true);assert.equal(first.visible,false);assert.equal(material.opacity,0);assert.equal(material.alphaTest,1e-4);}
  library.updateStyle(first,radians(30));assert.ok(first.visible&&material.opacity>0&&material.opacity<.6);assert.equal(material.alphaTest,.28*material.opacity);
  assert.equal(material.transparent,true);assert.equal(material.depthWrite,false);assert.equal(material.alphaToCoverage,false);assert.equal(material.color,color);assert.ok(material.roughness>=.85);assert.ok(material.specularIntensity<=.25);assert.equal(material.clearcoat,0);assert.equal(material.metalness,0);assert.equal(material.textures.length,3);
  assert.throws(()=>library.updateStyle(first,NaN),{code:'hybrid_pose_invalid'});assert.equal(first.visible,false);assert.equal(material.opacity,0);
  assert.equal(library.disposeStyle(first),true);assert.equal(library.disposeStyle(first),false);assert.equal(library.updateStyle(first,0),false);
  library.dispose();library.dispose();assert.equal(library.createStyle('bob'),null);assert.equal(second.visible,false);
  for(const resource of [...resources.geometries,...resources.materials,...resources.textures])assert.equal(resource.disposals,1);
});

test('abort during pending runtime loading allocates nothing, and a later abort releases every owned style once',async()=>{
  const delayed=runtimeProbe(),controller=new AbortController();let resolve;
  const pending=createHybridHairLibrary({signal:controller.signal,loadRuntime:()=>new Promise(done=>{resolve=done;})});
  controller.abort();resolve(delayed.runtime);await assert.rejects(pending,{code:'initialization_cancelled'});assert.equal(delayed.resources.geometries.length,0);
  const live=runtimeProbe(),next=new AbortController(),library=await createHybridHairLibrary({signal:next.signal,loadRuntime:async()=>live.runtime});library.createStyle('bob');library.createStyle('color');next.abort();library.dispose();
  assert.equal(library.createStyle('bob'),null);for(const resource of [...live.resources.geometries,...live.resources.materials,...live.resources.textures])assert.equal(resource.disposals,1);
  const during=new AbortController(),interrupted=runtimeProbe({duringMaterial:()=>during.abort()}),last=await createHybridHairLibrary({signal:during.signal,loadRuntime:async()=>interrupted.runtime});
  assert.throws(()=>last.createStyle('bob'),{code:'initialization_cancelled'});for(const resource of [...interrupted.resources.geometries,...interrupted.resources.materials,...interrupted.resources.textures])assert.equal(resource.disposals,1);
});
