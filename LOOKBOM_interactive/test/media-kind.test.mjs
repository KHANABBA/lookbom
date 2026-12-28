import test from 'node:test';
import assert from 'node:assert/strict';
import {isRealtimeHair} from '../web/media-kind.mjs';

test('both live engines and legacy captures retain camera labels; server edits and source-only photos do not',()=>{
  for(const record of [{provider:'lookbom-web-ar'},{provider:'snap'},{model:'LOOKBOM WebAR'},{model:'Snap Camera Kit AR'}])assert.equal(isRealtimeHair(record),true);
  for(const record of [null,{}, {provider:'user-photo'}, {model:'OpenAI'}, {provider:'OpenAI',model:'LOOKBOM WebAR'}])assert.equal(isRealtimeHair(record),false);
});
