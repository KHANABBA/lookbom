import test from 'node:test';
import assert from 'node:assert/strict';
import {selectedHairValues} from '../web/hair-profile.mjs';
import {handleAPI} from '../worker/api.js';

const origin='https://lookbom.example',env={OPENAI_API_KEY:'synthetic-not-a-live-credential'};
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1cAAAAASUVORK5CYII=','base64');
const webp='UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA';
const blank={texture:'',thickness:'',density:'',damage:'',time:''};let counter=0;
function request(path,hair) {
  const headers={Origin:origin,'Sec-Fetch-Site':'same-origin','oai-authenticated-user-id':`ui21-hair-${++counter}`};
  if(path==='/api/consult')return new Request(origin+path,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({messages:[{role:'user',content:'손질하기 쉬운 머리를 상담하고 싶어요.'}],styleId:'bob',hair})});
  const body=new FormData();body.set('photo',new File([png],'synthetic.png',{type:'image/png'}));body.set('hair',JSON.stringify(hair));
  if(path==='/api/try-on'){body.set('reference',new File([png],'reference.png',{type:'image/png'}));body.set('styleId','bob');}
  return new Request(origin+path,{method:'POST',headers,body});
}
function response(path) {
  if(path==='/api/try-on')return new Response(JSON.stringify({data:[{b64_json:webp}]}));
  const value=path==='/api/consult'?'아직 모질은 기록되지 않았어요. 원하는 길이부터 디자이너와 이야기해 보세요.':JSON.stringify({summary:'머리 길이와 원하는 흐름을 디자이너와 함께 정해 보세요.',observations:['사진은 스타일 상담을 위한 참고 자료입니다.'],recommendations:[{styleId:'bob',reason:'단정한 실루엣을 비교할 수 있어요.',caution:'실제 모질과 시술 가능 범위는 디자이너가 확인해야 합니다.'}],questions:['평소 어느 정도 길이를 원하시나요?'],notice:'사진만으로 실제 모질을 확정할 수 없어요.'});
  return new Response(JSON.stringify({status:'completed',output:[{type:'message',role:'assistant',content:[{type:'output_text',text:value}]}]}));
}

test('unselected and invalid legacy hair values stay unknown; explicit known preferences and aliases survive without mutation',()=>{
  assert.deepEqual(selectedHairValues(blank),{});assert.deepEqual(selectedHairValues(undefined),{});
  const value={texture:'곱슬',thickness:'굵음',density:'',damage:'unsupported',time:'5분 이내',unexpected:'anything'};
  const before=structuredClone(value);assert.deepEqual(selectedHairValues(value),{texture:'곱슬',thickness:'굵은',time:'5분 이내'});assert.deepEqual(value,before);
  for(const thickness of [{toString:'invalid'},[],{},null,42])assert.deepEqual(selectedHairValues({thickness}),{});
});

test('all three API paths accept absent selections and partial known profiles without inventing default hair properties',async()=>{
  for(const path of ['/api/try-on','/api/analyze','/api/consult'])for(const hair of [blank,{}, {...blank,thickness:'가는'}]){
    let calls=0;
    const result=await handleAPI(request(path,hair),env,{fetchImpl:async(url,init)=>{
      calls++;const text=JSON.stringify(JSON.parse(init.body));
      assert.equal(text.includes('texture: 반곱슬'),false);assert.equal(text.includes('time: 10분 이내'),false);
      assert.equal(text.includes('thickness: 가는'),hair.thickness==='가는');
      assert.equal(text.includes('texture: ;'),false);return response(path);
    }});
    assert.equal(result.status,200,`${path}: ${JSON.stringify(await result.clone().json())}`);assert.equal(calls,1);
  }
});

test('unknown nonempty API enums, types and keys remain rejected before any provider call',async()=>{
  for(const path of ['/api/try-on','/api/analyze','/api/consult'])for(const hair of [{texture:'invented'},{thickness:null},{unexpected:''},[]]){
    let calls=0;const result=await handleAPI(request(path,hair),env,{fetchImpl:()=>{calls++;assert.fail('invalid profile must not reach the provider');}});
    assert.equal(result.status,400);assert.equal(calls,0);
  }
});
