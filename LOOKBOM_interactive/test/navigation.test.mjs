import test from 'node:test';
import assert from 'node:assert/strict';
import {signInURL} from '../web/navigation.mjs';

test('mobile and regular sign-in preserve a fixed customer entry without accepting arbitrary redirect destinations',()=>{
  assert.equal(signInURL('/mobile.html'),'/signin-with-chatgpt?return_to=%2Fmobile.html%23customer');
  for(const path of ['/',undefined,'/index.html','https://other.example/','//other.example/','/mobile.html?next=external']){
    assert.equal(signInURL(path),'/signin-with-chatgpt?return_to=%2F%23customer');
  }
});
