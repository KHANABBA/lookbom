import test from 'node:test';
import assert from 'node:assert/strict';
import {createSnapARDriver} from '../web/snap-ar.js';

const config={provider:'snap',sdkVersion:'1.24.1',ready:true,apiToken:'test-public-token',styles:[{styleId:'layered',lensId:'mock-layered',groupId:'mock-group'},{styleId:'bob',lensId:'mock-bob',groupId:'mock-group'}]};

function deferred(){let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return{promise,resolve,reject};}
async function until(check){for(let i=0;i<40;i++){if(check())return;await Promise.resolve();}assert.fail('Expected asynchronous stage was not reached');}

function fixture(options={}) {
  const calls={imports:0,bootstrap:0,media:0,stops:0,sessionDestroyed:0,kitDestroyed:0,sourceOptions:[],loaded:[],applied:[],play:[],pause:[],draw:[],transforms:[],size:[]};
  class Track extends EventTarget {
    readyState='live';
    getSettings(){return{facingMode:options.facing||'user',width:1280,height:720};}
    stop(){calls.stops++;this.readyState='ended';this.dispatchEvent(new Event('ended'));}
  }
  const track=new Track();
  const stream={getTracks:()=>[track],getVideoTracks:()=>[track]};
  const canvas=()=>({width:0,height:0,getContext(){return{drawImage(...args){calls.draw.push(args);},translate(...args){calls.transforms.push(['translate',...args]);},scale(...args){calls.transforms.push(['scale',...args]);}};},toBlob(callback,type){callback(new Blob(['mock-jpeg-bytes'],{type}));}});
  class Video extends EventTarget {
    videoWidth=1280;videoHeight=720;readyState=2;
    async play(){}
    pause(){}
    remove(){}
  }
  const target=canvas(),capture=canvas();
  const events=new EventTarget();
  const session={events,playing:{live:false,capture:false},output:{live:target,capture},
    async setSource(source){return source;},
    async applyLens(lens){calls.applied.push(lens.id);return options.apply?options.apply(lens):true;},
    async play(target='live'){calls.play.push(target);this.playing[target]=true;},
    async pause(target='live'){calls.pause.push(target);this.playing[target]=false;},
    async destroy(){calls.sessionDestroyed++;this.playing.live=false;this.playing.capture=false;}
  };
  const kit={lensRepository:{async loadLens(lensId,groupId){calls.loaded.push([lensId,groupId]);return{id:lensId};}},async createSession({liveRenderTarget}){assert.equal(liveRenderTarget,target);return options.sessionPromise||session;},async destroy(){calls.kitDestroyed++;}};
  const sdk={Transform2D:{MirrorX:Symbol('mirror-x')},async bootstrapCameraKit({apiToken}){assert.equal(apiToken,config.apiToken);calls.bootstrap++;return options.bootstrapPromise||kit;},createMediaStreamSource(input,sourceOptions){assert.equal(input,stream);calls.sourceOptions.push(sourceOptions);return{async setRenderSize(width,height){calls.size.push([width,height]);target.width=capture.width=width;target.height=capture.height=height;}};}};
  const states=[];
  const driver=createSnapARDriver({
    async importSDK(){calls.imports++;return sdk;},
    async getUserMedia(constraints){calls.media++;assert.equal(constraints.audio,false);return options.mediaPromise||stream;},
    createVideo:()=>new Video(),createCanvas:canvas,
    requestFrame(callback){queueMicrotask(()=>callback(0));return 1;},cancelFrame(){},
    onState:state=>states.push(state)
  });
  return{driver,calls,states,stream,track,target,session,kit,sdk,events};
}

test('missing configuration never imports SDK or requests camera permission',async()=>{
  const f=fixture();
  assert.equal(f.calls.media,0);assert.equal(f.calls.bootstrap,0);
  await assert.rejects(f.driver.start({config:{provider:'snap',ready:false,styles:[]},canvas:f.target,styleId:'layered'}),error=>error.code==='setup_required');
  assert.equal(f.calls.imports,0);assert.equal(f.calls.media,0);assert.equal(f.driver.getState().activeLens,false);
});

test('real API contract uses native geometry, front mirror, and full-resolution capture before cleanup',async()=>{
  const f=fixture();
  await f.driver.start({config,canvas:f.target,styleId:'layered'});
  assert.equal(f.driver.getState().status,'playing');assert.equal(f.driver.getState().activeLens,true);
  assert.deepEqual([f.target.width,f.target.height],[1280,720]);
  assert.equal(f.calls.sourceOptions[0].cameraType,'user');assert.equal(f.calls.sourceOptions[0].transform,f.sdk.Transform2D.MirrorX);
  assert.deepEqual(f.calls.loaded,[['mock-layered','mock-group']]);
  const result=await f.driver.capture();
  assert.equal(result.provider,'snap');assert.equal(result.styleId,'layered');
  assert.equal(result.sourceFile.type,'image/jpeg');assert.equal(result.resultFile.type,'image/jpeg');
  assert.ok(result.sourceFile.size);assert.ok(result.resultFile.size);
  assert.ok(f.calls.play.includes('capture'));assert.equal(f.calls.draw.length,2);
  assert.deepEqual(f.calls.draw.map(args=>args.slice(-2)),[[1280,720],[1280,720]]);
  assert.equal(f.track.readyState,'ended');assert.equal(f.calls.sessionDestroyed,1);assert.equal(f.calls.kitDestroyed,1);
  assert.equal(f.driver.getState().activeLens,false);assert.equal(f.driver.getState().status,'stopped');
});

test('applyLens=false is not treated as a rendered AR result and tears down camera',async()=>{
  const f=fixture({apply:()=>false});
  await assert.rejects(f.driver.start({config,canvas:f.target,styleId:'layered'}),error=>error.code==='lens_not_applied');
  assert.equal(f.driver.getState().activeLens,false);assert.equal(f.track.readyState,'ended');
  assert.equal(f.calls.sessionDestroyed,1);assert.equal(f.calls.kitDestroyed,1);
  await assert.rejects(f.driver.capture(),error=>error.code==='capture_unavailable');
  assert.equal(f.calls.draw.length,0);
});

test('LensExecutionError immediately removes live status and forbids capturing a raw webcam frame',async()=>{
  const f=fixture();await f.driver.start({config,canvas:f.target,styleId:'layered'});
  const error=new Error('test runtime lens failure');error.name='LensExecutionError';
  f.events.dispatchEvent(new CustomEvent('error',{detail:{error}}));
  assert.equal(f.driver.getState().status,'error');assert.equal(f.driver.getState().errorCode,'lens_execution');
  assert.equal(f.driver.getState().activeLens,false);assert.equal(f.track.readyState,'ended');
  await assert.rejects(f.driver.capture(),failure=>failure.code==='capture_unavailable');
  assert.equal(f.calls.draw.length,0);await f.driver.stop();
});

test('late camera permission response after stop is discarded and its tracks are stopped',async()=>{
  const pending=deferred();const f=fixture({mediaPromise:pending.promise});
  const started=f.driver.start({config,canvas:f.target,styleId:'layered'});
  const rejected=assert.rejects(started,error=>error.code==='cancelled');
  await until(()=>f.calls.media===1);await f.driver.stop();pending.resolve(f.stream);await rejected;
  assert.equal(f.track.readyState,'ended');assert.equal(f.calls.applied.length,0);assert.equal(f.calls.play.length,0);
  assert.equal(f.calls.kitDestroyed,1);assert.equal(f.driver.getState().activeLens,false);
});

test('late SDK initialization is destroyed after stop without requesting any camera',async()=>{
  const pending=deferred();const f=fixture({bootstrapPromise:pending.promise});
  const started=f.driver.start({config,canvas:f.target,styleId:'layered',facing:'environment'});
  const rejected=assert.rejects(started,error=>error.code==='cancelled');
  await until(()=>f.calls.bootstrap===1);await f.driver.stop();pending.resolve(f.kit);await rejected;
  assert.equal(f.calls.media,0);assert.equal(f.calls.kitDestroyed,1);assert.equal(f.driver.getState().activeLens,false);
});
