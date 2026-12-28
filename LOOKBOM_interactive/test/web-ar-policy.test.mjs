import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { contentSecurityPolicy } from '../security.mjs';

test('published import map is pinned and its exact bytes are allowed by the page policy', async () => {
  const html = await readFile(new URL('../web/index.html', import.meta.url), 'utf8');
  const body = html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1];
  const map = JSON.parse(body);
  assert.equal(map.imports.three, 'https://cdn.jsdelivr.net/npm/three@0.188.0/build/three.module.js');
  const csp = contentSecurityPolicy(html);
  assert.ok(csp.includes("'sha256-" + createHash('sha256').update(body).digest('base64') + "'"));
  assert.ok(csp.includes("'wasm-unsafe-eval'"));
  assert.equal(csp.includes("'unsafe-eval'"), false);
  assert.equal(/(?:^|\s)https:\/\/\*(?:[;\s]|$)/.test(csp), false);
  assert.ok(csp.includes('https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/'));
  assert.ok(csp.includes('https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/1/'));
});

test('a missing or duplicate import map cannot silently produce a deployable policy', () => {
  assert.throws(() => contentSecurityPolicy('<html></html>'));
  const map = '<script type="importmap">{}</script>';
  assert.throws(() => contentSecurityPolicy(map + map));
});
