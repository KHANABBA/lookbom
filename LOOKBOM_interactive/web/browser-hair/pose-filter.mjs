const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const fail=()=>Object.assign(new Error('pose_filter_invalid'),{code:'pose_filter_invalid'});
const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
const norm=q=>{const length=Math.hypot(...q);if(!Number.isFinite(length)||length<1e-9)throw fail();return q.map(v=>v/length);};
const angle=(a,b)=>2*Math.acos(clamp(Math.abs(dot(a,b)),0,1));
function slerp(a,b,t){
  let target=b,cos=dot(a,target);if(cos<0){target=b.map(v=>-v);cos=-cos;}
  if(cos>.9995)return norm(a.map((v,i)=>v+(target[i]-v)*t));
  const theta=Math.acos(clamp(cos,-1,1)),sin=Math.sin(theta);
  const wa=Math.sin((1-t)*theta)/sin,wb=Math.sin(t*theta)/sin;
  return norm(a.map((v,i)=>v*wa+target[i]*wb));
}

/** Column-major affine matrix, positive uniform scale, rotation and translation. */
export function decomposeHeadPose(matrix){
  if((!Array.isArray(matrix)&&!ArrayBuffer.isView(matrix))||matrix.length!==16||!Array.from(matrix).every(Number.isFinite)||Math.abs(matrix[3])+Math.abs(matrix[7])+Math.abs(matrix[11])>1e-6||Math.abs(matrix[15]-1)>1e-6)throw fail();
  const lengths=[Math.hypot(matrix[0],matrix[1],matrix[2]),Math.hypot(matrix[4],matrix[5],matrix[6]),Math.hypot(matrix[8],matrix[9],matrix[10])];
  const scale=lengths.reduce((s,v)=>s+v,0)/3;
  if(scale<1e-8||Math.max(...lengths)/Math.min(...lengths)>1.04)throw fail();
  const m11=matrix[0]/lengths[0],m12=matrix[4]/lengths[1],m13=matrix[8]/lengths[2];
  const m21=matrix[1]/lengths[0],m22=matrix[5]/lengths[1],m23=matrix[9]/lengths[2];
  const m31=matrix[2]/lengths[0],m32=matrix[6]/lengths[1],m33=matrix[10]/lengths[2];
  const determinant=m11*(m22*m33-m23*m32)-m12*(m21*m33-m23*m31)+m13*(m21*m32-m22*m31);
  if(determinant<.96||determinant>1.04||Math.abs(m11*m12+m21*m22+m31*m32)>.04||Math.abs(m11*m13+m21*m23+m31*m33)>.04||Math.abs(m12*m13+m22*m23+m32*m33)>.04)throw fail();
  let x,y,z,w,s;const trace=m11+m22+m33;
  if(trace>0){s=.5/Math.sqrt(trace+1);w=.25/s;x=(m32-m23)*s;y=(m13-m31)*s;z=(m21-m12)*s;}
  else if(m11>m22&&m11>m33){s=2*Math.sqrt(1+m11-m22-m33);w=(m32-m23)/s;x=.25*s;y=(m12+m21)/s;z=(m13+m31)/s;}
  else if(m22>m33){s=2*Math.sqrt(1+m22-m11-m33);w=(m13-m31)/s;x=(m12+m21)/s;y=.25*s;z=(m23+m32)/s;}
  else{s=2*Math.sqrt(1+m33-m11-m22);w=(m21-m12)/s;x=(m13+m31)/s;y=(m23+m32)/s;z=.25*s;}
  return {position:[matrix[12],matrix[13],matrix[14]],rotation:norm([x,y,z,w]),scale};
}

export function composeHeadPose({position,rotation,scale}){
  if(!Array.isArray(position)||position.length!==3||!position.every(Number.isFinite)||!Array.isArray(rotation)||rotation.length!==4||!rotation.every(Number.isFinite)||!Number.isFinite(scale)||scale<=0)throw fail();
  const [x,y,z,w]=norm(rotation),x2=x+x,y2=y+y,z2=z+z;
  const xx=x*x2,xy=x*y2,xz=x*z2,yy=y*y2,yz=y*z2,zz=z*z2,wx=w*x2,wy=w*y2,wz=w*z2;
  return new Float64Array([(1-yy-zz)*scale,(xy+wz)*scale,(xz-wy)*scale,0,(xy-wz)*scale,(1-xx-zz)*scale,(yz+wx)*scale,0,(xz+wy)*scale,(yz-wx)*scale,(1-xx-yy)*scale,0,...position,1]);
}

/**
 * Adaptive filter for the final head-to-screen transform. It reduces stationary
 * jitter, raises cutoff during movement and snaps across gaps/large reacquisition.
 * No face pixels, landmarks or matrices are persisted outside this object.
 */
export function createHeadPoseFilter({minCutoff=3.5,motionBeta=.18,rotationCutoff=5,rotationBeta=5,maxGapMs=180,snapDistance=12,snapScaleRatio=1.4}={}){
  if(![minCutoff,motionBeta,rotationCutoff,rotationBeta,maxGapMs,snapDistance,snapScaleRatio].every(Number.isFinite)||minCutoff<=0||motionBeta<0||rotationCutoff<=0||rotationBeta<0||maxGapMs<=0||snapDistance<=0||snapScaleRatio<=1)throw fail();
  let previous=null,filtered=null,previousTimestamp=null,last=null;
  const reset=()=>{previous=filtered=previousTimestamp=last=null;};
  function update(matrix,timestamp){
    if(!Number.isFinite(timestamp))throw fail();
    const next=decomposeHeadPose(matrix);
    if(previousTimestamp===timestamp&&last)return {...last,matrix:new Float64Array(last.matrix),reused:true};
    const delta=previousTimestamp===null?Infinity:timestamp-previousTimestamp;
    const distance=previous?Math.hypot(...next.position.map((v,i)=>v-previous.position[i]))/next.scale:0;
    const scaleRatio=previous?Math.max(next.scale/previous.scale,previous.scale/next.scale):1;
    const mustReset=!previous||delta<=0||delta>maxGapMs||distance>snapDistance||scaleRatio>snapScaleRatio;
    let positionAlpha=1,rotationAlpha=1;
    if(mustReset)filtered={position:[...next.position],rotation:[...next.rotation],scale:next.scale};
    else{
      const dt=delta/1000,speed=distance/dt,angularSpeed=angle(previous.rotation,next.rotation)/dt;
      positionAlpha=1-Math.exp(-2*Math.PI*(minCutoff+motionBeta*speed)*dt);
      rotationAlpha=1-Math.exp(-2*Math.PI*(rotationCutoff+rotationBeta*angularSpeed)*dt);
      filtered={position:filtered.position.map((v,i)=>v+(next.position[i]-v)*positionAlpha),rotation:slerp(filtered.rotation,next.rotation,rotationAlpha),scale:Math.exp(Math.log(filtered.scale)+(Math.log(next.scale)-Math.log(filtered.scale))*positionAlpha)};
    }
    previous=next;previousTimestamp=timestamp;
    last={matrix:composeHeadPose(filtered),applied:!mustReset,reset:mustReset,reused:false,positionAlpha,rotationAlpha,translationLagCanonical:Math.hypot(...next.position.map((v,i)=>v-filtered.position[i]))/next.scale,rotationLagRadians:angle(filtered.rotation,next.rotation)};
    return {...last,matrix:new Float64Array(last.matrix)};
  }
  return Object.freeze({update,reset});
}
