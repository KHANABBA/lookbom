import test from 'node:test';
import assert from 'node:assert/strict';
import { handleAPI } from '../worker/api.js';

const url = 'https://lookbom.example/api/ar/config';
const publicToken = 'synthetic-snap-browser-token';
const serverSecret = 'synthetic-openai-server-secret';
const styles = [
  { styleId: 'layered', lensId: '12345678-1234-abCD-1234-1234567890ab', groupId: 'hair_group-1' },
  { styleId: 'bob', lensId: 'lens_BOB_2', groupId: 'hair_group-1' }
];
const env = overrides => ({ LOOKBOM_AR_PROVIDER: 'snap', SNAP_CAMERA_KIT_API_TOKEN: publicToken, SNAP_HAIR_LENSES_JSON: JSON.stringify(styles), OPENAI_API_KEY: serverSecret, PRIVATE_CONTACT_EMAIL: 'private@example.invalid', ...overrides });
const noNetwork = { fetchImpl: () => assert.fail('AR configuration must never call an external service') };
async function get(configuration = {}) {
  const response = await handleAPI(new Request(url), configuration, noNetwork);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  return response.json();
}

test('explicit legacy Snap mode reports its unconfigured state without requiring paid API identity', async () => {
  assert.deepEqual(await get({ LOOKBOM_AR_PROVIDER: 'snap' }), { provider: 'snap', ready: false, status: 'setup_required', sdkVersion: '1.24.1', styles: [], missing: ['apiToken', 'lenses'] });
});

test('default browser AR lists all six implemented matching profiles and needs no provider credential', async () => {
  const configuration = await get();
  assert.equal(configuration.provider, 'lookbom-web-ar');
  assert.equal(configuration.ready, true);
  assert.deepEqual(configuration.styles, ['layered', 'bob', 'parting', 'softbob', 'wave', 'color'].map(styleId => ({ styleId, profileId: styleId })));
  assert.equal(configuration.assetVersion, 'lookbom-hair-6');
  assert.equal(configuration.experimental, true);
  assert.equal(Object.hasOwn(configuration, 'apiToken'), false);
});

test('browser AR never includes stale Snap credentials, server secrets, or external model URL overrides', async () => {
  const configuration = await get(env({ LOOKBOM_AR_PROVIDER: 'lookbom-web-ar', HAIR_MODEL_URL: 'https://untrusted.example/asset' }));
  const encoded = JSON.stringify(configuration);
  for (const value of [publicToken, serverSecret, 'private@example.invalid', 'untrusted.example']) assert.equal(encoded.includes(value), false);
  assert.deepEqual(configuration.styles.map(style => style.styleId), ['layered', 'bob', 'parting', 'softbob', 'wave', 'color']);
});

test('unknown renderer configuration disables AR without echoing the supplied value', async () => {
  const configuration = await get(env({ LOOKBOM_AR_PROVIDER: 'synthetic-private-invalid-provider' }));
  assert.equal(configuration.ready, false);
  assert.deepEqual(configuration.styles, []);
  assert.equal(JSON.stringify(configuration).includes('synthetic-private'), false);
});

test('valid browser configuration exposes only the Snap browser token and approved style IDs', async () => {
  const configuration = await get(env());
  assert.deepEqual(configuration, { provider: 'snap', ready: true, status: 'configured', sdkVersion: '1.24.1', apiToken: publicToken, styles });
  const serialized = JSON.stringify(configuration);
  assert.equal(serialized.includes(serverSecret), false);
  assert.equal(serialized.includes('private@example.invalid'), false);
  assert.equal(serialized.includes('OPENAI'), false);
});

test('partial setup never exposes a token or partial Lens data', async () => {
  const cases = [
    [env({ SNAP_CAMERA_KIT_API_TOKEN: '' }), ['apiToken']],
    [env({ SNAP_CAMERA_KIT_API_TOKEN: '   ' }), ['apiToken']],
    [env({ SNAP_HAIR_LENSES_JSON: '' }), ['lenses']],
    [env({ SNAP_HAIR_LENSES_JSON: '[]' }), ['lenses']]
  ];
  for (const [configuration, missing] of cases) {
    const result = await get(configuration);
    assert.equal(result.ready, false);
    assert.equal(result.status, 'setup_required');
    assert.deepEqual(result.missing, missing);
    assert.deepEqual(result.styles, []);
    assert.equal(Object.hasOwn(result, 'apiToken'), false);
  }
});

test('malformed Lens JSON is rejected without echoing raw configuration', async () => {
  for (const raw of ['not JSON synthetic-private-data', 'null', '{}', JSON.stringify('string'), JSON.stringify([null]), JSON.stringify([[]]), ' '.repeat(33 * 1024) + '[]']) {
    const result = await get(env({ SNAP_HAIR_LENSES_JSON: raw }));
    assert.equal(result.status, 'configuration_invalid');
    assert.equal(result.ready, false);
    assert.deepEqual(result.missing, ['lenses']);
    assert.deepEqual(result.styles, []);
    assert.equal(Object.hasOwn(result, 'apiToken'), false);
    assert.equal(JSON.stringify(result).includes('synthetic-private-data'), false);
    assert.equal(JSON.stringify(result).includes(publicToken), false);
  }
});

test('Lens configuration rejects extra fields, unknown categories, duplicates and more than twelve entries', async () => {
  const cases = [
    [{ ...styles[0], url: 'https://untrusted.example/effect' }],
    [{ ...styles[0], styleId: 'unknown' }],
    [{ ...styles[0], styleId: '__proto__' }],
    [{ styleId: 'bob', lensId: 'valid' }],
    [styles[0], { ...styles[0], lensId: 'different' }],
    Array.from({ length: 13 }, () => styles[0])
  ];
  for (const entries of cases) {
    const result = await get(env({ SNAP_HAIR_LENSES_JSON: JSON.stringify(entries) }));
    assert.equal(result.status, 'configuration_invalid');
    assert.deepEqual(result.missing, ['lenses']);
    assert.deepEqual(result.styles, []);
    assert.equal(Object.hasOwn(result, 'apiToken'), false);
  }
});

test('Lens and group identifiers accept bounded alphanumeric UUID-style IDs but reject URLs and control characters', async () => {
  for (const field of ['lensId', 'groupId']) {
    for (const invalid of ['', 'x'.repeat(161), 'has space', '../path', 'https://example.invalid/id', 'line\nbreak', 123]) {
      const result = await get(env({ SNAP_HAIR_LENSES_JSON: JSON.stringify([{ ...styles[0], [field]: invalid }]) }));
      assert.equal(result.status, 'configuration_invalid');
      assert.deepEqual(result.missing, ['lenses']);
    }
  }
  const boundary = { styleId: 'color', lensId: 'A'.repeat(160), groupId: '_-Abc123' };
  assert.deepEqual((await get(env({ SNAP_HAIR_LENSES_JSON: JSON.stringify([boundary]) }))).styles, [boundary]);
});

test('Snap token validation enforces only a size bound and no CR/LF, without inventing a key format', async () => {
  for (const invalid of ['x'.repeat(16 * 1024 + 1), 'token\nvalue', 'token\rvalue', 123, {}]) {
    const result = await get(env({ SNAP_CAMERA_KIT_API_TOKEN: invalid }));
    assert.equal(result.status, 'configuration_invalid');
    assert.equal(result.ready, false);
    assert.deepEqual(result.missing, ['apiToken']);
    assert.equal(Object.hasOwn(result, 'apiToken'), false);
  }
  for (const token of ['x', 'opaque+browser/token=with.punctuation', 'x'.repeat(16 * 1024)]) {
    const result = await get(env({ SNAP_CAMERA_KIT_API_TOKEN: token }));
    assert.equal(result.status, 'configured');
    assert.equal(result.apiToken, token);
  }
});

test('invalid token plus missing Lenses reports names only and never server secrets', async () => {
  const result = await get(env({ SNAP_CAMERA_KIT_API_TOKEN: 'invalid\ntoken', SNAP_HAIR_LENSES_JSON: undefined }));
  assert.equal(result.status, 'configuration_invalid');
  assert.deepEqual(result.missing, ['apiToken', 'lenses']);
  assert.deepEqual(Object.keys(result).sort(), ['missing', 'provider', 'ready', 'sdkVersion', 'status', 'styles']);
  assert.equal(JSON.stringify(result).includes(serverSecret), false);
  assert.equal(JSON.stringify(result).includes('invalid'), true); // status name only
  assert.equal(JSON.stringify(result).includes('invalid\\ntoken'), false);
});

test('AR configuration is GET-only and cannot accidentally trigger an AI or SDK request', async () => {
  for (const method of ['POST', 'PUT', 'HEAD', 'OPTIONS']) {
    const response = await handleAPI(new Request(url, { method }), env(), noNetwork);
    assert.equal(response.status, 405);
    assert.equal(response.headers.get('allow'), 'GET');
    const result = await response.json();
    assert.equal(result.error.code, 'method_not_allowed');
    assert.equal(JSON.stringify(result).includes(publicToken), false);
  }
});
