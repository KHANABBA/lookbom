import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {resolve,dirname,basename} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {maskDiagnostics,anchorError,cleanupAlpha,summarize,fixturePose,delayedPose,STYLES,SCENARIOS} from './metrics.mjs';
const arr=(...values)=>new Uint8ClampedArray(values);
test('residual hair counts visible source outside target; opaque target hides it',()=>{
 const d=maskDiagnostics({sourceHair:arr(255,255,255,0),targetHair:arr(0,255,0,0),appliedHair:arr(0,255,255,0),cleanup:arr(0,0,0,0),protectedFace:arr(0,0,0,0)});
 assert.equal(d.eligibleOriginalPixels,2);assert.equal(d.residualOriginalPixels,1);assert.equal(d.residualOriginalRatio,.5);assert.equal(d.faceIntrusionRatio,null);
});
test('full cleanup eliminates residual; partial cleanup remains above actual threshold',()=>{
 const input={sourceHair:arr(255,255),targetHair:arr(0,0),appliedHair:arr(0,0),protectedFace:arr(0,0)};
 assert.equal(maskDiagnostics({...input,cleanup:arr(255,255)}).residualOriginalRatio,0);
 assert.equal(maskDiagnostics({...input,cleanup:arr(200,255)}).residualOriginalRatio,.5);
});
test('oracle clean plate fully restores soft and opaque hair rather than multiplying alpha twice',()=>{
 const sourceHair=arr(1,21,64,128,200,255,0),targetHair=arr(0,0,0,0,0,0,0);
 const cleanup=cleanupAlpha({mode:'oracle',sourceHair,targetHair,width:7,height:1});
 assert.deepEqual([...cleanup],[255,255,255,255,255,255,0]);
 const d=maskDiagnostics({sourceHair,targetHair,appliedHair:arr(0,0,0,0,0,0,0),cleanup,protectedFace:arr(0,0,0,0,0,0,0)});
 assert.equal(d.eligibleOriginalPixels,5);assert.equal(d.residualOriginalPixels,0);assert.equal(d.residualOriginalRatio,0);
});
test('partial cleanup keeps its approximation and off leaves all source pixels unchanged',()=>{
 const sourceHair=arr(64,255,128),targetHair=arr(0,255,0);
 assert.deepEqual([...cleanupAlpha({mode:'off',sourceHair,targetHair,width:3,height:1})],[0,0,0]);
 assert.deepEqual([...cleanupAlpha({mode:'partial',sourceHair,targetHair,width:3,height:1})],[64,0,0]);
});
test('protected face and alpha edge errors use actual pixel values',()=>{
 const d=maskDiagnostics({sourceHair:arr(0,0,0),targetHair:arr(0,128,255),appliedHair:arr(255,64,255),cleanup:arr(0,0,0),protectedFace:arr(255,255,0)});
 assert.equal(d.intrudedFacePixels,2);assert.equal(d.faceIntrusionRatio,1);assert.equal(d.syntheticEdgeAlphaMAE,64);assert.equal(d.residualOriginalRatio,null);
});
test('invalid mask shapes fail instead of returning successful fake measurements',()=>{
 assert.throws(()=>maskDiagnostics({sourceHair:arr(1),targetHair:arr(1,2),appliedHair:arr(1),cleanup:arr(0),protectedFace:arr(0)}),TypeError);
});
test('known anchor distance normalized by actual face width',()=>{
 assert.equal(anchorError({x:3,y:4},{x:0,y:0},100),.05);assert.equal(anchorError({x:0,y:0},{x:0,y:0},0),null);
});
test('percentile is nearest rank of finite observations; empty is unknown',()=>{
 assert.deepEqual(summarize([null,NaN,undefined]),{count:0,mean:null,p95:null,max:null});assert.equal(summarize([1,2,3,4,100]).p95,100);
});
test('exact fixture replay has zero anchor error; delayed motion produces nonzero error',()=>{
 const pose=fixturePose(1,'turn'),exact=delayedPose(1,'turn',0,1,0),late=delayedPose(1,'turn',.3,1,0);
 assert.equal(anchorError(exact,pose,216),0);assert.ok(anchorError(late,pose,216)>0);
});
test('all six production style identifiers and five analytic scenes are covered',()=>{
 assert.deepEqual(STYLES.map(s=>s.id),['layered','bob','parting','softbob','wave','color']);
 assert.equal(STYLES.length*SCENARIOS.length*5,150);for(const scenario of SCENARIOS)for(const t of [0,1,2,3])assert.ok(Number.isFinite(fixturePose(t,scenario.id).scale));
});
test('single file includes working scope help and exact-hash CSP with no file dependencies',async()=>{
 const html=(await readFile(new URL('./standalone.html',import.meta.url),'utf8')).replace(/\r\n?/g,'\n');
 assert.ok(html.includes('이 파일의 사용 범위·측정값 안내'));
 assert.doesNotMatch(html,/<(?:script|link)[^>]+(?:src|href)=/);
 assert.doesNotMatch(html,/href="(?:README|QUALITY_TEST_PLAN)/);
 const code=html.match(/<script type="module">([\s\S]*?)<\/script>/)?.[1];
 const css=html.match(/<style>([\s\S]*?)<\/style>/)?.[1];
 for(const text of [code,css])assert.ok(text&&html.includes("'sha256-"+createHash('sha256').update(text).digest('base64')+"'"));
 assert.doesNotMatch(code,/^import\s/m);assert.ok(html.includes("connect-src 'none'"));
});
test('CRLF input checkout produces the identical canonical LF standalone bytes',async()=>{
 const tempRoot=resolve(tmpdir()),prefix='lookbom-quality-lineendings-',sandbox=await mkdtemp(resolve(tempRoot,prefix));
 try{
  const inputs=['index.html','lab.css','metrics.mjs','lab.mjs'];
  for(const name of [...inputs,'build-standalone.mjs']){
   const source=(await readFile(new URL('./'+name,import.meta.url),'utf8')).replace(/\r\n?/g,'\n');
   await writeFile(resolve(sandbox,name),inputs.includes(name)?source.replaceAll('\n','\r\n'):source,'utf8');
  }
  await promisify(execFile)(process.execPath,[resolve(sandbox,'build-standalone.mjs')],{cwd:sandbox,timeout:10000,windowsHide:true});
  const fromCRLF=await readFile(resolve(sandbox,'standalone.html'));
  const canonicalLF=Buffer.from((await readFile(new URL('./standalone.html',import.meta.url),'utf8')).replace(/\r\n?/g,'\n'),'utf8');
  assert.deepEqual(fromCRLF,canonicalLF);assert.equal(fromCRLF.includes(13),false);
 }finally{
  // Only this test's freshly created direct child of the OS temp directory.
  if(dirname(resolve(sandbox))!==tempRoot||!basename(sandbox).startsWith(prefix))throw Error('Refusing cleanup outside owned test sandbox');
  await rm(sandbox,{recursive:true,force:true});
 }
});
