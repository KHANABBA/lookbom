import test from 'node:test';
import assert from 'node:assert/strict';
import { fitOrthographicAnchors, transformPoint4 } from '../web/browser-hair/fit.mjs';

const close = (actual, expected, tolerance = 1e-9) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} != ${expected}`);
const anchors = [[-3, 2, 0], [3, 2, 0], [0, -2, 1], [-2, -1, -1], [2, -1, -1], [0, 3, 0], [-1, 0, 1], [1, 0, 1]];
const project = (point, scale = 25, tx = 320, ty = 240) => [scale * point[0] + tx, -scale * point[1] + ty];

test('recovers positive uniform scale and translation in pixel coordinates', () => {
  const fit = fitOrthographicAnchors(anchors, anchors.map(point => project(point)));
  assert.equal(fit.valid, true);
  assert.equal(fit.used, anchors.length);
  close(fit.scale, 25);
  close(fit.tx, 320);
  close(fit.ty, 240);
  close(fit.rmse, 0);
});

test('fits object points and preserves one scale for both axes', () => {
  const points = [{ x: -1, y: 1, z: -20 }, { x: 1, y: 1, z: -20 }, { x: 0, y: -1, z: -22 }];
  const fit = fitOrthographicAnchors(points, [{ x: 40, y: 30 }, { x: 60, y: 30 }, { x: 50, y: 50 }]);
  assert.equal(fit.valid, true);
  close(fit.scale, 10);
  close(fit.tx, 50);
  close(fit.ty, 40);
});

test('zero-weight measurements do not distort the fit', () => {
  const pixels = anchors.map(point => project(point));
  pixels[0] = [9000, -9000];
  const fit = fitOrthographicAnchors(anchors, pixels, { weights: [0, 1, 1, 1, 1, 1, 1, 1] });
  assert.equal(fit.valid, true);
  assert.equal(fit.used, 7);
  close(fit.scale, 25);
  close(fit.tx, 320);
  close(fit.ty, 240);
});

test('optional residual trimming removes one large outlier without anisotropic stretching', () => {
  const pixels = anchors.map(point => project(point));
  pixels[7] = [pixels[7][0] + 200, pixels[7][1] - 180];
  const plain = fitOrthographicAnchors(anchors, pixels);
  const robust = fitOrthographicAnchors(anchors, pixels, { trimFraction: 0.125 });
  assert.ok(plain.rmse > 10);
  assert.equal(robust.valid, true);
  assert.equal(robust.used, 7);
  close(robust.scale, 25);
  close(robust.tx, 320);
  close(robust.ty, 240);
  close(robust.rmse, 0);
});

test('reports unacceptably large error through maxRmse rather than claiming a valid fit', () => {
  const pixels = anchors.map(point => project(point));
  pixels[0][0] += 8;
  const fit = fitOrthographicAnchors(anchors, pixels, { maxRmse: 0.5 });
  assert.equal(fit.valid, false);
  assert.ok(fit.rmse > 0.5);
  assert.equal(fit.used, anchors.length);
});

test('rejects degenerate, reflected, mismatched and nonfinite input', () => {
  assert.equal(fitOrthographicAnchors([[1, 1, 0], [1, 1, 2]], [[10, 10], [20, 20]]).valid, false);
  assert.equal(fitOrthographicAnchors(anchors, anchors.map(point => project(point, -25))).valid, false);
  assert.equal(fitOrthographicAnchors(anchors, []).valid, false);
  assert.equal(fitOrthographicAnchors([[0, NaN, 0], [1, 1, 0]], [[0, 0], [1, 1]]).valid, false);
  assert.equal(fitOrthographicAnchors([[0, 0, Infinity], [1, 1, 0]], [[0, 0], [1, 1]]).valid, false);
  assert.equal(fitOrthographicAnchors(anchors, anchors.map(point => project(point)), { weights: Array(8).fill(-1) }).valid, false);
  assert.equal(fitOrthographicAnchors(anchors, anchors.map(point => project(point)), { weights: Array(8).fill(null) }).valid, false);
  assert.equal(fitOrthographicAnchors(anchors, anchors.map(point => project(point)), { trimFraction: 0.8 }).valid, false);
});

test('column-major homogeneous transform handles translation and rotation', () => {
  const matrix = [0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, 10, 20, -30, 1];
  assert.deepEqual(transformPoint4(matrix, [2, 3, 4]), { x: 7, y: 22, z: -26 });
  assert.deepEqual(transformPoint4(new Float32Array(matrix), { x: 2, y: 3, z: 4 }), { x: 7, y: 22, z: -26 });
});

test('homogeneous transform divides by w and rejects invalid or singular w', () => {
  const matrix = [2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 2];
  assert.deepEqual(transformPoint4(matrix, [2, 3, 4]), { x: 2, y: 3, z: 4 });
  matrix[15] = 0;
  assert.equal(transformPoint4(matrix, [2, 3, 4]), null);
  assert.equal(transformPoint4(Array(16).fill(NaN), [2, 3, 4]), null);
  assert.equal(transformPoint4([1], [2, 3, 4]), null);
});
