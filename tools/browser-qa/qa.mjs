import { createBrowserARDriver } from '/browser-ar.js';
import { createBrowserHairEngine } from '/browser-hair/engine.mjs';
import { createAI } from '/ai-ui.js';
const element = id => document.getElementById(id);
let driver = null, source = null, animation = null, drawCount = 0, showHair = true;
let lastState = { status:'idle' };
const catalog=['layered','bob','parting','softbob','wave','color'].map(id=>({id,name:id}));
let card=JSON.parse(localStorage.getItem('lookbom-qa-card-v6')||'{}');
let media=createAI({styles:catalog,escape:value=>String(value??''),icon:()=>'',getState:()=>({selectedStyle:card.styleId||'bob',hair:{}}),
 updateCard:patch=>{card={...card,...patch};localStorage.setItem('lookbom-qa-card-v6',JSON.stringify(card));},setState:()=>{},closeModal:()=>{},toast:()=>{}});
await media.hydrate();
if(card.aiResultId){const stored=media.getResult(card.aiResultId);if(stored){element('capture-result').textContent=JSON.stringify({restoredCard:card,restoredMedia:{styleId:stored.styleId,model:stored.model,provider:stored.provider}});}}
function report(extra = {}) {
  element('status').textContent = JSON.stringify({ input:'animated synthetic fixture, not a camera', cameraPermissionRequested:false, syntheticInputFrames:drawCount, streamState:source?.getVideoTracks()[0]?.readyState || 'none', ...lastState, ...extra }, null, 2);
}
function releaseSource() { if (animation !== null) cancelAnimationFrame(animation); animation = null; for (const track of source?.getTracks() || []) track.stop(); }
function syncState(state) {
  lastState = state;
  element('original').disabled = state.status !== 'playing';
  element('capture').disabled = !(state.status === 'playing' && state.activeLens && state.faceDetected && state.poseValid && state.showHair);
  element('stop').disabled = ['idle','stopped','disposed'].includes(state.status);
  element('start').disabled = ['starting','playing','capturing'].includes(state.status);
  if (['stopped','disposed','error'].includes(state.status)) releaseSource();
  report();
}
async function fixtureStream() {
  const image = new Image(); image.src = '/assets/current.png'; await image.decode();
  const canvas = document.createElement('canvas'); canvas.width = 720; canvas.height = 960;
  const context = canvas.getContext('2d');
  const started = performance.now(); drawCount = 0;
  function draw() {
    const time = (performance.now() - started) / 1000;
    context.fillStyle = '#d7d7d7'; context.fillRect(0,0,720,960);
    context.drawImage(image, Math.sin(time * 0.7) * 24, 120 + Math.cos(time * 0.5) * 12, 720, 720);
    drawCount++; animation = requestAnimationFrame(draw);
  }
  draw(); source = canvas.captureStream(20); return source;
}
element('start').addEventListener('click', async () => {
  element('start').disabled = true;
  try {
    await driver?.dispose(); releaseSource(); showHair = true;
    element('original').textContent = '원본 보기';
    driver = createBrowserARDriver({ getUserMedia:fixtureStream, onState:syncState });
    const config = await fetch('/api/ar/config').then(response => response.json());
    await driver.start({ config, canvas:element('output'), styleId:element('style').value, facing:'user' });
    if(element('cleanup').checked)driver.setHairCleanup(true);
  } catch (error) { report({ qaError:error.code || error.name || 'failed' }); element('start').disabled = false; }
});
element('original').addEventListener('click', () => {
  try { showHair = !showHair; driver.setShowHair(showHair); element('original').textContent = showHair ? '원본 보기' : '3D 헤어 보기'; }
  catch (error) { report({ qaError:error.code || error.name }); }
});
element('capture').addEventListener('click', async () => {
  try {
    const result = await driver.capture(); releaseSource();
    const image = new Image(); image.alt = '드라이버가 저장한 예시 합성 결과'; image.src = URL.createObjectURL(result.resultFile); await image.decode();
    element('capture-result').replaceChildren(image);
    const imported=await media.importARResult(result);
    report({ capture:{ width:image.naturalWidth, height:image.naturalHeight, sourceBytes:result.sourceFile.size, resultBytes:result.resultFile.size, provider:result.provider, model:result.model, sourceStreamEnded:source?.getTracks().every(track=>track.readyState === 'ended') === true, storedStyleId:imported.styleId, cardStyleId:card.styleId, cardMediaMatches:card.aiResultId===imported.id } });
  } catch (error) { report({ qaError:error.code || error.name }); }
});
element('stop').addEventListener('click', async () => { await driver?.stop(); releaseSource(); report(); });
element('style').addEventListener('change',async()=>{try{if(lastState.status==='playing')await driver.applyStyle(element('style').value);}catch(error){report({qaError:error.code||error.name});}});
element('cleanup').addEventListener('change',()=>{try{if(lastState.status==='playing')driver.setHairCleanup(element('cleanup').checked);}catch(error){report({qaError:error.code||error.name});}});
element('six').addEventListener('click',async()=>{
  element('six').disabled=true;let engine;
  try{
    await driver?.dispose(); releaseSource();
    element('suite').replaceChildren();element('suite-status').textContent='실제 모델을 준비하는 중';
    const image=new Image();image.src='/assets/current.png';await image.decode();
    const source=document.createElement('canvas');source.width=720;source.height=960;
    const drawing=source.getContext('2d');drawing.fillStyle='#d7d7d7';drawing.fillRect(0,0,720,960);drawing.drawImage(image,0,120,720,720);
    const overlay=document.createElement('canvas');
    engine=await createBrowserHairEngine({canvas:overlay});await engine.setMode('IMAGE');
    const stats=[];
    for(const id of ['layered','bob','parting','softbob','wave','color']){
      engine.setStyle(id);
      const result=engine.process(source,{width:720,height:960,showHair:true,removeHair:element('cleanup').checked,scale:1.08,lift:1.4});
      const canvas=document.createElement('canvas');canvas.width=720;canvas.height=960;canvas.style.width='240px';
      const ctx=canvas.getContext('2d');ctx.drawImage(engine.getProcessedSource()||source,0,0);ctx.drawImage(overlay,0,0);
      const box=document.createElement('figure'),caption=document.createElement('figcaption');caption.textContent=id;box.append(canvas,caption);element('suite').append(box);
      stats.push({id,representation:result.representation,faces:result.faces,state:result.state,triangles:result.hairTriangles,cleanup:result.hairCleanupStatus,applied:result.hairCleanupApplied,filledPixels:result.filledPixels,unresolvedHairPixels:result.unresolvedHairPixels,maskWidth:result.maskWidth,maskHeight:result.maskHeight,cleanupMs:result.hairCleanupInferenceMs,inferenceMs:result.inferenceMs});element('suite-status').textContent=JSON.stringify(stats);
      await new Promise(resolve=>requestAnimationFrame(resolve));
    }
  }catch(error){element('suite-status').textContent=JSON.stringify({error:error.code||error.name,message:error.message});}
  finally{engine?.dispose();element('six').disabled=false;}
});
addEventListener('pagehide', () => { void driver?.dispose(); releaseSource(); media.dispose(); });
