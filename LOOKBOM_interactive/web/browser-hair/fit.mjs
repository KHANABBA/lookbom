/**
 * Pure, camera-independent math for the standalone LOOKBOM browser AR lab.
 * A single positive scale preserves the source model's proportions:
 *   screenX = scale * cameraX + tx
 *   screenY = -scale * cameraY + ty
 * Caller supplies screen points in pixels, before any CSS selfie mirroring.
 */

const EPSILON = 1e-12;

function coordinate(point, index, name) {
  return Array.isArray(point) || ArrayBuffer.isView(point) ? point[index] : point?.[name];
}

function invalid(used = 0) {
  return { scale: null, tx: null, ty: null, rmse: null, valid: false, used };
}

function solve(pairs, maxRmse) {
  if (pairs.length < 2) return invalid(pairs.length);
  let totalWeight = 0;
  let meanX = 0;
  let meanY = 0;
  let meanScreenX = 0;
  let meanScreenY = 0;

  for (const point of pairs) {
    totalWeight += point.weight;
    meanX += point.weight * point.x;
    meanY += point.weight * point.y;
    meanScreenX += point.weight * point.screenX;
    meanScreenY += point.weight * point.screenY;
  }
  if (!Number.isFinite(totalWeight) || totalWeight <= 0) return invalid(pairs.length);
  meanX /= totalWeight;
  meanY /= totalWeight;
  meanScreenX /= totalWeight;
  meanScreenY /= totalWeight;

  let numerator = 0;
  let denominator = 0;
  for (const point of pairs) {
    const x = point.x - meanX;
    const y = point.y - meanY;
    numerator += point.weight * (x * (point.screenX - meanScreenX) - y * (point.screenY - meanScreenY));
    denominator += point.weight * (x * x + y * y);
  }
  if (!Number.isFinite(denominator) || denominator <= EPSILON || !Number.isFinite(numerator)) {
    return invalid(pairs.length);
  }

  const scale = numerator / denominator;
  const tx = meanScreenX - scale * meanX;
  const ty = meanScreenY + scale * meanY;
  if (![scale, tx, ty].every(Number.isFinite) || scale <= 0) return invalid(pairs.length);

  let squaredError = 0;
  for (const point of pairs) {
    const dx = scale * point.x + tx - point.screenX;
    const dy = -scale * point.y + ty - point.screenY;
    squaredError += point.weight * (dx * dx + dy * dy);
  }
  const rmse = Math.sqrt(squaredError / totalWeight);
  if (!Number.isFinite(rmse)) return invalid(pairs.length);
  return { scale, tx, ty, rmse, valid: rmse <= maxRmse, used: pairs.length };
}

/**
 * Weighted least-squares uniform scale and translation fit.
 *
 * @param {Array<{x:number,y:number,z?:number}|number[]>} points3d Camera-space anchors.
 * @param {Array<{x:number,y:number}|number[]>} points2d Matching unmirrored pixel anchors.
 * @param {{weights?:number[],trimFraction?:number,maxRmse?:number}} options
 * @returns {{scale:number|null,tx:number|null,ty:number|null,rmse:number|null,valid:boolean,used:number}}
 *
 * Nonfinite coordinates invalidate the fit. Zero-weight pairs are ignored.
 * With >= 6 usable points, trimFraction (0..0.4) can discard the largest initial
 * screen residuals and fit again. `rmse` then describes only the retained pairs;
 * `used` makes that reduction visible. This is fitting, not camera calibration.
 */
export function fitOrthographicAnchors(points3d, points2d, options = {}) {
  if (!Array.isArray(points3d) || !Array.isArray(points2d) || points3d.length !== points2d.length || !options || typeof options !== 'object') {
    return invalid();
  }
  const { weights, trimFraction = 0, maxRmse = Infinity } = options;
  if ((weights !== undefined && (!Array.isArray(weights) || weights.length !== points3d.length)) ||
      !Number.isFinite(trimFraction) || trimFraction < 0 || trimFraction > 0.4 ||
      !(maxRmse === Infinity || (Number.isFinite(maxRmse) && maxRmse >= 0))) {
    return invalid();
  }

  const pairs = [];
  for (let index = 0; index < points3d.length; index++) {
    const weight = weights === undefined ? 1 : weights[index];
    if (!Number.isFinite(weight) || weight < 0) return invalid();
    if (weight === 0) continue;
    const x = coordinate(points3d[index], 0, 'x');
    const y = coordinate(points3d[index], 1, 'y');
    const screenX = coordinate(points2d[index], 0, 'x');
    const screenY = coordinate(points2d[index], 1, 'y');
    const z = coordinate(points3d[index], 2, 'z');
    if (![x, y, screenX, screenY].every(Number.isFinite) || (z !== undefined && !Number.isFinite(z))) return invalid();
    pairs.push({ x, y, screenX, screenY, weight, index });
  }

  const first = solve(pairs, Infinity);
  if (!first.valid || trimFraction === 0 || pairs.length < 6) {
    return first.valid ? { ...first, valid: first.rmse <= maxRmse } : first;
  }
  const retain = Math.max(3, Math.ceil(pairs.length * (1 - trimFraction)));
  if (retain === pairs.length) return { ...first, valid: first.rmse <= maxRmse };
  const retained = pairs.map(point => {
    const dx = first.scale * point.x + first.tx - point.screenX;
    const dy = -first.scale * point.y + first.ty - point.screenY;
    return { point, residual: dx * dx + dy * dy };
  }).sort((a, b) => a.residual - b.residual || a.point.index - b.point.index)
    .slice(0, retain).map(entry => entry.point);
  return solve(retained, maxRmse);
}

/** Apply a column-major homogeneous 4x4 matrix; no axis or mirror conversion. */
export function transformPoint4(matrix, point) {
  if ((!Array.isArray(matrix) && !ArrayBuffer.isView(matrix)) || matrix.length !== 16 || !Array.from(matrix).every(Number.isFinite)) return null;
  const x = coordinate(point, 0, 'x');
  const y = coordinate(point, 1, 'y');
  const z = coordinate(point, 2, 'z');
  if (![x, y, z].every(Number.isFinite)) return null;
  const w = matrix[3] * x + matrix[7] * y + matrix[11] * z + matrix[15];
  if (!Number.isFinite(w) || Math.abs(w) <= EPSILON) return null;
  const transformed = {
    x: (matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12]) / w,
    y: (matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13]) / w,
    z: (matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14]) / w,
  };
  return Object.values(transformed).every(Number.isFinite) ? transformed : null;
}
