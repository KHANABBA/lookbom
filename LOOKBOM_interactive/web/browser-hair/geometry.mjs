import { hairStyleProfile } from './styles.mjs';

const clamp=(value,a=0,b=1)=>Math.max(a,Math.min(b,value));
const lerp=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,value)=>{const t=clamp((value-a)/(b-a));return t*t*(3-2*t);};
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const mul=(a,n)=>a.map(v=>v*n);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const normalized=a=>{const n=Math.hypot(...a);return n>1e-9?mul(a,1/n):[1,0,0];};
function random(seed){let n=seed>>>0;return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
function catmull(points,t){
  const u=clamp(t)*(points.length-1),i=Math.min(points.length-2,Math.floor(u)),f=u-i;
  const a=points[Math.max(0,i-1)],b=points[i],c=points[i+1],d=points[Math.min(points.length-1,i+2)];
  return [0,1,2].map(axis=>0.5*((2*b[axis])+(-a[axis]+c[axis])*f+(2*a[axis]-5*b[axis]+4*c[axis]-d[axis])*f*f+(-a[axis]+3*b[axis]-3*c[axis]+d[axis])*f*f*f));
}

/** Pure deterministic hair-card generation; no face/image/THREE dependency. */
export function generateHairGeometry(styleId) {
  const p=hairStyleProfile(styleId),rnd=random(p.seed);
  const positions=[],uvs=[],colors=[],indices=[];
  let cardCount=0;
  function ribbon(point,{width,segments=p.segments,shade=1,front=false,phase=0,thin=false}={}){
    const start=positions.length/3;
    for(let row=0;row<=segments;row++){
      const t=row/segments,center=point(t);
      const tangent=normalized(sub(point(Math.min(1,t+0.002)),point(Math.max(0,t-0.002))));
      const radial=front?normalized([center[0]*0.018,0.06,1]):normalized([center[0]/(p.width*p.width),Math.max(0,center[1]-1.1)*0.0038,(center[2]+2.0)/(p.depth*p.depth)]);
      const side=normalized(cross(tangent,radial));
      // Convex ribbon avoids a single flat strip reflection; ends taper at different lengths.
      const taper=(0.44+0.56*Math.sin((t*0.83+0.13)*Math.PI))*(1-0.94*smooth(0.84,1,t));
      const halfWidth=width*taper*0.5;
      for(let column=0;column<3;column++){
        const across=column-1;
        const bulge=(1-across*across)*halfWidth*(thin?0.12:0.23);
        const xyz=add(add(center,mul(side,across*halfWidth)),mul(radial,bulge));
        positions.push(...xyz);uvs.push(column/2,1-t);
        const tone=shade*(0.98+0.025*Math.sin(t*4.1+phase));colors.push(tone,tone,tone);
      }
      if(row){
        const a=start+(row-1)*3,b=start+row*3;
        for(let column=0;column<2;column++)indices.push(a+column,a+column+1,b+column,a+column+1,b+column+1,b+column);
      }
    }
    cardCount++;
  }

  // Independent crown-to-tip curves make the silhouette. No reused bob shell.
  for(let layer=0;layer<p.layers;layer++)for(let column=0;column<p.cards;column++){
    const theta=p.opening+(Math.PI*2-p.opening*2)*(column+(rnd()-0.5)*0.42)/p.cards;
    const signed=theta>Math.PI?theta-Math.PI*2:theta;
    const sideSign=Math.sign(signed)||1,frontness=1-smooth(0.58,1.66,Math.abs(signed));
    const rootBeta=0.10+layer*0.10+rnd()*0.16;
    const layerOffset=(layer-1)*0.19+(rnd()-0.5)*0.12;
    const thetaEnd=signed+sideSign*frontness*0.53;
    const lengthNoise=(rnd()-0.5)*p.layering;
    const end=p.endY+layer*0.52+lengthNoise+(styleId==='parting'?frontness*4.2:frontness*p.layering*0.4);
    const phase=column*0.68+layer*0.41;
    const outward=rnd()*0.16;
    const point=t=>{
      const crown=smooth(0,0.57,t),drop=smooth(0.43,1,t);
      const beta=lerp(rootBeta,Math.PI*0.505,crown);
      const turn=smooth(0.22,0.58,t),angle=lerp(signed,thetaEnd,turn);
      const sideFlow=Math.sin(angle),depthFlow=Math.cos(angle);
      let radius=(p.width*p.volume+layerOffset+outward)*Math.sin(beta);
      const topY=1.05+11.05*Math.cos(beta);
      let y=lerp(topY,end,drop);
      const lower=smooth(0.45,1,t),waveEnvelope=smooth(0.43,0.65,t);
      const wave=p.wave*Math.sin(lower*Math.PI*2*p.waveFrequency+phase*0.20)*waveEnvelope;
      const inward=p.curl*smooth(0.82,1,t);
      // Straighter bob vs rounded C-curled short bob vs loose long S waves.
      radius+=wave-inward;
      let x=sideFlow*radius+p.part*(1-smooth(0,0.6,t));
      let z=-2.0+depthFlow*(p.depth+layerOffset)*Math.sin(beta);
      z+=wave*0.33*depthFlow-inward*0.42*depthFlow;
      // Soft asymmetry in a coherent lock, not frame-to-frame random motion.
      x+=Math.sin(t*Math.PI)*0.10*Math.sin(phase);
      if(styleId==='parting'){
        const trim=smooth(0.56,1,t);x*=1-0.075*trim;z+=trim*0.20;
      }
      return [x,y,z];
    };
    ribbon(point,{width:(Math.PI*2-p.opening*2)/p.cards*p.width*(1.31+rnd()*0.26),shade:0.82+rnd()*0.20,phase});
  }

  // Parted frontal locks leave the center face open while adding the reference's sweep.
  for(const sign of [-1,1]){
    const frontalCount=p.fringe==='mens'?28:p.fringe==='curtain'?24:18;
    for(let i=0;i<frontalCount;i++){
      const q=clamp((i+(rnd()-0.5)*0.38)/(frontalCount-1)),jitter=(rnd()-0.5)*0.30;
      const rootX=p.part+sign*(0.12+q*1.45)+(rnd()-0.5)*0.14,rootY=12.0+0.26*Math.sin(q*Math.PI);
      const isMale=p.fringe==='mens';
      const endY=(isMale?lerp(4.8,1.2,q):lerp(p.fringeEnd+2.5,p.fringeEnd-1.5,q))+(rnd()-0.5)*(isMale?0.6:1.1);
      const endX=sign*(isMale?lerp(3.0,8.5,q):lerp(7.0,9.45,q));
      const endZ=isMale?lerp(6.55,1.2,q):lerp(5.2,0.4,q);
      const archHeight=(isMale?12.8:11.75)+(rnd()-0.5)*0.20;
      const points=[
        [rootX,rootY,-0.35+q*1.1],
        [p.part+sign*(2.4+q*2.1),archHeight,3.25+q*0.7],
        [sign*(4.1+q*3.4),isMale?8.6:8.3,7.0-q*0.5],
        [sign*((isMale?5.4:5.95)+q*(isMale?3.4:2.85)),isMale?5.9:3.4,6.7-q*2.8],
        [endX+jitter,endY,endZ],
      ];
      ribbon(t=>catmull(points,t),{width:(isMale?0.42:0.29)*(0.88+rnd()*0.24),segments:isMale?18:19,shade:0.86+rnd()*0.18,front:true,phase:i*0.4});
    }
  }

  // Wispy face framing strands are separate tapered geometry, not an opaque fringe slab.
  if(p.fringe==='curtain')for(const sign of [-1,1])for(let i=0;i<13;i++){
    const q=i/12;
    const points=[
      [p.part+sign*(0.20+q*0.6),12.1,0.6],
      [sign*(1.3+q*1.9),11.1,5.0],
      [sign*(2.9+q*2.4),7.6,6.8],
      [sign*(4.0+q*2.1),5.4-q*1.0,6.7],
    ];
    ribbon(t=>catmull(points,t),{width:0.12+rnd()*0.13,segments:14,shade:0.86+rnd()*0.16,front:true,phase:i,thin:true});
  }

  // Fine contour flyaways break the perfectly smooth polygon edge.
  for(let i=0;i<44;i++){
    const theta=p.opening+(Math.PI*2-p.opening*2)*(i+0.35)/44;
    const signed=theta>Math.PI?theta-Math.PI*2:theta;
    const sin=Math.sin(signed),cos=Math.cos(signed),endY=p.endY+(rnd()-0.5)*(p.layering+0.7);
    const points=[
      [sin*2.0+p.part,12.2,-2+cos*2.3],
      [sin*(p.width*0.79),9.4,-2+cos*(p.depth*0.83)],
      [sin*(p.width+0.34),1.6,-2+cos*(p.depth+0.2)],
      [sin*(p.width+0.1-p.curl),endY,-2+cos*p.depth],
    ];
    ribbon(t=>catmull(points,t),{width:0.09+rnd()*0.07,segments:18,shade:0.98+rnd()*0.13,phase:i,thin:true});
  }

  const normals=new Float32Array(positions.length);
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i],b=indices[i+1],c=indices[i+2];
    const pa=positions.slice(a*3,a*3+3),pb=positions.slice(b*3,b*3+3),pc=positions.slice(c*3,c*3+3);
    const normal=cross(sub(pb,pa),sub(pc,pa));
    for(const index of [a,b,c])for(let axis=0;axis<3;axis++)normals[index*3+axis]+=normal[axis];
  }
  for(let i=0;i<normals.length;i+=3){const n=normalized([normals[i],normals[i+1],normals[i+2]]);normals.set(n,i);}
  const bounds={min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]};
  for(let i=0;i<positions.length;i+=3)for(let axis=0;axis<3;axis++){bounds.min[axis]=Math.min(bounds.min[axis],positions[i+axis]);bounds.max[axis]=Math.max(bounds.max[axis],positions[i+axis]);}
  return {positions:new Float32Array(positions),normals,uvs:new Float32Array(uvs),colors:new Float32Array(colors),indices:new Uint32Array(indices),
    stats:{styleId,cards:cardCount,triangles:indices.length/3,vertices:positions.length/3,bounds,version:3}};
}
