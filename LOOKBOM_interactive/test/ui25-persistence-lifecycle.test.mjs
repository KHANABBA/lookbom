import test from 'node:test';
import assert from 'node:assert/strict';
import {mountPersistenceNotice} from '../web/persistence-notice.mjs';

test('beforeunload is attached only during pending persistence, rechecks state and is removed on recovery/dispose',()=>{
 let state={pending:false,operation:null,conflict:false},notify,unsubscribed=false;
 const handlers=new Map(),adds=[],removes=[];
 const lifecycle={addEventListener(name,fn){assert.equal(name,'beforeunload');adds.push(fn);handlers.set(name,fn);},removeEventListener(name,fn){assert.equal(name,'beforeunload');removes.push(fn);if(handlers.get(name)===fn)handlers.delete(name);}};
 const root={hidden:true,innerHTML:'',replaceChildren(){this.innerHTML='';},contains:()=>true,addEventListener(){},removeEventListener(){}};
 const store={getPersistenceState:()=>state,subscribePersistence:fn=>{notify=fn;return()=>{unsubscribed=true;};},retryPersistence(){assert.fail('unload is not a save/retry path');}};
 const dispose=mountPersistenceNotice(root,store,{lifecycle});
 assert.equal(handlers.size,0,'ordinary saved pages have no unload blocker');
 state={pending:true,operation:'set',conflict:false};notify();
 assert.equal(handlers.size,1,'pending writes register a lifecycle warning');
 const handler=handlers.get('beforeunload');notify();assert.equal(adds.length,1,'duplicate notices do not add handlers');
 const event={prevented:false,preventDefault(){this.prevented=true;},returnValue:false};handler(event);
 assert.equal(event.prevented,true);assert.ok(event.returnValue,'request browser confirmation with legacy compatibility');
 state={pending:false,operation:null,conflict:false};
 const late={prevented:false,preventDefault(){this.prevented=true;},returnValue:false};handler(late);
 assert.equal(late.prevented,false,'an already queued handler must read the latest pending status');
 notify();assert.equal(handlers.size,0);assert.equal(removes[0],handler);
 state={pending:true,operation:'remove',conflict:true};notify();assert.equal(handlers.size,1);
 dispose();assert.equal(handlers.size,0);assert.equal(unsubscribed,true);
 const afterDispose={prevented:false,preventDefault(){this.prevented=true;},returnValue:false};adds.at(-1)(afterDispose);
 assert.equal(afterDispose.prevented,false,'disposed notices cannot block navigation');
});
