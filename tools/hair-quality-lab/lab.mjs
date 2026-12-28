import { maskDiagnostics, anchorError, cleanupAlpha, summarize, STYLES, SCENARIOS, fixturePose, delayedPose } from './metrics.mjs';
const $ = id => document.getElementById(id);
const W = 640, H = 800, MW = 160, MH = 200;
const baselineCanvas = $('baseline'), candidateCanvas = $('candidate');
const mask = () => { const c = document.createElement('canvas'); c.width = MW; c.height = MH; return c; };
const bitmap = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
const buffers = { source:mask(), target:mask(), applied:mask(), cleanup:mask(), face:mask(), clean:bitmap(), original:bitmap(), colored:bitmap(), restoration:bitmap() };
let time = 0, playing = false, lastTick = null, raf = null, lastMetrics = null, lastRun = null, suiteRunning = false;
const renderTimes = [];
const scenarioOptions = SCENARIOS.map(s => new Option(s.label,s.id));
$('scenario').append(...scenarioOptions); $('style').append(...STYLES.map(s => new Option(s.label,s.id)));
$('style').value = 'bob'; $('scenario').value = 'turn';
const styleById = id => STYLES.find(s => s.id === id);
const pct = value => value === null ? 'N/A' : (100*value).toFixed(2)+'%';
const num = value => value === null ? 'N/A' : value.toFixed(2);
const clone = value => JSON.parse(JSON.stringify(value));
function settings() {
  return { delay:Number($('delay').value)/1000, scale:Number($('scale').value)/100, lift:Number($('lift').value), edge:Number($('edge').value)/10, occlusion:$('occlusion').checked, lighting:$('lighting').checked, cleanup:$('cleanup').value };
}
function clear(canvas) { const ctx = canvas.getContext('2d',{willReadFrequently:canvas.width===MW}); ctx.setTransform(1,0,0,1,0,0); ctx.clearRect(0,0,canvas.width,canvas.height); return ctx; }
function transform(ctx, pose, scale=1) {
  ctx.translate(pose.x*scale,pose.y*scale); ctx.rotate(pose.roll);
  ctx.scale(pose.scale*scale*(1-Math.abs(pose.yaw)*.25),pose.scale*scale);
  ctx.translate(pose.yaw*13,0);
}
function ellipse(ctx,x,y,rx,ry,color) { ctx.fillStyle=color; ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fill(); }
function protect(canvas,pose) {
  const ctx=clear(canvas); ctx.save();transform(ctx,pose,MW/W);ellipse(ctx,0,48,81,109,'white');ctx.restore();
  if (pose.handX !== null) { ctx.save();ctx.scale(MW/W,MH/H);ellipse(ctx,pose.handX,330,51,135,'white');ctx.restore(); }
}
function hairMask(canvas,pose,style,{edge=0,occlusion=false,facePose=pose}={}) {
  const ctx=clear(canvas), factor=MW/W;
  ctx.save(); transform(ctx,pose,factor); ctx.fillStyle='white';ctx.filter=edge ? `blur(${edge*factor}px)` : 'none';
  const end=style.length, width=style.width, wave=style.wave;
  ctx.beginPath();ctx.moveTo(-width+16,-39);ctx.bezierCurveTo(-width-13,-219,width+15,-223,width-14,-36);
  for(let i=0;i<=20;i++){const y=-36+(end+36)*i/20;ctx.lineTo(width-16+Math.sin(i*1.8)*wave,y);}
  ctx.quadraticCurveTo(width-35,end+20,width-65,end-3);ctx.lineTo(-width+62,end+5);ctx.quadraticCurveTo(-width+12,end+20,-width+9,end-9);
  for(let i=20;i>=0;i--){const y=-36+(end+36)*i/20;ctx.lineTo(-width+15+Math.sin(i*1.8+.7)*wave,y);}
  ctx.closePath();ctx.fill();
  ctx.filter='none'; ctx.globalCompositeOperation='destination-out';ellipse(ctx,0,55,102,137,'white');
  ctx.globalCompositeOperation='source-over';ctx.filter=edge ? `blur(${edge*factor}px)` : 'none';
  ctx.beginPath();ctx.moveTo(-115,-88);ctx.bezierCurveTo(-83,-145,-24,-139,-7,-133);ctx.bezierCurveTo(-38,-80,-27,-49,-66,style.fringe-38);ctx.bezierCurveTo(-65,-61,-84,-71,-115,-46);ctx.closePath();ctx.fill();
  ctx.beginPath();ctx.moveTo(8,-135);ctx.bezierCurveTo(61,-163,111,-102,118,-38);ctx.bezierCurveTo(82,-73,70,-33,61,style.fringe-39);ctx.bezierCurveTo(41,-63,25,-91,8,-135);ctx.closePath();ctx.fill();
  ctx.restore();
  if(occlusion){ctx.globalCompositeOperation='destination-out';ctx.drawImage(buffers.face,0,0);ctx.globalCompositeOperation='source-over';}
}
function alphas(canvas) {const data=canvas.getContext('2d',{willReadFrequently:true}).getImageData(0,0,MW,MH).data; const alpha=new Uint8ClampedArray(MW*MH);for(let i=0;i<alpha.length;i++)alpha[i]=data[i*4+3];return alpha;}
function cleanPlate(canvas,pose,skin) {
  const ctx=clear(canvas),bg=ctx.createLinearGradient(0,0,W,H);bg.addColorStop(0,'#e3ddd9');bg.addColorStop(1,'#c9c1bd');ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
  ctx.fillStyle='rgba(255,255,255,.32)';ctx.fillRect(31,24,578,752);
  ctx.save();transform(ctx,pose);
  const shirt=ctx.createLinearGradient(0,190,0,480);shirt.addColorStop(0,'#9092a3');shirt.addColorStop(1,'#626779');ctx.fillStyle=shirt;
  ctx.beginPath();ctx.moveTo(-185,455);ctx.quadraticCurveTo(-205,203,-62,198);ctx.lineTo(65,198);ctx.quadraticCurveTo(200,205,190,455);ctx.closePath();ctx.fill();
  ellipse(ctx,0,171,44,74,skin);ellipse(ctx,-105,34,19,35,skin);ellipse(ctx,105,34,19,35,skin);
  const face=ctx.createLinearGradient(-110,-130,100,135);face.addColorStop(0,skin);face.addColorStop(1,shade(skin,.82*pose.light+.16));
  ellipse(ctx,0,14,108,150,face);
  ctx.strokeStyle=shade(skin,.55);ctx.lineWidth=4;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(-64,-22);ctx.quadraticCurveTo(-43,-31,-23,-23);ctx.moveTo(24,-23);ctx.quadraticCurveTo(46,-31,66,-21);ctx.stroke();
  ellipse(ctx,-43,-6,17,9,'#f5ebe1');ellipse(ctx,43,-6,17,9,'#f5ebe1');ellipse(ctx,-41+pose.yaw*6,-6,6,7,'#3c342e');ellipse(ctx,45+pose.yaw*6,-6,6,7,'#3c342e');
  ctx.strokeStyle=shade(skin,.64);ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(pose.yaw*14+2,11);ctx.lineTo(pose.yaw*14-7,44);ctx.quadraticCurveTo(2,50,14,44);ctx.stroke();
  ctx.strokeStyle='#9b6261';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(-21,83);ctx.quadraticCurveTo(0,93,22,82);ctx.stroke();ctx.restore();
  if(pose.handX!==null){ctx.save();ctx.translate(pose.handX,330);ctx.rotate(-.14);ellipse(ctx,0,0,46,117,skin);for(let i=0;i<4;i++)ellipse(ctx,-31+i*20,-96+(i%3)*5,12,58,skin);ctx.restore();}
  ctx.fillStyle='#8f8794';ctx.font='11px Arial';ctx.fillText('SYNTHETIC FIXTURE · NOT A PERSON',36,756);
}
function shade(hex,factor) {const rgb=hex.match(/[a-f\d]{2}/gi).map(v=>Math.max(0,Math.min(255,Math.round(parseInt(v,16)*factor))));return `rgb(${rgb.join(',')})`;}
function coloredHair(ctx,alpha,color,light) {
  const off=clear(buffers.colored);const grad=off.createLinearGradient(130,0,490,200);grad.addColorStop(0,shade(color,.62*light));grad.addColorStop(.35,shade(color,1.12*light));grad.addColorStop(.6,shade(color,.9*light));grad.addColorStop(1,shade(color,.57*light));off.fillStyle=grad;off.fillRect(0,0,W,H);
  off.lineWidth=.7;for(let i=0;i<105;i++){off.strokeStyle=i%4===0?'rgba(255,255,255,.16)':'rgba(0,0,0,.10)';off.beginPath();const x=140+i*3.6;off.moveTo(320+(x-320)*.35,120);off.bezierCurveTo(x,180,x+Math.sin(i)*9,400,x+Math.sin(i*.6)*12,720);off.stroke();}
  off.globalCompositeOperation='destination-in';off.imageSmoothingEnabled=true;off.drawImage(alpha,0,0,W,H);off.globalCompositeOperation='source-over';ctx.drawImage(buffers.colored,0,0);
}
function cleanupMask(mode,sourceAlpha,targetAlpha) {
  const ctx=clear(buffers.cleanup),data=ctx.createImageData(MW,MH);
  const alpha=cleanupAlpha({mode,sourceHair:sourceAlpha,targetHair:targetAlpha,width:MW,height:MH});
  for(let i=0;i<alpha.length;i++) {
    data.data[i*4]=data.data[i*4+1]=data.data[i*4+2]=255;data.data[i*4+3]=alpha[i];
  }
  ctx.putImageData(data,0,0);
}
function drawBranch(canvas,{t,scenario,style,source,skin},config) {
  const begin=performance.now(),pose=fixturePose(t,scenario),predicted=delayedPose(t,scenario,config.delay,config.scale,config.lift);
  protect(buffers.face,pose);cleanPlate(buffers.clean,pose,skin);
  const originalStyle={...STYLES[4],length:source==='long'?348:52,width:source==='long'?167:146,wave:source==='long'?7:1,fringe:24};
  hairMask(buffers.source,pose,originalStyle,{edge:1.2,occlusion:true});
  hairMask(buffers.target,pose,style,{edge:1.4,occlusion:true});
  hairMask(buffers.applied,predicted,style,{edge:config.edge,occlusion:config.occlusion});
  const sourceAlpha=alphas(buffers.source),targetAlpha=alphas(buffers.target),appliedAlpha=alphas(buffers.applied),protectedAlpha=alphas(buffers.face);
  cleanupMask(config.cleanup,sourceAlpha,targetAlpha);
  const originalCtx=clear(buffers.original);originalCtx.drawImage(buffers.clean,0,0);coloredHair(originalCtx,buffers.source,'#352b28',pose.light);
  const ctx=clear(canvas);ctx.drawImage(buffers.original,0,0);
  if(config.cleanup==='oracle') {
    // Use the actual full clean plate rather than interpolate a low-resolution
    // mask a second time. The hidden content is privileged synthetic truth.
    ctx.drawImage(buffers.clean,0,0);
  } else if(config.cleanup!=='off') {
    const restore=clear(buffers.restoration);
    restore.fillStyle='#d5ceca';restore.fillRect(0,0,W,H);
    restore.globalCompositeOperation='destination-in';restore.drawImage(buffers.cleanup,0,0,W,H);restore.globalCompositeOperation='source-over';ctx.drawImage(buffers.restoration,0,0);
  }
  coloredHair(ctx,buffers.applied,style.color,config.lighting?pose.light:1);
  ctx.strokeStyle='rgba(153,93,197,.8)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(pose.x-6,pose.y-103*pose.scale);ctx.lineTo(pose.x+6,pose.y-103*pose.scale);ctx.moveTo(pose.x,pose.y-109*pose.scale);ctx.lineTo(pose.x,pose.y-97*pose.scale);ctx.stroke();
  const diagnostics=maskDiagnostics({sourceHair:sourceAlpha,targetHair:targetAlpha,appliedHair:appliedAlpha,cleanup:alphas(buffers.cleanup),protectedFace:protectedAlpha});
  const expected={x:pose.x,y:pose.y-103*pose.scale},actual={x:predicted.x,y:predicted.y-103*predicted.scale};
  return {...diagnostics,anchorErrorFaceWidth:anchorError(actual,expected,216*pose.scale),syntheticLightFactorError:Math.abs((config.lighting?pose.light:1)-pose.light),renderAndMeasureMs:performance.now()-begin,cleanupMode:config.cleanup};
}
const baselineSettings={delay:.18,scale:1.12,lift:-12,edge:0,occlusion:false,lighting:false,cleanup:'off'};
function frame({t=time,scenario=$('scenario').value,style=styleById($('style').value),config=settings(),sourceHair=$('source').value,syntheticSkin=$('skin').value,update=true}={}) {
  const input={t,scenario,style,source:sourceHair,skin:syntheticSkin};
  const a=drawBranch(baselineCanvas,input,baselineSettings),b=drawBranch(candidateCanvas,input,config);
  if(update){lastMetrics={timeSeconds:t,scenario,styleId:style.id,sourceHair:input.source,syntheticSkin:input.skin,left:a,right:b,settings:config};renderTimes.push(a.renderAndMeasureMs+b.renderAndMeasureMs);if(renderTimes.length>300)renderTimes.shift();updateMetrics(a,b);$('time').textContent=t.toFixed(2)+' s';$('scrub').value=Math.round(t*1000);}
  return {timeSeconds:t,scenario,styleId:style.id,left:a,right:b};
}
function updateMetrics(a,b){
  const rows=[['헤어라인 기준점 오차 / 얼굴 폭',pct(a.anchorErrorFaceWidth),pct(b.anchorErrorFaceWidth)],['노출된 기존 머리 잔여율',pct(a.residualOriginalRatio),pct(b.residualOriginalRatio)],['보호 얼굴·손 영역 침범율',pct(a.faceIntrusionRatio),pct(b.faceIntrusionRatio)],['합성 정답 대비 에지 알파 MAE',num(a.syntheticEdgeAlphaMAE),num(b.syntheticEdgeAlphaMAE)],['합성 조명 계수 오차',num(a.syntheticLightFactorError),num(b.syntheticLightFactorError)],['렌더 + 측정 시간',num(a.renderAndMeasureMs)+' ms',num(b.renderAndMeasureMs)+' ms']];
  $('metrics').replaceChildren(...rows.map(row=>{const tr=document.createElement('tr');row.forEach((text,i)=>{const cell=document.createElement(i?'td':'th');cell.textContent=text;if(!i)cell.scope='row';tr.append(cell);});return tr;}));
}
function syncControls(){ $('delayOut').value=$('delay').value+' ms';$('scaleOut').value=(Number($('scale').value)/100).toFixed(2)+'×';$('liftOut').value=$('lift').value+' px';$('edgeOut').value=(Number($('edge').value)/10).toFixed(1)+' px';$('scrub').max=SCENARIOS.find(s=>s.id===$('scenario').value).duration*1000;time=Math.min(time,Number($('scrub').max)/1000);$('candidateLabel').textContent=$('cleanup').value==='oracle'?'정답 복원 사용 · 실제 카메라 적용 불가':'합성 시험 · 실제 룩봄 엔진과 다름';frame();}
function stop(){playing=false;lastTick=null;if(raf!==null)cancelAnimationFrame(raf);raf=null;$('play').textContent='재생';$('playStatus').textContent='일시 정지';}
function tick(timestamp){if(!playing)return;if(lastTick!==null)time+=(timestamp-lastTick)/1000;lastTick=timestamp;const duration=SCENARIOS.find(s=>s.id===$('scenario').value).duration;time%=duration;frame();raf=requestAnimationFrame(tick);}
$('play').addEventListener('click',()=>{if(playing){stop();return;}playing=true;lastTick=null;$('play').textContent='일시 정지';$('playStatus').textContent='합성 장면 재생 중';raf=requestAnimationFrame(tick);});
$('reset').addEventListener('click',()=>{stop();time=0;frame();});
for(const id of ['style','scenario','source','skin','delay','scale','lift','edge','occlusion','lighting','cleanup'])$(id).addEventListener('input',syncControls);
$('scrub').addEventListener('input',()=>{stop();time=Number($('scrub').value)/1000;frame();});
function download(blob,name){const link=document.createElement('a'),url=URL.createObjectURL(blob);link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);$('resultStatus').textContent='다운로드 요청됨 · 브라우저에서 파일 수신을 확인하세요.';}
$('frame').addEventListener('click',()=>{const result=document.createElement('canvas');result.width=W*2;result.height=H+105;const ctx=result.getContext('2d');ctx.fillStyle='#f7f6fa';ctx.fillRect(0,0,result.width,result.height);ctx.fillStyle='#283541';ctx.font='bold 19px Arial';ctx.fillText('LOOKBOM SYNTHETIC COMPOSITING LAB — NOT PRODUCTION RENDERER',20,30);ctx.font='13px Arial';ctx.fillText('Left: no occlusion / fixed scale | Right: adjustable occlusion and edge treatment',20,57);ctx.fillText('Known clean plate may be used. This image does not prove photorealism on real faces.',20,81);ctx.drawImage(baselineCanvas,0,105);ctx.drawImage(candidateCanvas,W,105);result.toBlob(blob=>download(blob,'LOOKBOM_synthetic_comparison.png'),'image/png');});
function report(){return {schema:'lookbom-synthetic-compositing-lab-1',createdAt:new Date().toISOString(),scope:{syntheticOnly:true,productionRenderer:false,realCamera:false,paidAPI:false,networkInference:false,naturalnessValidated:false,groundTruthAvailableOnlyForSyntheticFixture:true},limitations:['2D analytic masks and cartoon fixture, not real hair or skin reconstruction','Thresholds/metrics are diagnostics, not a pass/fail of photorealism','Oracle clean plate mode uses hidden content unavailable in live camera','Timing includes CPU diagnostic pixel readbacks and is not production mobile FPS'],currentFrame:clone(lastMetrics),renderPairTimingMs:summarize(renderTimes),suite:lastRun};}
$('report').addEventListener('click',()=>download(new Blob([JSON.stringify(report(),null,2)],{type:'application/json'}),'LOOKBOM_synthetic_measurements.json'));
$('suite').addEventListener('click',async()=>{
  if(suiteRunning)return;stop();suiteRunning=true;$('suite').disabled=true;$('suiteStatus').textContent='실행 중';$('suiteResults').replaceChildren();
  const config=settings(),sourceHair=$('source').value,syntheticSkin=$('skin').value,records=[],began=performance.now();
  try{for(const style of STYLES)for(const scenario of SCENARIOS){
    const frames=[];for(let i=0;i<5;i++)frames.push(frame({t:scenario.duration*i/5,scenario:scenario.id,style,config,sourceHair,syntheticSkin,update:false}));
    records.push({styleId:style.id,scenario:scenario.id,frames,left:{anchorErrorFaceWidth:summarize(frames.map(f=>f.left.anchorErrorFaceWidth)),residualOriginalRatio:summarize(frames.map(f=>f.left.residualOriginalRatio)),faceIntrusionRatio:summarize(frames.map(f=>f.left.faceIntrusionRatio))},right:{anchorErrorFaceWidth:summarize(frames.map(f=>f.right.anchorErrorFaceWidth)),residualOriginalRatio:summarize(frames.map(f=>f.right.residualOriginalRatio)),faceIntrusionRatio:summarize(frames.map(f=>f.right.faceIntrusionRatio))}});
    $('suiteStatus').textContent=records.length+' / 30 조건';await new Promise(resolve=>setTimeout(resolve,0));
  }
  lastRun={startedSettings:config,sourceHair,syntheticSkin,conditions:records.length,framesPerBranch:records.length*5,durationMs:performance.now()-began,records};
  const table=document.createElement('table'),thead=document.createElement('thead'),head=document.createElement('tr');for(const label of ['스타일 / 장면','기준점 오차(좌→우)','머리 잔여율(좌→우)','얼굴·손 침범(좌→우)']){const th=document.createElement('th');th.textContent=label;head.append(th);}thead.append(head);table.append(thead);const body=document.createElement('tbody');
  for(const row of records){const tr=document.createElement('tr');const values=[styleById(row.styleId).label+' / '+SCENARIOS.find(s=>s.id===row.scenario).label,pct(row.left.anchorErrorFaceWidth.mean)+' → '+pct(row.right.anchorErrorFaceWidth.mean),pct(row.left.residualOriginalRatio.mean)+' → '+pct(row.right.residualOriginalRatio.mean),pct(row.left.faceIntrusionRatio.mean)+' → '+pct(row.right.faceIntrusionRatio.mean)];for(const v of values){const td=document.createElement('td');td.textContent=v;tr.append(td);}body.append(tr);}table.append(body);$('suiteResults').append(table);$('suiteStatus').textContent='30 조건 · 150 프레임 / 처리 · 완료';
  }catch(error){$('suiteStatus').textContent='실패: '+error.message;}
  finally{suiteRunning=false;$('suite').disabled=false;frame();}
});
window.addEventListener('pagehide',stop);document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
window.__LOOKBOM_QUALITY_LAB__={report,frame,styles:STYLES.map(s=>s.id),scenarios:SCENARIOS.map(s=>s.id)};
syncControls();
