import { hairStyleProfile } from './styles.mjs';

const fail=code=>Object.assign(new Error(code),{code});
const clamp=(value,a,b)=>Math.max(a,Math.min(b,value));
const smooth=(a,b,value)=>{const t=clamp((value-a)/(b-a),0,1);return t*t*(3-2*t);};

/** Weak-perspective reference projection at a fixed canonical z, plus inverse. */
export function referenceHairTransform(matrix,fit,z=5.0){
  if((!Array.isArray(matrix)&&!ArrayBuffer.isView(matrix))||matrix.length!==16||!Array.from(matrix).every(Number.isFinite)||!fit?.valid||![fit.scale,fit.tx,fit.ty,z].every(Number.isFinite)||fit.scale<=0)throw fail('reference_alignment_invalid');
  if(Math.abs(matrix[3])+Math.abs(matrix[7])+Math.abs(matrix[11])>1e-6||Math.abs(matrix[15]-1)>1e-6)throw fail('reference_alignment_invalid');
  const a=fit.scale*matrix[0],b=fit.scale*matrix[4],c=-fit.scale*matrix[1],d=-fit.scale*matrix[5];
  const tx=fit.tx+fit.scale*(matrix[8]*z+matrix[12]),ty=fit.ty-fit.scale*(matrix[9]*z+matrix[13]);
  const determinant=a*d-b*c;
  if(!Number.isFinite(determinant)||Math.abs(determinant)<fit.scale*fit.scale*0.18)throw fail('reference_pose_unsupported');
  return Object.freeze({a,b,c,d,tx,ty,determinant,z});
}

export function referencePixelToCanonical(transform,x,y){
  if(!transform||![transform.a,transform.b,transform.c,transform.d,transform.tx,transform.ty,transform.determinant,transform.z,x,y].every(Number.isFinite)||Math.abs(transform.determinant)<1e-10)throw fail('reference_alignment_invalid');
  const dx=x-transform.tx,dy=y-transform.ty;
  const px=(transform.d*dx-transform.b*dy)/transform.determinant,py=(-transform.c*dx+transform.a*dy)/transform.determinant;
  if(![px,py].every(Number.isFinite))throw fail('reference_alignment_invalid');
  return {x:px||0,y:py||0,z:transform.z};
}

/**
 * Conservative head-space depth prior, not a recovered hairstyle or scalp.
 * Forehead/fringe remains in front. The temples and outer locks wrap backwards.
 * Lower long locks keep a shallow arc instead of pretending to know the back.
 */
export function referenceDepthPrior(x,y,styleId){
  if(![x,y].every(Number.isFinite))throw fail('reference_alignment_invalid');
  const profile=hairStyleProfile(styleId),radius=profile.width*profile.volume;
  const lateral=smooth(radius*.42,radius*1.1,Math.abs(x));
  const crown=smooth(7.0,13.7,y);
  const lower=1-smooth(-12,-4,y);
  const front=6.05+0.45*smooth(2,8,y)*(1-lateral);
  const depth=front-5.9*lateral-1.55*crown+0.65*lower*lateral;
  return clamp(depth,-1.3,6.5);
}

/**
 * Photo-preserving curved 2.5D grid. Every vertex is back-projected at its own z.
 * Therefore its UV pixel projects to exactly the original reference pixel even
 * when that reference was yawed/rolled. It does not create unseen side/back hair.
 */
export function generateReferenceHairSurface({matrix,fit,styleId,width=512,height=512,columns=24,rows=32,curved=true}={}){
  if(![width,height,columns,rows].every(Number.isInteger)||width<1||height<1||width>2048||height>2048||columns<1||rows<1||columns>64||rows>64||typeof curved!=='boolean')throw fail('reference_surface_invalid');
  hairStyleProfile(styleId);
  const flat=referenceHairTransform(matrix,fit,5);
  const positions=[],uvs=[],indices=[];
  let minDepth=Infinity,maxDepth=-Infinity,maxProjectionError=0;
  for(let row=0;row<=rows;row++)for(let column=0;column<=columns;column++){
    const pixelX=width*column/columns,pixelY=height*row/rows;
    const anchor=referencePixelToCanonical(flat,pixelX,pixelY);
    const depth=curved?referenceDepthPrior(anchor.x,anchor.y,styleId):5;
    const point=referencePixelToCanonical(referenceHairTransform(matrix,fit,depth),pixelX,pixelY);
    positions.push(point.x,point.y,point.z);uvs.push(column/columns,1-row/rows);
    minDepth=Math.min(minDepth,depth);maxDepth=Math.max(maxDepth,depth);
    const projectedX=fit.scale*(matrix[0]*point.x+matrix[4]*point.y+matrix[8]*point.z+matrix[12])+fit.tx;
    const projectedY=-fit.scale*(matrix[1]*point.x+matrix[5]*point.y+matrix[9]*point.z+matrix[13])+fit.ty;
    maxProjectionError=Math.max(maxProjectionError,Math.hypot(projectedX-pixelX,projectedY-pixelY));
    if(row&&column){
      const a=(row-1)*(columns+1)+column-1,b=row*(columns+1)+column-1;
      indices.push(a,b,a+1,a+1,b,b+1);
    }
  }
  return {positions:new Float32Array(positions),uvs:new Float32Array(uvs),indices:new Uint32Array(indices),stats:{projection:curved?'reference-curved-surface':'reference-front-plane',curved,columns,rows,vertices:positions.length/3,triangles:indices.length/3,minDepth,maxDepth,maxReferenceProjectionError:maxProjectionError,unseenHairReconstructed:false}};
}

/**
 * Exposure change relative to the same user's own neutral frame. A skin tone
 * must never be compared with the catalogue person's skin. This is bounded
 * uniform exposure compensation; baked highlights cannot be re-lit this way.
 */
export function photoExposureGain(referenceLuminance,currentLuminance){
  if(![referenceLuminance,currentLuminance].every(Number.isFinite)||referenceLuminance<.025||referenceLuminance>.95||currentLuminance<.025||currentLuminance>.95)return 1;
  const ratio=currentLuminance/referenceLuminance;
  if(Math.abs(ratio-1)<.035)return 1;
  return clamp(Math.sqrt(ratio),.72,1.22);
}
