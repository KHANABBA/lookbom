const fail=()=>Object.assign(new Error('reference_edge_rgb_invalid'),{code:'reference_edge_rgb_invalid'});

/**
 * Conservative RGB preparation for an already identity-safe hair alpha mask.
 * Segmentation confidence is not coverage, so this never attempts physical
 * foreground/background unmixing. Only original, caller-verified foreground
 * seeds supply colours. Alpha and opaque/interior/seed RGB stay unchanged.
 *
 * protectedMask does not create or repair alpha: the caller must first exclude
 * source face/skin in its alpha mask. It blocks donors, propagation and RGB-only
 * transparent padding, so filtering cannot borrow colours through those cells.
 */
export function prepareReferenceTextureRGBA({rgba,alpha,foregroundSeeds,protectedMask,width,height,donorRadius=6,paddingRadius=2}={}){
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>2048||height>2048||!(rgba instanceof Uint8ClampedArray)||!(alpha instanceof Uint8ClampedArray)||!(foregroundSeeds instanceof Uint8Array)||!(protectedMask instanceof Uint8Array)||rgba.length!==width*height*4||alpha.length!==width*height||foregroundSeeds.length!==alpha.length||protectedMask.length!==alpha.length||!Number.isInteger(donorRadius)||donorRadius<1||donorRadius>12||!Number.isInteger(paddingRadius)||paddingRadius<0||paddingRadius>4)throw fail();
  const count=alpha.length,result=new Uint8ClampedArray(rgba.length),effectiveAlpha=new Uint8ClampedArray(count);
  const owner=new Int32Array(count),distance=new Uint8Array(count),queue=new Int32Array(count);
  owner.fill(-1);distance.fill(255);
  const stats={method:'foreground-only-edge-rgb',physicalUnmix:false,alphaUnchanged:true,foregroundSeedPixels:0,eligibleEdgePixels:0,correctedEdgePixels:0,noDonorEdgePixels:0,paddedTransparentPixels:0,protectedTransparentPixels:0,donorRadius,paddingRadius,seedFallback:false};
  let start=0,end=0;
  for(let i=0;i<count;i++){
    const offset=i*4,a=Math.min(alpha[i],rgba[offset+3]);effectiveAlpha[i]=a;
    if(alpha[i]&&(a||!protectedMask[i])){result[offset]=rgba[offset];result[offset+1]=rgba[offset+1];result[offset+2]=rgba[offset+2];result[offset+3]=a;}
    if(!a&&protectedMask[i])stats.protectedTransparentPixels++;
    if(a&&!protectedMask[i]&&foregroundSeeds[i]){owner[i]=i;distance[i]=0;queue[end++]=i;stats.foregroundSeedPixels++;}
  }
  stats.seedFallback=stats.foregroundSeedPixels===0;
  // A seed can reach a soft edge only through connected, visible hair cells.
  // It cannot jump a transparent gap into a differently coloured component.
  while(start<end){
    const i=queue[start++];if(distance[i]>=donorRadius)continue;
    const x=i%width;
    for(const next of [x>0?i-1:-1,x+1<width?i+1:-1,i>=width?i-width:-1,i+width<count?i+width:-1]){
      if(next<0||owner[next]!==-1||!effectiveAlpha[next]||protectedMask[next])continue;
      owner[next]=owner[i];distance[next]=distance[i]+1;queue[end++]=next;
    }
  }
  for(let i=0;i<count;i++){
    const a=effectiveAlpha[i];
    if(!a||a>=230||foregroundSeeds[i]||protectedMask[i])continue;
    stats.eligibleEdgePixels++;
    if(owner[i]<0){stats.noDonorEdgePixels++;continue;}
    const offset=i*4,donor=owner[i]*4,weight=.5*(1-a/255);
    let changed=false;
    for(let channel=0;channel<3;channel++){
      const value=Math.round(rgba[offset+channel]*(1-weight)+rgba[donor+channel]*weight);
      changed ||= value!==result[offset+channel];result[offset+channel]=value;
    }
    if(changed)stats.correctedEdgePixels++;
  }
  // Straight-alpha texture filtering samples RGB in transparent texels too.
  // Pad only a bounded band from hair cells with a verified seed owner. The
  // original alpha remains exactly zero and protected cells remain zero RGBA.
  if(paddingRadius&&stats.foregroundSeedPixels){
    distance.fill(255);start=end=0;
    for(let i=0;i<count;i++)if(effectiveAlpha[i]&&owner[i]>=0){distance[i]=0;queue[end++]=i;}
    while(start<end){
      const i=queue[start++];if(distance[i]>=paddingRadius)continue;
      const x=i%width;
      for(const next of [x>0?i-1:-1,x+1<width?i+1:-1,i>=width?i-width:-1,i+width<count?i+width:-1]){
        if(next<0||effectiveAlpha[next]||protectedMask[next]||distance[next]!==255)continue;
        owner[next]=owner[i];distance[next]=distance[i]+1;queue[end++]=next;
        const offset=next*4,donor=owner[next]*4;
        result[offset]=rgba[donor];result[offset+1]=rgba[donor+1];result[offset+2]=rgba[donor+2];
        stats.paddedTransparentPixels++;
      }
    }
  }
  return {rgba:result,stats};
}
