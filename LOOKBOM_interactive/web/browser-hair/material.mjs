import * as THREE from 'three';
import { hairStyleProfile } from './styles.mjs';

const smooth=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
/** Original deterministic atlas. No external photographs, textures or face pixels. */
export function createHairMaterial(styleId){
  const p=hairStyleProfile(styleId),width=256,height=512;
  const diffuse=new Uint8Array(width*height*4),normal=new Uint8Array(width*height*4),roughness=new Uint8Array(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const u=(x+0.5)/width,v=(y+0.5)/height,index=(y*width+x)*4;
    const flow=u+0.005*Math.sin(v*5.3+u*19)+0.002*Math.sin(v*14.5+u*8);
    const fiber=0.57*Math.sin(flow*2*Math.PI*31)+0.28*Math.sin(flow*2*Math.PI*73+0.8)+0.15*Math.sin(flow*2*Math.PI*113+2.1);
    const lock=0.5+0.5*Math.cos(flow*Math.PI*2*5+0.4);
    const tint=0.66+0.20*fiber+0.13*lock+0.04*Math.sin(v*6.2+u*7);
    const rgb=Math.max(0,Math.min(255,Math.round(255*tint)));
    const edge=smooth(0,0.045,u)*(1-smooth(0.955,1,u));
    const variableTip=0.012+0.075*(0.5+0.5*Math.sin(flow*85+Math.sin(flow*35)));
    const tip=smooth(variableTip,variableTip+0.065,v);
    const sparseFiber=0.80+0.20*smooth(-0.82,-0.1,fiber);
    const alpha=Math.round(255*edge*tip*sparseFiber);
    diffuse.set([rgb,rgb,rgb,alpha],index);
    // Tangent-space strand ridges; small amplitude avoids metallic plastic channels.
    const nx=0.13*Math.cos(flow*2*Math.PI*31)+0.055*Math.cos(flow*2*Math.PI*73+0.8);
    normal.set([Math.round(127.5+nx*127.5),128,Math.round(Math.sqrt(Math.max(0,1-nx*nx))*255),255],index);
    const rough=Math.round(255*(0.76+0.17*(0.5+fiber*0.5)));roughness.set([rough,rough,rough,255],index);
  }
  function texture(data,color=false){
    const t=new THREE.DataTexture(data,width,height,THREE.RGBAFormat);
    t.colorSpace=color?THREE.SRGBColorSpace:THREE.NoColorSpace;
    t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;
    t.generateMipmaps=true;t.wrapS=THREE.ClampToEdgeWrapping;t.wrapT=THREE.ClampToEdgeWrapping;
    t.needsUpdate=true;return t;
  }
  const maps=[texture(diffuse,true),texture(normal),texture(roughness)];
  const material=new THREE.MeshPhysicalMaterial({
    name:'LOOKBOM_original_strand_'+styleId,color:p.color,map:maps[0],normalMap:maps[1],normalScale:new THREE.Vector2(0.30,0.18),
    roughness:Math.max(0.64,p.roughness),roughnessMap:maps[2],metalness:0,
    anisotropy:p.anisotropy*0.62,anisotropyRotation:Math.PI*0.5,
    specularIntensity:0.15,ior:1.45,sheen:0.045,sheenColor:new THREE.Color(p.color),sheenRoughness:0.86,
    vertexColors:true,side:THREE.DoubleSide,alphaTest:0.28,alphaToCoverage:true,transparent:false,depthWrite:true,
  });
  material.userData.lookbomTextures=maps;
  return material;
}

export function disposeHairMaterial(material){
  if(!material||material.userData?.lookbomDisposed)return;
  material.userData.lookbomDisposed=true;
  for(const texture of material.userData.lookbomTextures||[])texture.dispose();
  material.dispose();
}
