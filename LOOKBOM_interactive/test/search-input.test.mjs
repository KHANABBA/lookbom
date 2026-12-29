import test from 'node:test';
import assert from 'node:assert/strict';
import { createSearchInputController } from '../web/search-input.mjs';

function clock(){
  let now=0,next=0;const pending=new Map(),history=new Map(),cleared=[];
  const timers={setTimeout(callback,delay){const id=next++;pending.set(id,{callback,due:now+delay});history.set(id,callback);return id;},clearTimeout(id){cleared.push(id);pending.delete(id);}};
  function advance(ms){now+=ms;for(const [id,task] of [...pending].sort((a,b)=>a[1].due-b[1].due))if(task.due<=now&&pending.has(id)){pending.delete(id);task.callback();}}
  return {timers,advance,pending,history,cleared};
}
function fixture(){const time=clock(),queries=[],results=[],controller=createSearchInputController({onQuery:q=>queries.push(q),onResults:q=>results.push(q),timers:time.timers});return {...time,queries,results,controller};}

test('committed text updates state immediately, while only the latest query updates results after debounce',()=>{
  const f=fixture();f.controller.input('b');f.advance(100);f.controller.input('bo');
  assert.deepEqual(f.queries,['b','bo']);f.advance(179);assert.deepEqual(f.results,[]);f.advance(1);assert.deepEqual(f.results,['bo']);
  f.controller.input('bo');f.advance(500);assert.deepEqual(f.queries,['b','bo']);assert.deepEqual(f.results,['bo']);
});

test('Korean composition never fires callbacks until committed, and the final duplicate input fires once',()=>{
  const f=fixture(),input={value:'ㄱ',selectionStart:1};
  f.controller.compositionstart();f.controller.input({target:input,isComposing:true});f.advance(500);
  input.value='기';f.controller.input({target:input,isComposing:false});f.advance(500);
  assert.deepEqual(f.queries,[]);assert.deepEqual(f.results,[]);
  input.value='김';f.controller.compositionend({target:input});f.controller.input({target:input,isComposing:false});
  assert.deepEqual(f.queries,['김']);f.advance(180);assert.deepEqual(f.results,['김']);
  assert.equal(input.value,'김');assert.equal(input.selectionStart,1);assert.deepEqual(Object.keys(input),['value','selectionStart']);
});

test('starting composition cancels a pending result and unchanged final text can reschedule it without a duplicate state update',()=>{
  const f=fixture();f.controller.input('김');f.advance(50);f.controller.compositionstart();f.advance(1000);
  assert.deepEqual(f.results,[]);f.controller.compositionend('김');f.advance(180);
  assert.deepEqual(f.queries,['김']);assert.deepEqual(f.results,['김']);assert.ok(f.cleared.includes(0));
});

test('cancelled stale timer callbacks cannot overwrite newer results',()=>{
  const f=fixture();f.controller.input('old');const old=f.history.get(0);f.controller.input('new');old();
  assert.deepEqual(f.results,[]);f.advance(180);assert.deepEqual(f.results,['new']);old();assert.deepEqual(f.results,['new']);
});

test('dispose clears even timer id zero, is idempotent and makes captured callbacks and future events inert',()=>{
  const f=fixture();f.controller.input('김');const old=f.history.get(0);f.controller.dispose();f.controller.dispose();
  assert.deepEqual(f.cleared,[0]);assert.equal(f.pending.size,0);old();f.advance(1000);
  f.controller.compositionstart();f.controller.input('new');f.controller.compositionend('new');
  assert.deepEqual(f.queries,['김']);assert.deepEqual(f.results,[]);
});

test('an isComposing input without lifecycle events cancels work but does not trap the next committed input',()=>{
  const f=fixture();f.controller.input('old');f.controller.input({target:{value:'ㄱ'},isComposing:true});f.advance(500);
  assert.deepEqual(f.results,[]);f.controller.input({target:{value:'김'},isComposing:false});f.advance(180);
  assert.deepEqual(f.queries,['old','김']);assert.deepEqual(f.results,['김']);
});

test('clearing search is a real query and results update; invalid events are ignored',()=>{
  const f=fixture();f.controller.input({currentTarget:{value:'김'},target:{value:'wrong'}});f.advance(180);
  assert.equal(f.controller.input({}),false);assert.equal(f.controller.input(42),false);
  f.controller.input('');f.advance(180);f.controller.input('');f.advance(500);
  assert.deepEqual(f.queries,['김','']);assert.deepEqual(f.results,['김','']);
});

test('synchronously reentrant state changes keep the newest query scheduled',()=>{
  const time=clock(),queries=[],results=[];let controller;
  controller=createSearchInputController({timers:time.timers,onQuery(query){queries.push(query);if(query==='a')controller.input('b');},onResults:query=>results.push(query)});
  controller.input('a');time.advance(180);assert.deepEqual(queries,['a','b']);assert.deepEqual(results,['b']);
});

test('invalid controller options are rejected without scheduling work',()=>{
  for(const options of [{},{onQuery(){},onResults(){},delay:-1},{onQuery(){},onResults(){},delay:NaN},{onQuery(){},onResults(){},timers:{}}])assert.throws(()=>createSearchInputController(options),/invalid_search_input_options/);
});
