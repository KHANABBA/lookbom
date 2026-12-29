import { HAIR_STYLE_IDS, HAIR_STYLE_PROFILES } from './styles.mjs';
import { fitOrthographicAnchors, transformPoint4 } from './fit.mjs';
import { referenceHairTransform, referencePixelToCanonical, generateReferenceHairSurface } from './photo-depth.mjs';
import { prepareReferenceTextureRGBA } from './edge-rgb.mjs';
export { referenceHairTransform, referencePixelToCanonical } from './photo-depth.mjs';

const FACE_MODEL='https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const HAIR_MODEL='https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/1/selfie_multiclass_256x256.tflite';
const LABELS=['background','hair','body-skin','face-skin','clothes','others'];
const RGB_SEED=Object.freeze({hair:.90,background:.025,protected:.025,epsilon:1e-6});
// Google MediaPipe v0.10.32 canonical_face_model.obj subset (Apache-2.0),
// identical to the runtime engine's canonical centimeter anchors.
const ANCHORS=[
  [1,[0,-1.126865,7.475604]],[4,[0,-0.46317,7.586580]],[6,[0,2.473255,5.788627]],
  [10,[0,8.261778,4.481535]],[33,[-4.445859,2.663991,3.173422]],[61,[-2.456206,-4.342621,4.283884]],
  [152,[0,-9.403378,4.264492]],[168,[0,3.271027,5.236015]],[199,[0,-7.942194,5.181173]],
  [234,[-7.664182,0.673132,-2.435867]],[263,[4.445859,2.663991,3.173422]],
  [291,[2.456206,-4.342621,4.283884]],[454,[7.664182,0.673132,-2.435867]],
];
// MediaPipe face-oval order and inner-face identity guard. Hair-classified brows
// or dark makeup below the eyebrows are never transferred; highly certain
// forehead hair is allowed so the original curtain fringe is not erased.
export const PHOTO_FACE_OVAL=Object.freeze([10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109]);
export const PHOTO_INNER_FACE=Object.freeze([70,63,105,66,107,336,296,334,293,300,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234]);
const fail=code=>Object.assign(new Error(code),{code});
const smooth=(a,b,value)=>{const t=Math.max(0,Math.min(1,(value-a)/(b-a)));return t*t*(3-2*t);};

function insidePolygon(x,y,points){
  let inside=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const a=points[i],b=points[j];
    if(((a.y>y)!==(b.y>y))&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)inside=!inside;
  }
  return inside;
}

/**
 * Strict source hair extraction. Model classes are background/hair/body-skin/
 * face-skin/clothes/others. Inner-face identity is unconditionally excluded.
 * `maskWidth/Height` may differ from the original photograph dimensions.
 */
export function referenceHairAlpha({width,height,maskWidth,maskHeight,confidenceMasks,landmarks}){
  if(![width,height,maskWidth,maskHeight].every(n=>Number.isInteger(n)&&n>0&&n<=2048)||width*height>4194304||!Array.isArray(confidenceMasks)||confidenceMasks.length!==6||confidenceMasks.some(mask=>!(mask instanceof Float32Array)||mask.length!==maskWidth*maskHeight))throw fail('reference_mask_invalid');
  const asPoint=index=>{const p=landmarks?.[index];return p&&Number.isFinite(p.x)&&Number.isFinite(p.y)?{x:p.x*width,y:p.y*height}:null;};
  const points=PHOTO_FACE_OVAL.map(asPoint),innerPoints=PHOTO_INNER_FACE.map(asPoint);
  if([...points,...innerPoints].some(p=>!p))throw fail('reference_face_missing');
  const center=points.reduce((sum,p)=>({x:sum.x+p.x/points.length,y:sum.y+p.y/points.length}),{x:0,y:0});
  const protectedPolygon=innerPoints.map(p=>({x:center.x+(p.x-center.x)*1.035,y:center.y+(p.y-center.y)*1.035}));
  const alpha=new Uint8ClampedArray(width*height),foregroundSeeds=new Uint8Array(width*height),protectedMask=new Uint8Array(width*height);
  let hairPixels=0,protectedFacePixels=0,foregroundSeedPixels=0;
  function sample(mask,x,y){
    const px=Math.max(0,Math.min(maskWidth-1,(x+0.5)*maskWidth/width-0.5)),py=Math.max(0,Math.min(maskHeight-1,(y+0.5)*maskHeight/height-0.5));
    const x0=Math.floor(px),y0=Math.floor(py),x1=Math.min(maskWidth-1,x0+1),y1=Math.min(maskHeight-1,y0+1),fx=px-x0,fy=py-y0;
    return (mask[y0*maskWidth+x0]*(1-fx)+mask[y0*maskWidth+x1]*fx)*(1-fy)+(mask[y1*maskWidth+x0]*(1-fx)+mask[y1*maskWidth+x1]*fx)*fy;
  }
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const pixel=y*width+x;
    if(insidePolygon(x+0.5,y+0.5,protectedPolygon)){protectedFacePixels++;protectedMask[pixel]=1;continue;}
    const values=confidenceMasks.map(mask=>sample(mask,x,y));
    if(values.some(v=>!Number.isFinite(v)||v<0||v>1)){protectedMask[pixel]=1;continue;}
    const hair=values[1],protectedProbability=Math.max(values[2],values[3],values[4],values[5]);
    // Separate RGB-only filtering guard. This does not change the established
    // identity-safe alpha; it prevents donors/padding from crossing skin/clothes.
    if(protectedProbability>RGB_SEED.protected+RGB_SEED.epsilon)protectedMask[pixel]=1;
    const forehead=insidePolygon(x+0.5,y+0.5,points);
    // Forehead pixels lie near source skin: retain only extremely certain hair,
    // independently of the more forgiving external contour threshold.
    if(forehead&&(hair<0.975||protectedProbability>=0.025)){protectedMask[pixel]=1;continue;}
    // Conservative thresholds deliberately sacrifice a few wisps rather than copy
    // another model's face, ears, skin or clothing into the user's camera image.
    if(hair<0.70||protectedProbability>=0.12||hair<values[0]+0.18)continue;
    const value=Math.round(255*smooth(0.70,0.95,hair)*(1-smooth(0.035,0.12,protectedProbability)));
    alpha[pixel]=value;if(value>0)hairPixels++;
    // Model confidence is not a coverage matte. Only these strict foreground
    // samples can lend their original RGB to a nearby soft edge.
    if(value>0&&!protectedMask[pixel]&&hair>=RGB_SEED.hair-RGB_SEED.epsilon&&values[0]<=RGB_SEED.background+RGB_SEED.epsilon&&protectedProbability<=RGB_SEED.protected+RGB_SEED.epsilon){foregroundSeeds[pixel]=1;foregroundSeedPixels++;}
  }
  return {alpha,hairPixels,protectedFacePixels,foregroundSeeds,protectedMask,foregroundSeedPixels};
}

export function maskReferenceRGBA(rgba,alpha){
  if(!(rgba instanceof Uint8ClampedArray)||!(alpha instanceof Uint8ClampedArray)||rgba.length!==alpha.length*4)throw fail('reference_pixels_invalid');
  const result=new Uint8ClampedArray(rgba.length);
  for(let pixel=0;pixel<alpha.length;pixel++)if(alpha[pixel]){
    const offset=pixel*4;result[offset]=rgba[offset];result[offset+1]=rgba[offset+1];result[offset+2]=rgba[offset+2];result[offset+3]=Math.min(alpha[pixel],rgba[offset+3]);
  }
  return result;
}

/**
 * Owned catalogue photographs -> on-device segmented 2.5D reference hair.
 * It uses separate IMAGE tasks, closes them after precomputation, and never
 * sends the reference pixels or camera frames to a remote inference service.
 * This improves frontal appearance; it is not a reconstructed 3D hairstyle.
 */
export async function createPhotoHairLibrary({FaceLandmarker,ImageSegmenter,fileset,signal,onLoad=()=>{},depthMode='curved',edgeMode='foreground-only'}={}){
  if(!FaceLandmarker?.createFromOptions||!ImageSegmenter?.createFromOptions||!fileset)throw fail('photo_hair_sdk_unavailable');
  if(!['curved','flat'].includes(depthMode))throw fail('reference_surface_invalid');
  if(!['foreground-only','none'].includes(edgeMode))throw fail('reference_edge_mode_invalid');
  let disposed=false,faceTask=null,hairTask=null;
  const entries=new Map(),THREE=await import('three');
  function assertActive(){if(disposed||signal?.aborted)throw fail('initialization_cancelled');}
  function dispose(){
    if(disposed)return;disposed=true;signal?.removeEventListener('abort',dispose);
    faceTask?.close?.();hairTask?.close?.();faceTask=hairTask=null;
    for(const entry of entries.values())entry.texture.dispose();entries.clear();
  }
  signal?.addEventListener('abort',dispose,{once:true});
  async function task(Task,options){
    let created;
    try{created=await Task.createFromOptions(fileset,options);}
    catch{assertActive();created=await Task.createFromOptions(fileset,{...options,baseOptions:{...options.baseOptions,delegate:'CPU'}});}
    if(disposed||signal?.aborted){created.close?.();throw fail('initialization_cancelled');}return created;
  }
  try{
    assertActive();onLoad('photo_hair_face_model');
    faceTask=await task(FaceLandmarker,{baseOptions:{modelAssetPath:FACE_MODEL,delegate:'GPU'},runningMode:'IMAGE',numFaces:1,outputFacialTransformationMatrixes:true,outputFaceBlendshapes:false});
    onLoad('photo_hair_segmentation');
    hairTask=await task(ImageSegmenter,{baseOptions:{modelAssetPath:HAIR_MODEL,delegate:'GPU'},runningMode:'IMAGE',outputCategoryMask:false,outputConfidenceMasks:true});
    const labels=hairTask.getLabels?.().map(label=>String(label).trim().toLowerCase().replaceAll('_','-'));
    if(!labels||labels.length!==LABELS.length||labels.some((label,index)=>label!==LABELS[index]))throw fail('photo_hair_labels_invalid');
    for(let index=0;index<HAIR_STYLE_IDS.length;index++){
      const styleId=HAIR_STYLE_IDS[index];let bitmap=null,canvas=null;
      try{
        assertActive();onLoad('photo_hair_'+styleId);
        // Only these six exact same-origin existing assets are accepted.
        const origin=globalThis.location?.origin;
        if(!origin||origin==='null')throw fail('reference_origin_invalid');
        const url=new URL('/assets/style-'+styleId+'.webp',origin);
        if(url.origin!==origin||!HAIR_STYLE_IDS.includes(styleId))throw fail('reference_origin_invalid');
        const response=await fetch(url,{credentials:'same-origin',redirect:'error',signal});
        if(!response.ok)throw fail('reference_unavailable');
        const blob=await response.blob();assertActive();
        if(!blob.size||blob.size>3*1024*1024)throw fail('reference_unavailable');
        bitmap=await createImageBitmap(blob);assertActive();
        if(bitmap.width!==512||bitmap.height!==512)throw fail('reference_dimensions_invalid');
        canvas=document.createElement('canvas');canvas.width=canvas.height=512;
        const context=canvas.getContext('2d',{willReadFrequently:true});if(!context)throw fail('reference_canvas_unavailable');
        context.drawImage(bitmap,0,0);const pixels=context.getImageData(0,0,512,512);
        const result=faceTask.detect(canvas),landmarks=result?.faceLandmarks?.[0],matrix=result?.facialTransformationMatrixes?.[0];
        if(!landmarks||matrix?.rows!==4||matrix?.columns!==4||matrix.data?.length!==16)throw fail('reference_face_missing');
        const from=ANCHORS.map(([,point])=>transformPoint4(matrix.data,point)),to=ANCHORS.map(([i])=>({x:landmarks[i].x*512,y:landmarks[i].y*512}));
        const fit=fitOrthographicAnchors(from,to,{trimFraction:0.15,maxRmse:25});
        const transform=referenceHairTransform(matrix.data,fit,5.0);
        let masks=null,maskWidth=0,maskHeight=0;
        hairTask.segment(canvas,segmentation=>{
          const returned=segmentation.confidenceMasks;
          if(!returned||returned.length!==6||returned.some(mask=>mask.width!==returned[0].width||mask.height!==returned[0].height))throw fail('reference_mask_invalid');
          maskWidth=returned[0].width;maskHeight=returned[0].height;
          // Callback-owned MPMask lifetime: copy the floats before it returns.
          masks=returned.map(mask=>new Float32Array(mask.getAsFloat32Array()));
        });
        if(!masks)throw fail('reference_mask_invalid');
        const extracted=referenceHairAlpha({width:512,height:512,maskWidth,maskHeight,confidenceMasks:masks,landmarks});masks=null;
        if(extracted.hairPixels<600)throw fail('reference_hair_missing');
        const prepared=edgeMode==='foreground-only'?prepareReferenceTextureRGBA({rgba:pixels.data,alpha:extracted.alpha,foregroundSeeds:extracted.foregroundSeeds,protectedMask:extracted.protectedMask,width:512,height:512}):null;
        const rgba=prepared?.rgba||maskReferenceRGBA(pixels.data,extracted.alpha);
        const edgeRGB=prepared?{enabled:true,...prepared.stats,foregroundSeedThresholds:{...RGB_SEED}}:{enabled:false,method:'none',physicalUnmix:false,alphaUnchanged:true,foregroundSeedPixels:extracted.foregroundSeedPixels,foregroundSeedThresholds:{...RGB_SEED},correctedEdgePixels:0,paddedTransparentPixels:0,noDonorEdgePixels:0,seedFallback:false};
        const texture=new THREE.DataTexture(rgba,512,512,THREE.RGBAFormat);
        texture.colorSpace=THREE.SRGBColorSpace;texture.flipY=true;texture.generateMipmaps=true;
        texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;
        texture.wrapS=texture.wrapT=THREE.ClampToEdgeWrapping;texture.needsUpdate=true;
        const corners=[[0,0],[512,0],[512,512],[0,512]].map(([x,y])=>referencePixelToCanonical(transform,x,y));
        let surface=null,surfaceFallback=false;
        try{surface=generateReferenceHairSurface({matrix:matrix.data,fit,styleId,curved:depthMode==='curved'});}
        catch{surfaceFallback=true;}
        assertActive();entries.set(styleId,{texture,corners,surface,surfaceFallback,edgeRGB,hairPixels:extracted.hairPixels,protectedFacePixels:extracted.protectedFacePixels,fitRmse:Number(fit.rmse.toFixed(2))});
      }catch(error){
        if(disposed||signal?.aborted||error?.code==='initialization_cancelled')throw error;
        // A failed reference is unavailable, never relabelled as another style.
        onLoad('photo_hair_'+styleId+'_unavailable');
      }finally{bitmap?.close?.();if(canvas)canvas.width=canvas.height=0;}
    }
    assertActive();onLoad('photo_hair_ready');
  }catch(error){dispose();throw error;}
  finally{faceTask?.close?.();hairTask?.close?.();faceTask=hairTask=null;}
  return Object.freeze({
    createStyle(styleId){
      if(disposed)return null;
      if(!HAIR_STYLE_IDS.includes(styleId))throw fail('style_unavailable');
      const entry=entries.get(styleId);if(!entry)return null;
      const geometry=new THREE.BufferGeometry();
      if(entry.surface){
        geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(entry.surface.positions),3));
        geometry.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(entry.surface.uvs),2));
        geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(entry.surface.indices),1));
      }else{
        // Explicit reference-plane fallback if a curved mesh could not be made.
        geometry.setAttribute('position',new THREE.Float32BufferAttribute(entry.corners.flatMap(p=>[p.x,p.y,p.z]),3));
        geometry.setAttribute('uv',new THREE.Float32BufferAttribute([0,1,1,1,1,0,0,0],2));
        geometry.setIndex([0,3,1,1,3,2]);
      }
      geometry.computeVertexNormals();geometry.computeBoundingSphere();
      const material=new THREE.MeshBasicMaterial({name:'LOOKBOM_reference_hair_'+styleId,map:entry.texture,transparent:true,opacity:1,alphaTest:0.01,depthTest:true,depthWrite:false,side:THREE.DoubleSide,toneMapped:false});
      const mesh=new THREE.Mesh(geometry,material);mesh.name='LOOKBOM_reference_front_hair';mesh.frustumCulled=false;mesh.renderOrder=2;
      const group=new THREE.Group();group.name='LOOKBOM_photo_hair_'+styleId;group.add(mesh);
      group.userData.photoTexture=true;
      group.userData.photoExposure=1;
      group.userData.hair={styleId,version:6,profileLabel:HAIR_STYLE_PROFILES[styleId].label,triangles:entry.surface?.stats.triangles||2,cards:0,photoTexture:true,projection:entry.surface?.stats.projection||'reference-front-plane',depthSurfaceFallback:entry.surfaceFallback,depthRange:entry.surface?[entry.surface.stats.minDepth,entry.surface.stats.maxDepth]:[5,5],referenceProjectionError:entry.surface?.stats.maxReferenceProjectionError??null,unseenHairReconstructed:false,refHairPixelCount:entry.hairPixels,sourceFacePixelsExcluded:true,sourceFaceProtectedPixels:entry.protectedFacePixels,referenceFitRmse:entry.fitRmse,edgeRGB:{...entry.edgeRGB}};
      return group;
    },
    availableStyles(){return [...entries.keys()];},
    dispose,
  });
}

/** Uniform, bounded exposure change only; not a relighting or recoloring model. */
export function setPhotoHairExposure(group,gain=1){
  if(!group?.userData?.photoTexture)return false;
  if(!Number.isFinite(gain))throw fail('reference_exposure_invalid');
  const bounded=Math.max(.72,Math.min(1.22,gain));
  group.traverse(object=>{for(const material of object.material?(Array.isArray(object.material)?object.material:[object.material]):[])material.color?.setRGB?.(bounded,bounded,bounded);});
  group.userData.photoExposure=bounded;
  return true;
}

/** Geometry/material belong to this instance; the library owns cached textures. */
export function disposePhotoHairStyle(group){
  if(!group||group.userData?.photoHairDisposed)return;
  group.userData.photoHairDisposed=true;
  group.traverse(object=>{object.geometry?.dispose();if(object.material)for(const material of Array.isArray(object.material)?object.material:[object.material])material.dispose();});
  group.removeFromParent();group.clear();
}
