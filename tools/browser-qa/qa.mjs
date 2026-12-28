import { createBrowserARDriver } from '/browser-ar.js';
const element = id => document.getElementById(id);
let driver = null, source = null, animation = null, drawCount = 0, showHair = true;
let lastState = { status:'idle' };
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
    await driver.start({ config, canvas:element('output'), styleId:'bob', facing:'user' });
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
    report({ capture:{ width:image.naturalWidth, height:image.naturalHeight, sourceBytes:result.sourceFile.size, resultBytes:result.resultFile.size, provider:result.provider, model:result.model, sourceStreamEnded:source?.getTracks().every(track=>track.readyState === 'ended') === true } });
  } catch (error) { report({ qaError:error.code || error.name }); }
});
element('stop').addEventListener('click', async () => { await driver?.stop(); releaseSource(); report(); });
addEventListener('pagehide', () => { void driver?.dispose(); releaseSource(); });
