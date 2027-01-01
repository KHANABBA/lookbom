import test from 'node:test';
import assert from 'node:assert/strict';
import {persistenceNoticeView,persistenceToastMessage,mountPersistenceNotice} from '../web/persistence-notice.mjs';

test('pending persistence changes only classified success messages and offers explicit overwrite/removal wording',()=>{
 const state={pending:true,operation:'set',conflict:false};
 const warning=persistenceNoticeView(state);
 assert.equal(warning.hidden,false);assert.match(warning.message,/창을 닫|새로고침/);
 assert.doesNotMatch(persistenceToastMessage('시술 기록을 저장했어요.',{kind:'success'},state),/시술 기록을 저장했어요/);
 assert.equal(persistenceToastMessage('방문 날짜를 확인해 주세요.',{},state),'방문 날짜를 확인해 주세요.');
 assert.equal(persistenceToastMessage('파일을 내려받았어요.',{kind:'download'},state),'파일을 내려받았어요.');
 assert.match(persistenceNoticeView({...state,conflict:true}).button,/덮어쓰기/);
 assert.match(persistenceNoticeView({...state,operation:'remove',conflict:true}).message,/다른 탭.*기기에서 지워/);
 assert.equal(persistenceNoticeView({pending:false}).hidden,true);
});

test('notice retry owns only its host and persistence subscription, with no form render/focus or normal-state notifications',()=>{
 let state={pending:true,operation:'set',conflict:true},listener,click,off=false,removed=false;
 const calls=[],recovered=[];
 const input={value:'작성 중',selectionStart:2},workspace={innerHTML:'unchanged',input};
 const root={hidden:true,innerHTML:'',contains:x=>x===button,replaceChildren(){this.innerHTML='';},addEventListener:(type,fn)=>{assert.equal(type,'click');click=fn;},removeEventListener:(type,fn)=>{assert.equal(fn,click);removed=true;}};
 const button={closest:selector=>selector==='[data-persistence-retry]'?button:null};
 const store={getPersistenceState:()=>state,subscribePersistence:fn=>{listener=fn;return()=>{off=true;};},retryPersistence:options=>{calls.push(options);state={pending:false,operation:null,conflict:false};listener();},subscribe(){assert.fail('notice must not subscribe to business state');},setState(){assert.fail('notice must not edit business state');}};
 const dispose=mountPersistenceNotice(root,store,{onRecovered:text=>recovered.push(text)});
 assert.equal(root.hidden,false);assert.match(root.innerHTML,/덮어쓰기/);
 click({target:button});assert.deepEqual(calls,[{overwrite:true}]);assert.equal(root.hidden,true);
 assert.equal(workspace.innerHTML,'unchanged');assert.equal(workspace.input,input);assert.equal(input.value,'작성 중');assert.equal(input.selectionStart,2);
 assert.equal(recovered.length,1);assert.match(recovered[0],/저장했어요/);
 dispose();assert.equal(off,true);assert.equal(removed,true);
});
