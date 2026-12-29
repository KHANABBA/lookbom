// On-device segmentation plus conservative local-background reconstruction.
// This is not generative inpainting and cannot recover a never-seen surface.
import { createObservedBackgroundCache } from './cleanup-temporal.mjs';
export const CLEANUP_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/1/selfie_multiclass_256x256.tflite';
export const CLEANUP_LABELS = Object.freeze([
  'background',
  'hair',
  'body-skin',
  'face-skin',
  'clothes',
  'others',
]);
const fail = (code) => Object.assign(new Error(code), { code });
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const smooth = (low, high, value) => {
  const t = clamp((value - low) / (high - low), 0, 1);
  return t * t * (3 - 2 * t);
};
function validateSize(width, height) {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    width > 8192 ||
    height > 8192
  )
    throw fail('invalid_dimensions');
}

/** Copy callback-owned mask data, with normalized bilinear resampling if needed. */
export function copyConfidenceMask(mask, width, height) {
  validateSize(width, height);
  if (
    !Number.isInteger(mask?.width) ||
    !Number.isInteger(mask?.height) ||
    mask.width < 1 ||
    mask.height < 1 ||
    mask.width > 8192 ||
    mask.height > 8192
  )
    throw fail('cleanup_masks_invalid');
  const source = mask.getAsFloat32Array?.();
  if (!(source instanceof Float32Array) || source.length !== mask.width * mask.height)
    throw fail('cleanup_masks_invalid');
  if (mask.width === width && mask.height === height) return new Float32Array(source);
  const result = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    const sy = clamp(((y + 0.5) * mask.height) / height - 0.5, 0, mask.height - 1),
      y0 = Math.floor(sy),
      y1 = Math.min(mask.height - 1, y0 + 1),
      fy = sy - y0;
    for (let x = 0; x < width; x++) {
      const sx = clamp(((x + 0.5) * mask.width) / width - 0.5, 0, mask.width - 1),
        x0 = Math.floor(sx),
        x1 = Math.min(mask.width - 1, x0 + 1),
        fx = sx - x0;
      const top = source[y0 * mask.width + x0] * (1 - fx) + source[y0 * mask.width + x1] * fx;
      const bottom = source[y1 * mask.width + x0] * (1 - fx) + source[y1 * mask.width + x1] * fx;
      result[y * width + x] = top * (1 - fy) + bottom * fy;
    }
  }
  return result;
}

/** Pixel bounds in the unmirrored source. All landmark data stays in memory. */
export function protectedFaceBox(landmarks, width, height) {
  if (!Array.isArray(landmarks) || landmarks.length < 3) return null;
  const points = landmarks.filter(
    (point) =>
      Number.isFinite(point?.x) &&
      Number.isFinite(point?.y) &&
      point.x >= 0 &&
      point.x <= 1 &&
      point.y >= 0 &&
      point.y <= 1,
  );
  if (points.length < 3) return null;
  const xs = points.map((point) => point.x),
    ys = points.map((point) => point.y);
  const left = Math.min(...xs),
    right = Math.max(...xs),
    top = Math.min(...ys),
    bottom = Math.max(...ys);
  if (right - left < 0.03 || bottom - top < 0.03) return null;
  const margin = Math.max(1, Math.min(width, height) * 0.015);
  return {
    left: clamp(Math.floor(left * width - margin), 0, width),
    top: clamp(Math.floor(top * height - margin), 0, height),
    right: clamp(Math.ceil(right * width + margin), 0, width),
    bottom: clamp(Math.ceil(bottom * height + margin), 0, height),
  };
}

/** Pure, bounded reconstruction. Only hair pixels near confident background change. */
export function reconstructHair({
  rgba,
  width,
  height,
  confidenceMasks,
  faceBox,
  maxDistance = Math.max(8, Math.round(Math.min(width, height) * 0.1)),
  backgroundFill = true,
}) {
  validateSize(width, height);
  const count = width * height;
  if (
    !(rgba instanceof Uint8ClampedArray) ||
    rgba.length !== count * 4 ||
    !Array.isArray(confidenceMasks) ||
    confidenceMasks.length !== 6 ||
    confidenceMasks.some((mask) => !(mask instanceof Float32Array) || mask.length !== count)
  )
    throw fail('invalid_segmentation_input');
  if (!Number.isInteger(maxDistance) || maxDistance < 1 || maxDistance > 64)
    throw fail('invalid_fill_distance');
  const output = new Uint8ClampedArray(rgba),
    alpha = new Uint8ClampedArray(count),
    writable = new Uint8Array(count);
  if (
    !faceBox ||
    !['left', 'right', 'top', 'bottom'].every((key) => Number.isFinite(faceBox[key])) ||
    faceBox.left >= faceBox.right ||
    faceBox.top >= faceBox.bottom
  )
    return {
      rgba: output,
      alpha,
      writable,
      stats: {
        hairPixels: 0,
        filledPixels: 0,
        unresolvedHairPixels: 0,
        protectedPixels: count,
        backgroundSeedPixels: 0,
        reachableHairPixels: 0,
        barrierPixels: count,
        transitionPixels: 0,
        bodyOcclusionPreservedPixels: 0,
        softEdgeHairPixels: 0,
        nearHairExpansionPixels: 0,
        multiDonorFilledPixels: 0,
        spatialDonorSamples: 0,
        reason: 'face_not_found',
      },
    };
  const nearest = new Int32Array(count);
  nearest.fill(-1);
  const distances = new Uint16Array(count),
    queue = new Int32Array(count),
    barriers = new Uint8Array(count),
    hardProtected = new Uint8Array(count),
    hair = new Uint8Array(count),
    hairAnchor = new Uint8Array(count),
    bodyProtected = new Uint8Array(count),
    softEdge = new Uint8Array(count),
    expanded = new Uint8Array(count);
  let queueStart = 0,
    queueEnd = 0,
    hairPixels = 0,
    protectedCount = 0,
    barrierCount = 0,
    transitionPixels = 0,
    bodyOcclusionPreservedPixels = 0,
    softEdgeHairPixels = 0,
    nearHairExpansionPixels = 0;
  // Under a long lock there may be a shoulder or a shirt, not background. Keep
  // the observed body span (and a margin) below the chin; do not cut grey holes
  // into a torso simply because a background donor exists outside the person.
  const bodyRows = Array.from({ length: height }, () => ({ left: width, right: -1, samples: 0 }));
  for (let y = Math.max(0, Math.floor(faceBox.bottom) - 2); y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = y * width + x,
        body = Math.max(confidenceMasks[2][i], confidenceMasks[4][i]);
      if (
        Number.isFinite(body) &&
        body >= 0.5 &&
        body > confidenceMasks[0][i] &&
        body > confidenceMasks[1][i]
      ) {
        bodyRows[y].left = Math.min(bodyRows[y].left, x);
        bodyRows[y].right = Math.max(bodyRows[y].right, x);
        bodyRows[y].samples++;
      }
    }
  const bodyBounds = bodyRows.map((row, y) => {
    let left = width,
      right = -1,
      samples = 0;
    for (let ny = Math.max(0, y - 2); ny <= Math.min(height - 1, y + 2); ny++) {
      const near = bodyRows[ny];
      left = Math.min(left, near.left);
      right = Math.max(right, near.right);
      samples += near.samples;
    }
    const margin = Math.max(2, Math.round((faceBox.right - faceBox.left) * 0.12));
    return samples >= 3 ? { left: left - margin, right: right + margin } : null;
  });
  for (let index = 0; index < count; index++) {
    const x = index % width,
      y = Math.floor(index / width);
    let valid = true;
    for (let category = 0; category < 6; category++) {
      const value = confidenceMasks[category][index];
      if (!Number.isFinite(value) || value < 0 || value > 1) {
        valid = false;
        break;
      }
    }
    const backgroundConfidence = confidenceMasks[0][index],
      hairConfidence = confidenceMasks[1][index];
    const protectedConfidence = Math.max(
      confidenceMasks[2][index],
      confidenceMasks[3][index],
      confidenceMasks[4][index],
      confidenceMasks[5][index],
    );
    const protectedSum =
      confidenceMasks[2][index] +
      confidenceMasks[3][index] +
      confidenceMasks[4][index] +
      confidenceMasks[5][index];
    const insideFace =
      x >= faceBox.left && x < faceBox.right && y >= faceBox.top && y < faceBox.bottom;
    if (
      !valid ||
      insideFace ||
      Math.max(confidenceMasks[2][index], confidenceMasks[3][index], confidenceMasks[4][index]) >=
        0.18
    )
      hardProtected[index] = 1;
    // Eligibility and traversal are deliberately different. A soft model boundary
    // may carry 0.2 accessories/skin probability; it must remain unedited, but it
    // must not form an impermeable ring isolating all confidently classified hair.
    const barrier =
      !valid ||
      insideFace ||
      (protectedConfidence >= 0.55 &&
        protectedConfidence > hairConfidence &&
        protectedConfidence > backgroundConfidence) ||
      (protectedSum >= 0.7 && hairConfidence < 0.2 && backgroundConfidence < 0.2);
    if (barrier) {
      barriers[index] = 1;
      barrierCount++;
    }
    const protectedPixel = !valid || insideFace || protectedConfidence >= 0.18;
    if (protectedPixel) protectedCount++;
    const clearHair = hairConfidence >= 0.72 && hairConfidence - backgroundConfidence > 0.4;
    const upperSoftEdge =
      y < faceBox.top &&
      hairConfidence >= 0.52 &&
      hairConfidence - backgroundConfidence > 0.1 &&
      protectedConfidence < 0.08;
    if (!protectedPixel && (clearHair || upperSoftEdge)) {
      hair[index] = 1;
      hairPixels++;
      if (clearHair) hairAnchor[index] = 1;
      if (upperSoftEdge && !clearHair) {
        softEdge[index] = 1;
        softEdgeHairPixels++;
      }
      const body = bodyBounds[y];
      if (y >= faceBox.bottom && (!body || (x >= body.left && x <= body.right))) {
        bodyProtected[index] = 1;
        bodyOcclusionPreservedPixels++;
      } else writable[index] = 1;
    }
    if (
      !barrier &&
      valid &&
      backgroundConfidence >= 0.92 &&
      hairConfidence <= 0.04 &&
      protectedConfidence <= 0.04
    ) {
      nearest[index] = index;
      queue[queueEnd++] = index;
    } else if (!barrier && !hair[index]) transitionPixels++;
  }
  const backgroundSeedPixels = queueEnd;
  // Close tiny classification cracks and include only a three-pixel border tied
  // to confirmed hair above the chin. A thin wisp is sometimes labelled "others";
  // leaving that closed ring untouched after clearing its interior creates an
  // artificial black loop. This bounded head-only expansion cannot reach a distant
  // accessory and never overrides face, skin, clothes, or the torso protection.
  const morphRadius = 3,
    morphDistance = new Uint8Array(count),
    morphQueue = new Int32Array(count);
  morphDistance.fill(255);
  const faceWidth = faceBox.right - faceBox.left,
    faceHeight = faceBox.bottom - faceBox.top;
  const headLeft = Math.max(0, faceBox.left - faceWidth * 0.7),
    headRight = Math.min(width, faceBox.right + faceWidth * 0.7),
    headTop = Math.max(0, faceBox.top - faceHeight * 0.65);
  const headContext = (x, y) =>
    x >= headLeft && x < headRight && y >= headTop && y < faceBox.bottom;
  let morphStart = 0,
    morphEnd = 0;
  for (let i = 0; i < count; i++)
    if (hairAnchor[i] && headContext(i % width, Math.floor(i / width))) {
      morphDistance[i] = 0;
      morphQueue[morphEnd++] = i;
    }
  while (morphStart < morphEnd) {
    const current = morphQueue[morphStart++],
      x = current % width,
      y = Math.floor(current / width);
    if (morphDistance[current] >= morphRadius) continue;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (
          (!dx && !dy) ||
          x + dx < 0 ||
          x + dx >= width ||
          y + dy < 0 ||
          y + dy >= height ||
          !headContext(x + dx, y + dy)
        )
          continue;
        const next = (y + dy) * width + x + dx;
        if (morphDistance[next] !== 255 || hardProtected[next]) continue;
        morphDistance[next] = morphDistance[current] + 1;
        morphQueue[morphEnd++] = next;
        if (
          !hair[next] &&
          (confidenceMasks[1][next] >= 0.03 ||
            confidenceMasks[5][next] >= 0.1 ||
            confidenceMasks[0][next] < 0.95)
        ) {
          hair[next] = 1;
          writable[next] = 1;
          expanded[next] = 1;
          hairPixels++;
          nearHairExpansionPixels++;
          if (confidenceMasks[5][next] >= 0.18) protectedCount--;
          if (barriers[next]) {
            barriers[next] = 0;
            barrierCount--;
          }
        }
      }
  }
  // Production only needs eligibility/protection for observed temporal pixels.
  // Do not run a background distance field or sample spatial donors in that mode.
  if (backgroundFill === false)
    return {
      rgba: output,
      alpha,
      writable,
      stats: {
        hairPixels,
        filledPixels: 0,
        unresolvedHairPixels: hairPixels,
        protectedPixels: protectedCount,
        backgroundSeedPixels,
        reachableHairPixels: 0,
        barrierPixels: barrierCount,
        transitionPixels,
        bodyOcclusionPreservedPixels,
        softEdgeHairPixels,
        nearHairExpansionPixels,
        multiDonorFilledPixels: 0,
        spatialDonorSamples: 0,
      },
    };
  // Four-neighbour distances cap the support region. Never cross confident skin,
  // clothing, accessories, or the protected face rectangle. Uncertain transition
  // pixels can carry the distance field, but are never edited by that fact alone.
  while (queueStart < queueEnd) {
    const current = queue[queueStart++];
    if (distances[current] >= maxDistance) continue;
    const x = current % width;
    const neighbours = [
      x > 0 ? current - 1 : -1,
      x < width - 1 ? current + 1 : -1,
      current - width,
      current + width,
    ];
    for (const next of neighbours) {
      if (next < 0 || next >= count || nearest[next] !== -1 || barriers[next]) continue;
      nearest[next] = nearest[current];
      distances[next] = distances[current] + 1;
      queue[queueEnd++] = next;
    }
  }
  let filledPixels = 0,
    unresolvedHairPixels = 0,
    reachableHairPixels = 0,
    multiDonorFilledPixels = 0,
    spatialDonorSamples = 0;
  for (let index = 0; index < count; index++) {
    if (!hair[index]) continue;
    if (bodyProtected[index]) {
      unresolvedHairPixels++;
      continue;
    }
    const origin = nearest[index];
    if (origin < 0 || distances[index] >= maxDistance) {
      unresolvedHairPixels++;
      continue;
    }
    reachableHairPixels++;
    const protectedConfidence = Math.max(
      confidenceMasks[2][index],
      confidenceMasks[3][index],
      confidenceMasks[4][index],
      expanded[index] ? 0 : confidenceMasks[5][index],
    );
    const edge = 1 - smooth(Math.max(1, maxDistance - 3), maxDistance, distances[index]);
    const confidenceAlpha = expanded[index]
      ? 1
      : softEdge[index]
        ? smooth(0.5, 0.76, confidenceMasks[1][index])
        : smooth(0.7, 0.86, confidenceMasks[1][index]);
    alpha[index] = Math.round(
      255 * confidenceAlpha * (1 - smooth(0.06, 0.18, protectedConfidence)) * edge,
    );
    if (!alpha[index]) {
      unresolvedHairPixels++;
      continue;
    }
    // Blend a bounded 3x3 set of directly observed background donors instead of
    // stretching one donor into a stripe. Never borrow a protected/hair pixel or
    // blend across a strong background colour edge. This adds no invented surface.
    const ox = origin % width,
      oy = Math.floor(origin / width),
      op = origin * 4;
    let red = 0,
      green = 0,
      blue = 0,
      weight = 0,
      samples = 0;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const x = ox + dx,
          y = oy + dy;
        if (x < 0 || x >= width || y < 0 || y >= height) continue;
        const donor = y * width + x,
          p = donor * 4;
        if (
          nearest[donor] !== donor ||
          Math.max(
            Math.abs(rgba[p] - rgba[op]),
            Math.abs(rgba[p + 1] - rgba[op + 1]),
            Math.abs(rgba[p + 2] - rgba[op + 2]),
          ) > 28
        )
          continue;
        const w = !dx && !dy ? 4 : !dx || !dy ? 2 : 1;
        red += rgba[p] * w;
        green += rgba[p + 1] * w;
        blue += rgba[p + 2] * w;
        weight += w;
        samples++;
      }
    output[index * 4] = Math.round(red / weight);
    output[index * 4 + 1] = Math.round(green / weight);
    output[index * 4 + 2] = Math.round(blue / weight);
    spatialDonorSamples += samples;
    if (samples > 1) multiDonorFilledPixels++;
    filledPixels++;
  }
  return {
    rgba: output,
    alpha,
    writable,
    stats: {
      hairPixels,
      filledPixels,
      unresolvedHairPixels,
      protectedPixels: protectedCount,
      backgroundSeedPixels,
      reachableHairPixels,
      barrierPixels: barrierCount,
      transitionPixels,
      bodyOcclusionPreservedPixels,
      softEdgeHairPixels,
      nearHairExpansionPixels,
      multiDonorFilledPixels,
      spatialDonorSamples,
    },
  };
}

/** Smooth the low-resolution matte while keeping protected source cells exact. */
export function upsampleHairPatch(
  cleaned,
  width,
  height,
  targetWidth,
  targetHeight,
  target = new Uint8ClampedArray(targetWidth * targetHeight * 4),
) {
  validateSize(width, height);
  validateSize(targetWidth, targetHeight);
  if (
    !(target instanceof Uint8ClampedArray) ||
    target.length !== targetWidth * targetHeight * 4 ||
    cleaned.rgba?.length !== width * height * 4 ||
    cleaned.alpha?.length !== width * height ||
    cleaned.writable?.length !== width * height
  )
    throw fail('invalid_patch_input');
  target.fill(0);
  for (let y = 0; y < targetHeight; y++) {
    const my = Math.min(height - 1, Math.floor((y * height) / targetHeight)),
      sy = clamp(((y + 0.5) * height) / targetHeight - 0.5, 0, height - 1),
      y0 = Math.floor(sy),
      y1 = Math.min(height - 1, y0 + 1),
      fy = sy - y0;
    for (let x = 0; x < targetWidth; x++) {
      const mx = Math.min(width - 1, Math.floor((x * width) / targetWidth));
      if (!cleaned.writable[my * width + mx]) continue;
      const sx = clamp(((x + 0.5) * width) / targetWidth - 0.5, 0, width - 1),
        x0 = Math.floor(sx),
        x1 = Math.min(width - 1, x0 + 1),
        fx = sx - x0;
      const i00 = y0 * width + x0,
        i10 = y0 * width + x1,
        i01 = y1 * width + x0,
        i11 = y1 * width + x1;
      const a = (1 - fx) * (1 - fy) * cleaned.alpha[i00],
        b0 = fx * (1 - fy) * cleaned.alpha[i10],
        c = (1 - fx) * fy * cleaned.alpha[i01],
        d = fx * fy * cleaned.alpha[i11],
        total = a + b0 + c + d;
      if (total < 0.5) continue;
      const r =
        cleaned.rgba[i00 * 4] * a +
        cleaned.rgba[i10 * 4] * b0 +
        cleaned.rgba[i01 * 4] * c +
        cleaned.rgba[i11 * 4] * d;
      const g =
        cleaned.rgba[i00 * 4 + 1] * a +
        cleaned.rgba[i10 * 4 + 1] * b0 +
        cleaned.rgba[i01 * 4 + 1] * c +
        cleaned.rgba[i11 * 4 + 1] * d;
      const b =
        cleaned.rgba[i00 * 4 + 2] * a +
        cleaned.rgba[i10 * 4 + 2] * b0 +
        cleaned.rgba[i01 * 4 + 2] * c +
        cleaned.rgba[i11 * 4 + 2] * d;
      const i = (y * targetWidth + x) * 4;
      target[i] = Math.round(r / total);
      target[i + 1] = Math.round(g / total);
      target[i + 2] = Math.round(b / total);
      target[i + 3] = Math.round(total);
    }
  }
  return target;
}

/** Owns one segmenter and its canvases. Never persists or transmits camera data. */
export async function createHairCleanup({
  fileset,
  ImageSegmenter,
  signal,
  onStatus = () => {},
  createCanvas = () => document.createElement('canvas'),
  spatialFill = false,
} = {}) {
  if (!ImageSegmenter?.createFromOptions || signal?.aborted) throw fail('initialization_cancelled');
  let detector = null,
    disposed = false,
    mode = 'VIDEO',
    delegate = null,
    previousTimestamp = -Infinity;
  let cached = null,
    lastStats = null,
    lastWidth = 0,
    lastHeight = 0;
  const backgroundCache = createObservedBackgroundCache();
  const original = createCanvas(),
    analysis = createCanvas(),
    output = createCanvas(),
    patch = createCanvas();
  const originalContext = original.getContext('2d', { alpha: false }),
    analysisContext = analysis.getContext('2d', { willReadFrequently: true }),
    outputContext = output.getContext('2d', { alpha: false }),
    patchContext = patch.getContext('2d');
  if (!originalContext || !analysisContext || !outputContext || !patchContext)
    throw fail('cleanup_canvas_unavailable');
  const assertActive = () => {
    if (disposed || signal?.aborted) throw fail('initialization_cancelled');
  };
  function dispose() {
    if (disposed) return;
    disposed = true;
    signal?.removeEventListener('abort', dispose);
    detector?.close?.();
    detector = null;
    cached = lastStats = null;
    backgroundCache.dispose();
    for (const canvas of [original, analysis, output, patch]) canvas.width = canvas.height = 0;
  }
  signal?.addEventListener('abort', dispose, { once: true });
  function stats(status, extra = {}) {
    return {
      hairCleanupStatus: status,
      hairCleanupApplied: false,
      method: 'segmentation-observed-background',
      reconstructionMode:
        spatialFill === true ? 'spatial-experimental' : 'observed-background-only',
      generativeInpainting: false,
      model: 'SelfieMulticlass-256-float32-v1',
      delegate,
      inferenceMs: 0,
      hairCleanupInferenceMs: 0,
      hairCleanupReconstructionMs: 0,
      hairCleanupPatchMs: 0,
      hairCleanupTotalMs: 0,
      hairPixels: 0,
      filledPixels: 0,
      spatialFilledPixels: 0,
      unresolvedHairPixels: 0,
      backgroundSeedPixels: 0,
      reachableHairPixels: 0,
      barrierPixels: 0,
      transitionPixels: 0,
      bodyOcclusionPreservedPixels: 0,
      softEdgeHairPixels: 0,
      nearHairExpansionPixels: 0,
      multiDonorFilledPixels: 0,
      spatialDonorSamples: 0,
      headEnvelopePreservedPixels: 0,
      headEnvelopeGeometryProxy: spatialFill !== true,
      headEnvelopeMarginPixels: spatialFill === true ? 0 : 2,
      temporalCacheStatus: 'inactive',
      temporalCacheReason: null,
      temporalFilledPixels: 0,
      temporalNewlyFilledPixels: 0,
      temporalGenerativeRestoration: false,
      ...extra,
    };
  }
  function result(enabled) {
    if (!enabled) return { canvas: original, stats: stats('off') };
    if (!cached)
      return {
        canvas: original,
        stats: lastStats || stats('unavailable', { reason: 'needs_fresh_frame' }),
      };
    return { canvas: output, stats: { ...cached.stats } };
  }
  try {
    onStatus('segmenter_loading');
    const options = {
      baseOptions: { modelAssetPath: CLEANUP_MODEL_URL, delegate: 'GPU' },
      runningMode: 'VIDEO',
      outputCategoryMask: false,
      outputConfidenceMasks: true,
    };
    let created;
    try {
      created = await ImageSegmenter.createFromOptions(fileset, options);
      delegate = 'GPU';
    } catch {
      assertActive();
      created = await ImageSegmenter.createFromOptions(fileset, {
        ...options,
        baseOptions: { ...options.baseOptions, delegate: 'CPU' },
      });
      delegate = 'CPU';
    }
    if (disposed || signal?.aborted) {
      created.close?.();
      throw fail('initialization_cancelled');
    }
    detector = created;
    const labels = detector
      .getLabels?.()
      .map((label) => String(label).trim().toLowerCase().replaceAll('_', '-'));
    if (
      !labels ||
      labels.length !== 6 ||
      labels.some((label, index) => label !== CLEANUP_LABELS[index])
    )
      throw fail('cleanup_labels_invalid');
    onStatus('segmenter_ready');
  } catch (error) {
    dispose();
    throw error;
  }
  return Object.freeze({
    async setMode(next) {
      assertActive();
      if (!['VIDEO', 'IMAGE'].includes(next)) throw fail('invalid_mode');
      if (mode !== next) {
        await detector.setOptions({ runningMode: next });
        mode = next;
        previousTimestamp = -Infinity;
        cached = null;
        lastStats = null;
        backgroundCache.reset('mode_change');
      }
    },
    process(source, { width, height, timestamp, enabled = false, landmarks } = {}) {
      assertActive();
      validateSize(width, height);
      if (!source) throw fail('invalid_source');
      const totalBefore = performance.now(),
        roundMs = (value) => Math.round(value * 10) / 10;
      if (lastWidth !== width || lastHeight !== height) {
        original.width = output.width = patch.width = width;
        original.height = output.height = patch.height = height;
        lastWidth = width;
        lastHeight = height;
        backgroundCache.reset('source_dimensions');
      }
      originalContext.drawImage(source, 0, 0, width, height);
      cached = null;
      lastStats = null;
      if (!enabled) {
        backgroundCache.reset('disabled');
        return result(false);
      }
      const factor = Math.min(1, 256 / Math.max(width, height));
      const aw = Math.max(1, Math.round(width * factor)),
        ah = Math.max(1, Math.round(height * factor));
      const faceBox = protectedFaceBox(landmarks, aw, ah);
      if (!faceBox) {
        backgroundCache.reset('face_not_found');
        lastStats = stats('unavailable', {
          reason: 'face_not_found',
          hairCleanupTotalMs: roundMs(performance.now() - totalBefore),
        });
        return result(true);
      }
      if (mode === 'VIDEO' && (!Number.isFinite(timestamp) || timestamp <= previousTimestamp)) {
        backgroundCache.reset('invalid_timestamp');
        throw fail('invalid_timestamp');
      }
      if (analysis.width !== aw || analysis.height !== ah) {
        analysis.width = aw;
        analysis.height = ah;
      }
      analysisContext.drawImage(original, 0, 0, aw, ah);
      let masks = null,
        elapsed = 0,
        maskWidth = 0,
        maskHeight = 0;
      try {
        const before = performance.now();
        const readMasks = (segmentation) => {
          const returned = segmentation.confidenceMasks;
          if (
            !returned ||
            returned.length !== 6 ||
            returned.some(
              (mask) => mask.width !== returned[0].width || mask.height !== returned[0].height,
            )
          )
            throw fail('cleanup_masks_invalid');
          maskWidth = returned[0].width;
          maskHeight = returned[0].height;
          // Callback owns MediaPipe masks. Copy bytes while their lifetime is valid;
          // do not retain MPMask instances or close callback-owned masks ourselves.
          masks = returned.map((mask) => copyConfidenceMask(mask, aw, ah));
        };
        if (mode === 'VIDEO') {
          detector.segmentForVideo(analysis, timestamp, readMasks);
          previousTimestamp = timestamp;
        } else detector.segment(analysis, readMasks);
        elapsed = performance.now() - before;
        if (!masks) throw fail('cleanup_masks_invalid');
        const reconstructionBefore = performance.now();
        const pixels = analysisContext.getImageData(0, 0, aw, ah);
        const cleaned = reconstructHair({
          rgba: pixels.data,
          width: aw,
          height: ah,
          confidenceMasks: masks,
          faceBox,
          backgroundFill: spatialFill === true,
        });
        if (spatialFill !== true) {
          // A former background observation does not prove the currently hidden
          // surface is background: a moving lock may now cover an ear or scalp.
          // Preserve a conservative head envelope plus two analysis-pixel margin.
          // This is a geometric safety proxy, never a recovered head surface.
          const cx = (faceBox.left + faceBox.right) / 2,
            cy = (faceBox.top + faceBox.bottom) / 2;
          const rx = (faceBox.right - faceBox.left) * 0.9 + 2,
            ry = (faceBox.bottom - faceBox.top) * 0.75 + 2;
          let preserved = 0;
          for (let y = 0; y < ah; y++)
            for (let x = 0; x < aw; x++) {
              const i = y * aw + x;
              if (!cleaned.writable[i]) continue;
              const dx = (x + 0.5 - cx) / rx,
                dy = (y + 0.5 - cy) / ry;
              if (dx * dx + dy * dy <= 1) {
                cleaned.writable[i] = 0;
                preserved++;
              }
            }
          cleaned.stats.headEnvelopePreservedPixels = preserved;
          cleaned.stats.headEnvelopeGeometryProxy = true;
          cleaned.stats.headEnvelopeMarginPixels = 2;
        }
        const spatialFilledPixels = cleaned.stats.filledPixels;
        let temporal = {
          temporalCacheStatus: 'not_applicable',
          temporalCacheReason: 'image_mode',
          temporalFilledPixels: 0,
          temporalNewlyFilledPixels: 0,
        };
        if (mode === 'VIDEO') {
          temporal = backgroundCache.process(
            { rgba: pixels.data, width: aw, height: ah, confidenceMasks: masks, timestamp },
            cleaned,
          );
          cleaned.stats.filledPixels += temporal.temporalNewlyFilledPixels;
          cleaned.stats.unresolvedHairPixels = Math.max(
            0,
            cleaned.stats.unresolvedHairPixels - temporal.temporalNewlyFilledPixels,
          );
        } else backgroundCache.reset('image_mode');
        const reconstructionMs = performance.now() - reconstructionBefore,
          patchBefore = performance.now();
        masks = null;
        outputContext.drawImage(original, 0, 0, width, height);
        if (cleaned.stats.filledPixels > 0) {
          // A full-resolution alpha patch preserves every source pixel outside the
          // confirmed hair cells. No low-resolution re-encoding of the whole face.
          const layer = patchContext.createImageData(width, height);
          upsampleHairPatch(cleaned, aw, ah, width, height, layer.data);
          patchContext.putImageData(layer, 0, 0);
          outputContext.drawImage(patch, 0, 0);
        }
        const partial = cleaned.stats.unresolvedHairPixels > 0;
        cached = {
          stats: stats(partial ? 'partial' : 'ready', {
            ...cleaned.stats,
            ...temporal,
            spatialFilledPixels,
            hairCleanupApplied: cleaned.stats.filledPixels > 0,
            inferenceMs: roundMs(elapsed),
            hairCleanupInferenceMs: roundMs(elapsed),
            hairCleanupReconstructionMs: roundMs(reconstructionMs),
            hairCleanupPatchMs: roundMs(performance.now() - patchBefore),
            hairCleanupTotalMs: roundMs(performance.now() - totalBefore),
            maskWidth,
            maskHeight,
            sourceMaskWidth: aw,
            sourceMaskHeight: ah,
            sourceWidth: width,
            sourceHeight: height,
          }),
        };
      } catch {
        masks = null;
        cached = null;
        backgroundCache.reset('segmentation_failed');
        lastStats = stats('unavailable', {
          reason: 'segmentation_failed',
          inferenceMs: roundMs(elapsed),
          hairCleanupInferenceMs: roundMs(elapsed),
          hairCleanupTotalMs: roundMs(performance.now() - totalBefore),
        });
      }
      return result(true);
    },
    redraw(enabled = false) {
      assertActive();
      return result(enabled === true);
    },
    dispose,
  });
}
