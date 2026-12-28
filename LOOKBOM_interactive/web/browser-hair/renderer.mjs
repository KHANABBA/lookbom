import * as THREE from 'three';
import { hairStyleProfile } from './styles.mjs';
import { generateHairGeometry } from './geometry.mjs';
import { createHairMaterial,disposeHairMaterial } from './material.mjs';

/** Synchronous original hairstyle, rooted in MediaPipe canonical face centimeters. */
export function createHairStyle(styleId){
  const profile=hairStyleProfile(styleId),data=generateHairGeometry(styleId);
  const group=new THREE.Group();group.name='LOOKBOM_original_'+styleId;
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(data.positions,3));
  geometry.setAttribute('normal',new THREE.BufferAttribute(data.normals,3));
  geometry.setAttribute('uv',new THREE.BufferAttribute(data.uvs,2));
  geometry.setAttribute('color',new THREE.BufferAttribute(data.colors,3));
  geometry.setIndex(new THREE.BufferAttribute(data.indices,1));
  geometry.computeBoundingSphere();geometry.computeBoundingBox();
  const material=createHairMaterial(styleId);
  const mesh=new THREE.Mesh(geometry,material);mesh.name='LOOKBOM_layered_hair_cards';mesh.frustumCulled=false;
  group.add(mesh);group.userData.hair={...data.stats,profileLabel:profile.label,proceduralTextures:true};
  return group;
}

export function disposeHairStyle(group){
  if(!group||group.userData.lookbomDisposed)return;
  group.userData.lookbomDisposed=true;
  group.traverse(object=>{object.geometry?.dispose();if(object.material)for(const m of Array.isArray(object.material)?object.material:[object.material])disposeHairMaterial(m);});
  group.removeFromParent();group.clear();
}
