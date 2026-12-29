import { generateHairGeometry } from './geometry.mjs';
import { hairStyleProfile } from './styles.mjs';

const failure=code=>Object.assign(new Error(code),{code});
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=t=>t*t*(3-2*t);
const validateMaxCards=value=>{if(!Number.isInteger(value)||value<1||value>120)throw failure('hybrid_geometry_invalid');};
const YAW_START=12*Math.PI/180,YAW_END=45*Math.PI/180;

/** Original side/back fill only. It does not reconstruct an unseen hairstyle. */
export function hybridYawOpacity(yawRadians){
  if(!Number.isFinite(yawRadians)||Math.abs(yawRadians)>Math.PI)throw failure('hybrid_pose_invalid');
  const yaw=Math.abs(yawRadians);
  if(yaw<=YAW_START)return 0;
  return .60*smooth(clamp((yaw-YAW_START)/(YAW_END-YAW_START),0,1));
}

/**
 * Select complete connected ribbon cards without modifying the source buffers.
 * The scalp radial origin is (0,1.05,-2), so front angle uses centroid.z+2.
 * Front/fringe cards are excluded as whole cards, never clipped into triangles.
 * Every retained vertex must stay behind the canonical scalp back plane z=-2.
 */
export function selectHybridSideBackGeometry(source,{styleId=source?.stats?.styleId,maxCards=120}={}){
  hairStyleProfile(styleId);validateMaxCards(maxCards);
  const {positions,normals,uvs,colors,indices}=source||{},n=positions?.length/3;
  if(!(positions instanceof Float32Array)||!(normals instanceof Float32Array)||!(uvs instanceof Float32Array)||!(colors instanceof Float32Array)||!(indices instanceof Uint32Array)||!Number.isInteger(n)||n<3||normals.length!==positions.length||colors.length!==positions.length||uvs.length!==n*2||!indices.length||indices.length%3||![positions,normals,uvs,colors].every(array=>array.every(Number.isFinite))||!indices.every(index=>index<n))throw failure('hybrid_geometry_invalid');
  const parent=Int32Array.from({length:n},(_,i)=>i);
  const find=index=>{while(parent[index]!==index){parent[index]=parent[parent[index]];index=parent[index];}return index;};
  for(let i=0;i<indices.length;i+=3){const root=find(indices[i]);parent[find(indices[i+1])]=root;parent[find(indices[i+2])]=root;}
  const records=new Map();
  for(let i=0;i<n;i++){
    const root=find(i);
    if(!records.has(root))records.set(root,{sourceId:records.size,root,vertices:[],triangles:0,centroid:[0,0,0],normal:[0,0,0],centralFront:false,maxZ:-Infinity,minFrontAngle:Infinity});
    const card=records.get(root),x=positions[i*3],y=positions[i*3+1],z=positions[i*3+2];
    card.vertices.push(i);
    card.maxZ=Math.max(card.maxZ,z);card.minFrontAngle=Math.min(card.minFrontAngle,Math.abs(Math.atan2(x,z+2)));
    for(let axis=0;axis<3;axis++){card.centroid[axis]+=positions[i*3+axis];card.normal[axis]+=normals[i*3+axis];}
    if(Math.abs(x)<5.5&&y>3&&y<12&&z>2)card.centralFront=true;
  }
  for(let i=0;i<indices.length;i+=3)records.get(find(indices[i])).triangles++;
  let rejectedFrontSector=0,rejectedCentralFront=0;
  const eligible=[];
  for(const card of records.values()){
    card.centroid=card.centroid.map(value=>value/card.vertices.length);
    const length=Math.hypot(...card.normal);card.normal=card.normal.map(value=>length>1e-9?value/length:0);
    card.azimuth=Math.atan2(card.centroid[0],card.centroid[2]+2);card.frontAngle=Math.abs(card.azimuth);
    if(card.frontAngle<Math.PI/2||card.minFrontAngle<Math.PI/2)rejectedFrontSector++;
    if(card.centralFront)rejectedCentralFront++;
    if(card.triangles>0&&length>1e-9&&card.frontAngle>=Math.PI/2&&card.minFrontAngle>=Math.PI/2&&card.maxZ<=-2&&!card.centralFront&&card.normal[2]<=.35)eligible.push(card);
  }
  // Midpoints of azimuth strata within equal left/right quotas retain the back
  // without allowing an asymmetric eligible-card count to favour one side.
  eligible.sort((a,b)=>a.azimuth-b.azimuth||a.sourceId-b.sourceId);
  const limit=Math.min(maxCards,eligible.length),selected=[];
  const left=eligible.filter(card=>card.centroid[0]<0),right=eligible.filter(card=>card.centroid[0]>=0);
  let leftLimit=Math.min(left.length,Math.floor(limit/2)),rightLimit=Math.min(right.length,limit-leftLimit);
  leftLimit=Math.min(left.length,limit-rightLimit);
  for(const [pool,size] of [[left,leftLimit],[right,rightLimit]])for(let i=0;i<size;i++)selected.push(pool[Math.floor((i+.5)*pool.length/size)]);
  selected.sort((a,b)=>a.sourceId-b.sourceId);
  if(!selected.length)throw failure('hybrid_geometry_empty');
  const vertexCount=selected.reduce((sum,card)=>sum+card.vertices.length,0),triangleCount=selected.reduce((sum,card)=>sum+card.triangles,0);
  const output={positions:new Float32Array(vertexCount*3),normals:new Float32Array(vertexCount*3),uvs:new Float32Array(vertexCount*2),colors:new Float32Array(vertexCount*3),indices:new Uint32Array(triangleCount*3),sourceVertexIndices:new Uint32Array(vertexCount),cards:[]};
  const remap=new Int32Array(n);remap.fill(-1);let vertex=0,index=0;
  const selectedRoots=new Set(selected.map(card=>card.root)),bounds={min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]};
  for(const card of selected){
    const firstVertex=vertex;
    for(const old of card.vertices){
      remap[old]=vertex;output.sourceVertexIndices[vertex]=old;
      for(const [key,size] of [['positions',3],['normals',3],['uvs',2],['colors',3]])output[key].set(source[key].subarray(old*size,old*size+size),vertex*size);
      for(let axis=0;axis<3;axis++){bounds.min[axis]=Math.min(bounds.min[axis],positions[old*3+axis]);bounds.max[axis]=Math.max(bounds.max[axis],positions[old*3+axis]);}
      vertex++;
    }
    output.cards.push({sourceId:card.sourceId,firstVertex,vertices:card.vertices.length,triangles:card.triangles,centroid:[...card.centroid],normal:[...card.normal],frontAngle:card.frontAngle,azimuth:card.azimuth,maxZ:card.maxZ,minFrontAngle:card.minFrontAngle});
  }
  for(let i=0;i<indices.length;i+=3)if(selectedRoots.has(find(indices[i])))for(let k=0;k<3;k++)output.indices[index++]=remap[indices[i+k]];
  output.stats={styleId,version:2,representation:'original-procedural-back-volume',unseenBackReconstructed:false,frontReferencePixelsUsed:false,backPlaneZ:-2,minimumFrontAngle:Math.PI/2,maxSelectedZ:Math.max(...selected.map(card=>card.maxZ)),minSelectedFrontAngle:Math.min(...selected.map(card=>card.minFrontAngle)),sourceCards:records.size,eligibleCards:eligible.length,cards:selected.length,triangles:triangleCount,vertices:vertexCount,maxCards,rejectedFrontSector,rejectedCentralFront,leftCards:selected.filter(card=>card.centroid[0]<0).length,rightCards:selected.filter(card=>card.centroid[0]>=0).length,bounds};
  return output;
}

export function generateHybridSideBackGeometry(styleId,options={}){
  return selectHybridSideBackGeometry(generateHairGeometry(styleId),{...options,styleId});
}

async function defaultRuntime(){
  const [THREE,material]=await Promise.all([import('three'),import('./material.mjs')]);
  return {THREE,createHairMaterial:material.createHairMaterial,disposeHairMaterial:material.disposeHairMaterial};
}

/**
 * Owns only original procedural geometry/material/atlases. Keep each result as
 * a sibling of photographic hair: photo exposure/disposal must not traverse it.
 * loadRuntime is injectable for lifecycle tests; production uses existing imports.
 */
export async function createHybridHairLibrary({signal,maxCards=120,loadRuntime=defaultRuntime}={}){
  validateMaxCards(maxCards);
  if(signal?.aborted)throw failure('initialization_cancelled');
  if(typeof loadRuntime!=='function')throw failure('hybrid_runtime_unavailable');
  const {THREE,createHairMaterial,disposeHairMaterial}=await loadRuntime();
  if(signal?.aborted)throw failure('initialization_cancelled');
  if(!THREE?.Group||!THREE?.BufferGeometry||!THREE?.BufferAttribute||!THREE?.Mesh||typeof createHairMaterial!=='function'||typeof disposeHairMaterial!=='function')throw failure('hybrid_runtime_unavailable');
  let disposed=false;
  const owned=new Map(),cache=new Map();
  function disposeStyle(group){
    const entry=owned.get(group);if(!entry)return false;
    owned.delete(group);group.visible=false;entry.material.opacity=0;
    entry.geometry.dispose();disposeHairMaterial(entry.material);
    group.removeFromParent();group.clear();Object.assign(group.userData.hybrid,{disposed:true,visible:false,opacity:0});
    return true;
  }
  function dispose(){
    if(disposed)return;disposed=true;signal?.removeEventListener('abort',dispose);
    for(const group of [...owned.keys()])disposeStyle(group);cache.clear();
  }
  signal?.addEventListener('abort',dispose,{once:true});
  // Handle a signal-like implementation which became aborted while registering.
  if(signal?.aborted){dispose();throw failure('initialization_cancelled');}
  return Object.freeze({
    createStyle(styleId){
      if(disposed)return null;
      hairStyleProfile(styleId);
      let geometry=null,material=null;
      try{
        if(!cache.has(styleId))cache.set(styleId,generateHybridSideBackGeometry(styleId,{maxCards}));
        const data=cache.get(styleId);geometry=new THREE.BufferGeometry();
        for(const [name,size] of [['position',3],['normal',3],['uv',2],['color',3]]){
          const key={position:'positions',normal:'normals',uv:'uvs',color:'colors'}[name];geometry.setAttribute(name,new THREE.BufferAttribute(data[key],size));
        }
        geometry.setIndex(new THREE.BufferAttribute(data.indices,1));geometry.computeBoundingSphere();geometry.computeBoundingBox();
        material=createHairMaterial(styleId);
        const baseAlphaTest=material.alphaTest;
        material.roughness=Math.max(.85,Number.isFinite(material.roughness)?material.roughness:.85);
        material.specularIntensity=Math.min(.25,Math.max(0,Number.isFinite(material.specularIntensity)?material.specularIntensity:.15));
        material.clearcoat=0;material.metalness=0;
        material.transparent=true;material.depthWrite=false;material.depthTest=true;material.alphaToCoverage=false;
        material.opacity=0;material.alphaTest=1e-4;material.needsUpdate=true;
        const mesh=new THREE.Mesh(geometry,material);mesh.name='LOOKBOM_procedural_side_back_cards';mesh.frustumCulled=false;mesh.renderOrder=1;
        const group=new THREE.Group();group.name='LOOKBOM_original_side_back_'+styleId;group.visible=false;group.add(mesh);
        group.userData.hybrid={...data.stats,opacity:0,yawDegrees:0,visible:false,disposed:false};
        if(disposed||signal?.aborted)throw failure('initialization_cancelled');
        owned.set(group,{geometry,material,baseAlphaTest});return group;
      }catch(error){geometry?.dispose?.();if(material)disposeHairMaterial(material);throw error;}
    },
    updateStyle(group,yawRadians){
      const entry=owned.get(group);if(disposed||!entry)return false;
      // Fail closed on an invalid pose rather than retaining a stale side view.
      group.visible=false;entry.material.opacity=0;entry.material.alphaTest=1e-4;
      group.userData.hybrid.opacity=0;group.userData.hybrid.visible=false;group.userData.hybrid.yawDegrees=null;
      const opacity=hybridYawOpacity(yawRadians);
      entry.material.opacity=opacity;entry.material.alphaTest=Math.max(1e-4,entry.baseAlphaTest*opacity);
      group.visible=opacity>0;Object.assign(group.userData.hybrid,{opacity,yawDegrees:yawRadians*180/Math.PI,visible:group.visible});
      return true;
    },
    disposeStyle,
    dispose,
  });
}
