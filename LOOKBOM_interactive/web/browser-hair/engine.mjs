import * as THREE from 'three';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import { fitOrthographicAnchors, transformPoint4 } from './fit.mjs';

export const ENGINE_VERSION = 'lookbom-web-ar-1';
export const DEPENDENCIES = Object.freeze({ mediapipe: '1.5.0', three: '0.188.0', styleId: 'bob' });
const CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
// Google MediaPipe v0.10.32 canonical_face_model.obj vertex subset, Apache-2.0.
// https://github.com/google-ai-edge/mediapipe/blob/v0.10.32/mediapipe/modules/face_geometry/data/canonical_face_model.obj
// Centimeters in canonical metric face space; not image coordinates.
const ANCHORS = [
  [1,[0,-1.126865,7.475604]], [4,[0,-0.46317,7.586580]], [6,[0,2.473255,5.788627]],
  [10,[0,8.261778,4.481535]], [33,[-4.445859,2.663991,3.173422]], [61,[-2.456206,-4.342621,4.283884]],
  [152,[0,-9.403378,4.264492]], [168,[0,3.271027,5.236015]], [199,[0,-7.942194,5.181173]],
  [234,[-7.664182,0.673132,-2.435867]], [263,[4.445859,2.663991,3.173422]],
  [291,[2.456206,-4.342621,4.283884]], [454,[7.664182,0.673132,-2.435867]],
];
const failure = code => Object.assign(new Error(code), { code });

/** Browser-only. Caller owns camera consent, MediaStream and track cleanup. */
export async function createBrowserHairEngine({ canvas, signal, onLoad = () => {}, modelUrl = new URL('./assets/lookbom_bob.obj', import.meta.url).href, materialUrl = new URL('./assets/lookbom_bob.mtl', import.meta.url).href } = {}) {
  if (!canvas || signal?.aborted) throw failure('initialization_cancelled');
  let disposed = false, detector = null, renderer = null, scene = null, hair = null, head = null, occluder = null;
  let mode = 'VIDEO', delegate = null, width = 0, height = 0, lastResult = null, inferenceMs = 0;
  let settings = { showHair: true, occlusion: true, scale: 1, lift: 0 };
  const camera = new THREE.OrthographicCamera(0, 1, 1, 0, 0.1, 10000);
  camera.position.z = 3000;
  function assertActive() { if (disposed || signal?.aborted) throw failure('initialization_cancelled'); }
  function dispose() {
    if (disposed) return;
    disposed = true;
    signal?.removeEventListener('abort', dispose);
    detector?.close?.(); detector = null; lastResult = null;
    scene?.traverse(object => {
      object.geometry?.dispose?.();
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) material?.dispose?.();
    });
    renderer?.clear(); renderer?.dispose();
    scene = renderer = hair = head = occluder = null;
  }
  signal?.addEventListener('abort', dispose, { once: true });
  function dimensions(w, h) {
    if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1 || w > 8192 || h > 8192) throw failure('invalid_dimensions');
    if (width === w && height === h) return;
    width = w; height = h; renderer.setSize(w, h, false);
    camera.left = 0; camera.right = w; camera.top = h; camera.bottom = 0; camera.updateProjectionMatrix();
  }
  function draw(result, supplied = {}) {
    assertActive(); settings = { ...settings, ...supplied };
    if (!Number.isFinite(settings.scale) || settings.scale < 0.5 || settings.scale > 2 || !Number.isFinite(settings.lift) || Math.abs(settings.lift) > 10) throw failure('invalid_alignment');
    const landmarks = result?.faceLandmarks?.[0], matrix = result?.facialTransformationMatrixes?.[0];
    const base = { engine: ENGINE_VERSION, sdk: DEPENDENCIES.mediapipe, three: DEPENDENCIES.three, styleId: 'bob', delegate, mode, faces: result?.faceLandmarks?.length || 0, input: { width, height }, originalMode: !settings.showHair, longHairRemoval: false, inferenceMs: Number(inferenceMs.toFixed(1)) };
    if (!landmarks || matrix?.rows !== 4 || matrix?.columns !== 4 || matrix.data?.length !== 16 || !matrix.data.every(Number.isFinite)) {
      head.visible = false; renderer.clear(); return { ...base, state: 'no_face', rendered: false };
    }
    const from = ANCHORS.map(([, point]) => transformPoint4(matrix.data, point));
    const to = ANCHORS.map(([index]) => ({ x: landmarks[index].x * width, y: landmarks[index].y * height }));
    const fit = fitOrthographicAnchors(from, to, { trimFraction: 0.15, maxRmse: Math.max(18, width * 0.05) });
    if (!fit.valid) {
      head.visible = false; renderer.clear();
      return { ...base, state: 'fit_rejected', rendered: false, fitRmse: Number.isFinite(fit.rmse) ? Number(fit.rmse.toFixed(2)) : null };
    }
    // Real model pose + uniform weak-perspective screen fit. Image y points down.
    const screen = new THREE.Matrix4().makeScale(fit.scale, fit.scale, fit.scale);
    screen.setPosition(fit.tx, height - fit.ty, 0);
    head.matrix.copy(screen).multiply(new THREE.Matrix4().fromArray(matrix.data));
    head.visible = true; hair.visible = !!settings.showHair;
    hair.scale.setScalar(settings.scale); hair.position.set(0, settings.lift, -0.3);
    occluder.visible = !!settings.showHair && !!settings.occlusion;
    renderer.render(scene, camera);
    return { ...base, state: 'tracked', rendered: true, fitRmse: Number(fit.rmse.toFixed(2)), fitAnchors: fit.used, renderedTriangles: renderer.info.render.triangles };
  }
  try {
    onLoad('renderer');
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1); renderer.setClearColor(0x000000, 0); renderer.outputColorSpace = THREE.SRGBColorSpace;
    scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight(0xf0efe5, 0x46513e, 2.0));
    const light = new THREE.DirectionalLight(0xffffff, 2.0); light.position.set(-50, 80, 120); scene.add(light);
    head = new THREE.Group(); head.matrixAutoUpdate = false; head.visible = false; scene.add(head);
    // Original procedural skull approximation. It cannot erase real camera hair pixels.
    occluder = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true, depthTest: true }));
    occluder.position.set(0, 0.5, -2.3); occluder.scale.set(7.05, 10.1, 7.1); occluder.renderOrder = -10; head.add(occluder);
    onLoad('original_mesh');
    // Only the caller-selected, same-origin authoring assets are accepted.
    const origin = globalThis.location?.origin;
    const modelAddress = new URL(modelUrl, import.meta.url), materialAddress = new URL(materialUrl, import.meta.url);
    if (modelAddress.origin !== origin || materialAddress.origin !== origin) throw failure('asset_origin_rejected');
    const [objText, mtlText] = await Promise.all([modelAddress, materialAddress].map(address => fetch(address, { credentials: 'same-origin', signal }).then(response => { if (!response.ok) throw failure('mesh_unavailable'); return response.text(); })));
    assertActive();
    // Reject texture/file references: these original materials are deliberately solid color.
    if (/^\s*(?:map_\w+|bump|disp|decal|refl)\s/im.test(mtlText)) throw failure('external_material_asset_rejected');
    const materials = new MTLLoader().parse(mtlText, new URL('./', materialAddress).href); materials.preload();
    hair = new OBJLoader().setMaterials(materials).parse(objText); hair.name = 'LOOKBOM_original_bob';
    hair.traverse(child => { if (child.isMesh) for (const material of Array.isArray(child.material) ? child.material : [child.material]) { material.side = THREE.DoubleSide; } });
    head.add(hair);
    onLoad('face_model');
    const { FaceLandmarker, FilesetResolver } = await import(CDN + '/vision_bundle.mjs'); assertActive();
    const files = await FilesetResolver.forVisionTasks(CDN + '/wasm'); assertActive();
    const options = { baseOptions: { modelAssetPath: MODEL, delegate: 'GPU' }, runningMode: 'VIDEO', numFaces: 1, outputFacialTransformationMatrixes: true, outputFaceBlendshapes: false };
    let created;
    try { created = await FaceLandmarker.createFromOptions(files, options); delegate = 'GPU'; }
    catch { assertActive(); created = await FaceLandmarker.createFromOptions(files, { ...options, baseOptions: { ...options.baseOptions, delegate: 'CPU' } }); delegate = 'CPU'; }
    if (disposed || signal?.aborted) { created.close(); throw failure('initialization_cancelled'); }
    detector = created; onLoad('ready');
  } catch (error) { dispose(); throw error; }
  return Object.freeze({
    canvas,
    async setMode(nextMode) {
      assertActive(); if (!['IMAGE', 'VIDEO'].includes(nextMode)) throw failure('invalid_mode');
      if (mode !== nextMode) { await detector.setOptions({ runningMode: nextMode }); mode = nextMode; lastResult = null; }
    },
    process(source, options = {}) {
      assertActive(); dimensions(options.width, options.height);
      if (mode === 'VIDEO' && !Number.isFinite(options.timestamp)) throw failure('invalid_timestamp');
      const before = performance.now(); lastResult = mode === 'IMAGE' ? detector.detect(source) : detector.detectForVideo(source, options.timestamp);
      inferenceMs = performance.now() - before; return draw(lastResult, options);
    },
    redraw(options = {}) { assertActive(); return draw(lastResult, options); },
    dispose,
  });
}
