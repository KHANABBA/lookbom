import { createHash } from 'node:crypto';

export function contentSecurityPolicy(indexHtml) {
  const maps = [...indexHtml.matchAll(/<script\s+type="importmap">([\s\S]*?)<\/script>/g)];
  if (maps.length !== 1) throw new Error('One pinned import map is required');
  const mapHash = createHash('sha256').update(maps[0][1]).digest('base64');
  const three = 'https://cdn.jsdelivr.net/npm/three@0.188.0/';
  const vision = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/';
  const model = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/';
  const segmentation = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/1/';
  return [
    "default-src 'self'",
    `script-src 'self' 'sha256-${mapHash}' ${three} ${vision} https://cf-st.sc-cdn.net blob: 'wasm-unsafe-eval'`,
    "worker-src 'self' blob:",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data: https://*.sc-cdn.net",
    `connect-src 'self' ${three} ${vision} ${model} ${segmentation} https://*.snapar.com https://*.sc-cdn.net`,
    "media-src 'self' blob:", "object-src 'none'", "base-uri 'self'", "form-action 'self'"
  ].join('; ');
}
