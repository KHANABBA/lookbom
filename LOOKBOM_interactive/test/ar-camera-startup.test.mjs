import test from 'node:test';
import assert from 'node:assert/strict';
import {createARCamera} from '../web/ar-camera.js';

// Exercise the real modal controller with local driver/DOM/media doubles only.
// No browser, SDK/model, image encoder, camera or network request is invoked.
const styles=['layered','bob','parting','softbob','wave','color'].map(id=>({id,name:id}));
const config={provider:'lookbom-web-ar',ready:true,styles:styles.map(({id})=>({styleId:id,profileId:id}))};
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return{promise,resolve,reject};};
async function until(check){for(let i=0;i<80;i++){if(check())return;await Promise.resolve();}assert.fail('Modal state was not reached');}

class Element extends EventTarget{
  constructor(){super();this.hidden=false;this.disabled=false;this.checked=false;this.isConnected=true;this.style={};this.dataset={};this.attributes=new Map();this.children=[];this.textWrites=0;this._text='';this._html='';this.classes=new Set();this.classList={toggle:(name,enabled)=>enabled?this.classes.add(name):this.classes.delete(name)};}
  set textContent(value){this._text=String(value);this.textWrites++;}get textContent(){return this._text;}
  set innerHTML(value){this._html=String(value);if(this.isStyleList)this.children=[...this._html.matchAll(/data-ar-style="([^"]+)"/g)].map(([,id])=>{const button=new Element();button.dataset.arStyle=id;return button;});}get innerHTML(){return this._html;}
  setAttribute(name,value){this.attributes.set(name,String(value));}getAttribute(name){return this.attributes.get(name)??null;}
  querySelectorAll(selector){return selector==='button'?this.children:[];}
  closest(selector){if(selector==='[data-ar-style]'&&this.dataset.arStyle)return this;if(selector==='[data-ar-view]'&&this.dataset.arView)return this;return this.ancestors?.get(selector)??null;}
  emit(type,target=this){const event=new Event(type);Object.defineProperty(event,'target',{value:target});this.dispatchEvent(event);}
  click(){if(!this.disabled)this.emit('click');}focus(){}select(){}
}

function harness(){
  const calls={config:0,media:0,starts:0,captures:0,alignments:0,styles:0,compares:0,cleanups:0,stops:0,disposes:0,cancelled:0,captured:[]},drivers=[],observers=[];
  const windowDouble=new EventTarget();windowDouble.isSecureContext=true;windowDouble.location={origin:'https://lookbom.example'};
  const documentDouble=new EventTarget();documentDouble.visibilityState='visible';documentDouble.body={};documentDouble.permissionsPolicy={allowsFeature:()=>true};
  class Observer{constructor(callback){this.callback=callback;this.active=false;observers.push(this);}observe(){this.active=true;}disconnect(){this.active=false;}}
  const globals={window:windowDouble,document:documentDouble,navigator:{mediaDevices:{getUserMedia(){calls.media++;assert.fail('Injected modal must not request real media');}}},MutationObserver:Observer,fetch:async(url,options)=>{assert.equal(url,'/api/ar/config');assert.equal(options.credentials,'same-origin');calls.config++;return{ok:true,json:async()=>config};}};
  const original=new Map(Object.keys(globals).map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  for(const[key,value]of Object.entries(globals))Object.defineProperty(globalThis,key,{value,writable:true,configurable:true});
  let ui;
  const ctx={escape:value=>String(value),icon:()=>'',styles,getState:()=>({selectedStyle:'bob'}),
    toast(){assert.fail('No fixture path should need a toast');},
    openModal(html,{onMount}){
      if(ui)ui.root.isConnected=false;
      const nodes=new Map([...html.matchAll(/data-ar-([a-z-]+)/g)].map(([,key])=>[key,new Element()]));
      const root=nodes.get('root'),dialog=new Element(),styleSection=new Element();dialog.open=true;dialog.contains=node=>node===root&&root.isConnected;
      root.ancestors=new Map([['dialog',dialog]]);root.querySelector=selector=>nodes.get(selector.match(/^\[data-ar-(.+)\]$/)?.[1])??null;
      const list=nodes.get('styles');list.isStyleList=true;list.ancestors=new Map([['.lb-ar-style-section',styleSection]]);
      nodes.get('compare').children=['hair','original'].map(value=>{const button=new Element();button.dataset.arView=value;return button;});
      dialog.close=()=>{dialog.open=false;root.isConnected=false;dialog.emit('close');};
      ui={root,dialog,styleSection,node:key=>nodes.get(key),nodes};
      onMount({querySelector:selector=>selector==='[data-ar-root]'?root:null});
    },closeModal(){ui.dialog.close();},
  };
  function createBrowserDriver({onState}){
    const gate=deferred();let state={status:'idle',previewMode:'none',startupStage:null,activeLens:false,faceDetected:false,poseValid:false,styleId:'bob',facing:'user',width:0,height:0,showHair:true,removeHair:true,hairCleanupStatus:'loading',hairCleanupApplied:false,alignmentScale:1.08,alignmentLift:1.4,sideBack:false,hybridSideBackStatus:'off'};
    const emit=patch=>{state={...state,...patch};onState({...state});};
    const driver={emit,getState:()=>({...state}),start:async()=>{calls.starts++;emit({status:'starting',startupStage:'video'});return gate.promise;},
      finishStart(patch={}){emit({status:'playing',previewMode:'ar',startupStage:null,...patch});gate.resolve({...state});},
      async capture(){calls.captures++;return{styleId:state.styleId,provider:'lookbom-web-ar'};},
      setAlignment(){calls.alignments++;return state;},setHairCleanup(){calls.cleanups++;return state;},setShowHair(){calls.compares++;return state;},async applyStyle(){calls.styles++;return state;},
      stop(){calls.stops++;emit({status:'stopped',previewMode:'none',startupStage:null,activeLens:false,faceDetected:false,poseValid:false});gate.resolve({...state});return Promise.resolve();},
      dispose(){calls.disposes++;gate.resolve({...state});return Promise.resolve();},
    };drivers.push(driver);return driver;
  }
  const camera=createARCamera(ctx,{createBrowserDriver});
  return{camera,calls,drivers,document:documentDouble,window:windowDouble,get ui(){return ui;},
    async open(){camera.open({styleId:'bob',onCapture:value=>calls.captured.push(value),onCancel:()=>calls.cancelled++});await until(()=>drivers.length===calls.config&&ui.node('start').hidden===false);return drivers.at(-1);},
    async restore(){await camera.dispose();for(const[key,descriptor]of original){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}},
  };
}

test('real AR modal shows original loading preview but no raw frame can pass hair controls or capture',async t=>{
  const h=harness();t.after(()=>h.restore());const driver=await h.open();
  assert.equal(h.calls.starts,0);assert.equal(h.calls.media,0);assert.equal(h.ui.node('canvas').hidden,true);
  h.ui.node('start').click();await until(()=>h.calls.starts===1);
  driver.emit({previewMode:'raw-loading',startupStage:'models',width:720,height:960,activeLens:true,faceDetected:true,poseValid:true});
  assert.equal(h.ui.node('canvas').hidden,false);assert.equal(h.ui.node('placeholder').hidden,true);
  assert.equal(h.ui.node('canvas').style.aspectRatio,'720 / 960');assert.match(h.ui.node('live').textContent,/원본/);
  assert.doesNotMatch(h.ui.node('live').textContent,/따라가는/);assert.match(h.ui.node('status').textContent,/헤어|준비/);
  const announcements=h.ui.node('status').textWrites;driver.emit({width:960,height:720});
  assert.equal(h.ui.node('canvas').style.aspectRatio,'960 / 720');assert.equal(h.ui.node('status').textWrites,announcements,'raw frame-size updates must not repeat an unchanged live announcement');
  assert.equal(h.ui.node('capture').disabled,true);assert.equal(h.ui.node('scale').disabled,true);assert.equal(h.ui.node('lift').disabled,true);assert.equal(h.ui.node('cleanup').disabled,true);
  assert.ok(h.ui.node('styles').children.every(button=>button.disabled));assert.ok(h.ui.node('compare').hidden||h.ui.node('compare').children.every(button=>button.disabled));
  assert.equal(h.ui.node('off').disabled,false);assert.equal(h.ui.root.getAttribute('aria-busy'),'true');
  h.ui.node('capture').emit('click');h.ui.node('scale').emit('input');h.ui.node('cleanup').emit('change');
  assert.equal(h.calls.captures,0);assert.equal(h.calls.alignments,0);assert.equal(h.calls.cleanups,0);
  driver.finishStart({width:720,height:960,activeLens:false,faceDetected:false,poseValid:false,trackingStatus:'no_face'});
  await until(()=>h.ui.node('scale').disabled===false);
  assert.equal(h.ui.node('canvas').hidden,false);assert.equal(h.ui.node('capture').disabled,true);
  assert.ok(h.ui.node('styles').children.every(button=>!button.disabled));assert.equal(h.ui.node('cleanup').disabled,false);
  driver.emit({activeLens:true,faceDetected:true,poseValid:true,trackingStatus:'tracked'});
  assert.equal(h.ui.node('capture').disabled,false);h.ui.node('capture').click();await until(()=>h.calls.captured.length===1);
  assert.equal(h.calls.captures,1);assert.equal(h.calls.captured[0].styleId,'bob');assert.equal(h.calls.disposes,1);assert.equal(h.calls.media,0);
  assert.equal(h.ui.dialog.open,false);assert.equal(h.calls.config,1);
});

test('raw-modal cancel and replacement ignore obsolete driver state and release each controller once',async t=>{
  const h=harness();t.after(()=>h.restore());const old=await h.open();h.ui.node('start').click();await until(()=>h.calls.starts===1);
  old.emit({previewMode:'raw-loading',startupStage:'models',width:960,height:540});
  const oldUI=h.ui;h.ui.node('cancel').click();await until(()=>h.calls.cancelled===1);
  assert.equal(oldUI.dialog.open,false);assert.equal(h.calls.disposes,1);const oldWrites=oldUI.node('status').textWrites;
  old.emit({status:'playing',previewMode:'ar',activeLens:true,faceDetected:true,poseValid:true});assert.equal(oldUI.node('status').textWrites,oldWrites);
  const current=await h.open();h.ui.node('start').click();await until(()=>h.calls.starts===2);
  current.emit({previewMode:'raw-loading',startupStage:'models',width:540,height:960});
  const text=h.ui.node('status').textContent;old.emit({status:'error',previewMode:'none',errorCode:'camera_frame'});
  assert.equal(h.ui.node('status').textContent,text);assert.equal(h.ui.node('canvas').hidden,false);assert.equal(h.ui.node('capture').disabled,true);
  h.ui.node('off').click();await until(()=>h.ui.node('canvas').hidden===true);
  assert.equal(h.calls.stops,1);assert.equal(h.calls.captures,0);assert.equal(h.calls.media,0);
  await h.camera.stop();assert.equal(h.calls.disposes,2);
});
