import * as THREE from 'three';
import { createHairStyle, disposeHairStyle } from './renderer.mjs';
import { HAIR_STYLE_IDS } from './styles.mjs';
import { createHairCleanup } from './cleanup.mjs';
import { createPhotoHairLibrary, disposePhotoHairStyle, setPhotoHairExposure } from './photo-hair.mjs';
import { createHeadPoseFilter } from './pose-filter.mjs';
import { createExposureTracker, sampleFaceLuminance } from './exposure.mjs';
import { fitOrthographicAnchors, transformPoint4 } from './fit.mjs';
import { createHybridHairLibrary } from './hybrid-hair.mjs';
import { SIDE_BACK_PREVIEW_ENABLED } from './features.mjs';

export const ENGINE_VERSION = 'lookbom-web-ar-5';
export const DEPENDENCIES = Object.freeze({ mediapipe: '1.5.0', three: '0.188.0', assetVersion: 'lookbom-hair-6' });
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
export async function createBrowserHairEngine({ canvas, signal, onLoad = () => {}, styleId = 'bob', onDiagnostics } = {}) {
  if (!canvas || signal?.aborted) throw failure('initialization_cancelled');
  if (!HAIR_STYLE_IDS.includes(styleId)) throw failure('style_unavailable');
  let disposed = false, detector = null, renderer = null, scene = null, hair = null, head = null, occluder = null;
  let mode = 'VIDEO', delegate = null, width = 0, height = 0, lastResult = null, inferenceMs = 0;
  let cleanup = null, photoLibrary = null, sideLibrary = null, sideHair = null, lastSource = null, processedSource = null, selectedStyle = styleId;
  let lastTimestamp = null, exposureCanvas = null, exposureGain = 1;
  const poseFilter = createHeadPoseFilter(), exposureTracker = createExposureTracker();
  const unavailableSideStyles = new Set();
  const poseMatrix = new THREE.Matrix4();
  let poseStats = { poseFilterApplied:false, poseFilterReset:true, translationLagCanonical:0, rotationLagRadians:0 };
  let cleanupStats = { hairCleanupStatus:'off', hairCleanupApplied:false };
  let settings = { showHair: true, occlusion: true, scale: 1.08, lift: 1.4, removeHair:true, smoothPose:true, sideBack:false };
  const camera = new THREE.OrthographicCamera(0, 1, 1, 0, 0.1, 10000);
  camera.position.z = 3000;
  function assertActive() { if (disposed || signal?.aborted) throw failure('initialization_cancelled'); }
  function releaseHair(group) { if (group?.userData?.photoTexture) disposePhotoHairStyle(group); else disposeHairStyle(group); }
  function makeHair(id) { return photoLibrary?.createStyle(id) || createHairStyle(id); }
  function makeSide(id, front) {
    if (!front?.userData?.photoTexture || !sideLibrary || unavailableSideStyles.has(id)) return null;
    try { return sideLibrary.createStyle(id); } catch { unavailableSideStyles.add(id); return null; }
  }
  function hideSide() { if (sideHair) sideLibrary?.updateStyle(sideHair, 0); }
  function resetTemporal() {
    poseFilter.reset(); exposureTracker.reset(); exposureGain = 1;
    poseStats = { poseFilterApplied:false, poseFilterReset:true, translationLagCanonical:0, rotationLagRadians:0 };
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    signal?.removeEventListener('abort', dispose);
    detector?.close?.(); detector = null; lastResult = null;
    resetTemporal();
    if (exposureCanvas) { exposureCanvas.width = exposureCanvas.height = 0; exposureCanvas = null; }
    cleanup?.dispose(); cleanup = null; lastSource = processedSource = null;
    sideLibrary?.dispose(); sideLibrary = null; sideHair = null;
    if (hair) { head?.remove(hair); releaseHair(hair); hair = null; }
    photoLibrary?.dispose(); photoLibrary = null;
    scene?.traverse(object => {
      object.geometry?.dispose?.();
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) material?.dispose?.();
    });
    renderer?.clear(); renderer?.dispose(); renderer?.forceContextLoss?.();
    scene = renderer = hair = head = occluder = null;
  }
  signal?.addEventListener('abort', dispose, { once: true });
  function dimensions(w, h) {
    if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1 || w > 8192 || h > 8192) throw failure('invalid_dimensions');
    if (width === w && height === h) return;
    resetTemporal(); width = w; height = h; renderer.setSize(w, h, false);
    camera.left = 0; camera.right = w; camera.top = h; camera.bottom = 0; camera.updateProjectionMatrix();
  }
  function draw(result, supplied = {}) {
    assertActive(); settings = { ...settings, ...supplied };
    if (!Number.isFinite(settings.scale) || settings.scale < 0.5 || settings.scale > 2 || !Number.isFinite(settings.lift) || Math.abs(settings.lift) > 10) throw failure('invalid_alignment');
    const landmarks = result?.faceLandmarks?.[0], matrix = result?.facialTransformationMatrixes?.[0];
    const base = { engine: ENGINE_VERSION, sdk: DEPENDENCIES.mediapipe, three: DEPENDENCIES.three, styleId:selectedStyle, delegate, mode, faces: result?.faceLandmarks?.length || 0, input: { width, height }, originalMode: !settings.showHair, ...cleanupStats, longHairRemoval:false, inferenceMs:Number(inferenceMs.toFixed(1)), hairTriangles:hair.userData?.hair?.triangles || 0, representation:hair.userData?.photoTexture ? (hair.userData?.hair?.projection === 'reference-curved-surface' ? 'photo-2.5d-curved' : 'photo-2.5d-flat') : 'procedural-3d', unseenHairReconstructed:false, referenceEdgeRGB:hair.userData?.hair?.edgeRGB ? {...hair.userData.hair.edgeRGB} : null,
      hybridSideBackStatus:!settings.sideBack?'off':(sideHair || sideLibrary && hair.userData?.photoTexture && !unavailableSideStyles.has(selectedStyle))?'ready':'unavailable', hybridSideBackApplied:false, hybridSideBackOpacity:0, hybridSideBackTriangles:sideHair?.userData?.hybrid?.triangles || 0, unseenBackReconstructed:false };
    if (!landmarks || matrix?.rows !== 4 || matrix?.columns !== 4 || matrix.data?.length !== 16 || !matrix.data.every(Number.isFinite)) {
      processedSource = lastSource;
      hideSide();
      resetTemporal();
      head.visible = false; renderer.clear(); return { ...base, hairCleanupStatus:settings.removeHair?'unavailable':'off', hairCleanupApplied:false, state:'no_face', rendered:false };
    }
    const from = ANCHORS.map(([, point]) => transformPoint4(matrix.data, point));
    const to = ANCHORS.map(([index]) => ({ x: landmarks[index].x * width, y: landmarks[index].y * height }));
    const fit = fitOrthographicAnchors(from, to, { trimFraction: 0.15, maxRmse: Math.max(18, width * 0.05) });
    if (!fit.valid) {
      processedSource = lastSource;
      hideSide();
      resetTemporal();
      head.visible = false; renderer.clear();
      return { ...base, hairCleanupStatus:settings.removeHair?'unavailable':'off', hairCleanupApplied:false, state:'fit_rejected', rendered:false, fitRmse:Number.isFinite(fit.rmse)?Number(fit.rmse.toFixed(2)):null };
    }
    // Real model pose + uniform weak-perspective screen fit. Image y points down.
    const screen = new THREE.Matrix4().makeScale(fit.scale, fit.scale, fit.scale);
    screen.setPosition(fit.tx, height - fit.ty, 0);
    poseMatrix.copy(screen).multiply(new THREE.Matrix4().fromArray(matrix.data));
    head.matrix.copy(poseMatrix);
    if (mode === 'VIDEO' && settings.smoothPose !== false && Number.isFinite(lastTimestamp)) {
      try {
        const filtered = poseFilter.update(poseMatrix.elements, lastTimestamp);
        head.matrix.fromArray(filtered.matrix);
        poseStats = { poseFilterApplied:filtered.applied, poseFilterReset:filtered.reset, translationLagCanonical:filtered.translationLagCanonical, rotationLagRadians:filtered.rotationLagRadians };
      } catch { resetTemporal(); }
    } else {
      poseFilter.reset();
      poseStats = {poseFilterApplied:false,poseFilterReset:true,translationLagCanonical:0,rotationLagRadians:0};
    }
    head.visible = true; hair.visible = !!settings.showHair;
    const photographic = hair.userData?.photoTexture === true;
    hair.scale.setScalar(settings.scale / (photographic ? 1.08 : 1));
    hair.position.set(0, settings.lift - (photographic ? 1.4 : 0), photographic ? 0 : -0.3);
    const curved = hair.userData?.hair?.projection === 'reference-curved-surface';
    // A conservative inner-head depth mask hides far-side locks on the curved
    // surface. It does not erase the camera image or reconstruct missing hair.
    occluder.visible = !!settings.showHair && !!settings.occlusion && (!photographic || curved);
    occluder.position.set(0, photographic ? 0.3 : 0.5, photographic ? -3.4 : -2.3);
    occluder.scale.set(photographic ? 5.9 : 7.05, photographic ? 8.8 : 10.1, photographic ? 5.8 : 7.1);
    if (photographic) setPhotoHairExposure(hair, exposureGain);
    if (settings.sideBack === true && settings.showHair && photographic && !sideHair) {
      // Avoid generating optional geometry and three strand atlases on startup
      // or while switching styles with the experiment turned off.
      sideHair = makeSide(selectedStyle, hair);
      if (sideHair) head.add(sideHair);
      else base.hybridSideBackStatus = 'unavailable';
    }
    if (sideHair) {
      // Siblings keep photographic exposure and shared reference textures away
      // from the independently owned original strand material.
      sideHair.scale.setScalar(settings.scale);
      sideHair.position.set(0, settings.lift, -0.3);
      const forwardX = head.matrix.elements[8], forwardZ = head.matrix.elements[10];
      const validForward = Number.isFinite(forwardX) && Number.isFinite(forwardZ) && Math.hypot(forwardX, forwardZ) > 1e-6;
      if (settings.sideBack === true && settings.showHair && photographic && validForward) sideLibrary.updateStyle(sideHair, Math.atan2(forwardX, forwardZ));
      else hideSide();
      base.hybridSideBackApplied = sideHair.visible;
      base.hybridSideBackOpacity = sideHair.userData.hybrid.opacity;
      base.hybridSideBackTriangles = sideHair.userData.hybrid.triangles;
      base.hybridSideBackStatus = !settings.sideBack ? 'off' : sideHair.visible ? 'active' : 'ready';
    }
    const beforeRender = performance.now();
    renderer.render(scene, camera);
    return { ...base, ...poseStats, exposureGain, renderMs:Number((performance.now()-beforeRender).toFixed(2)), state: 'tracked', rendered: true, fitRmse: Number(fit.rmse.toFixed(2)), fitAnchors: fit.used, renderedTriangles: renderer.info.render.triangles };
  }
  function finish(stats, started, kind) {
    const result = { ...stats, processMs:Number((performance.now()-started).toFixed(2)) };
    // Explicit local QA hook only. Production does not supply this callback;
    // no diagnostics, landmarks or poses are sent or persisted by this engine.
    if (typeof onDiagnostics === 'function') {
      try { onDiagnostics({kind, stats:result, landmarks:lastResult?.faceLandmarks?.[0] || null,
        matrix:lastResult?.facialTransformationMatrixes?.[0]?.data?.slice() || null,
        headMatrix:head?.visible ? head.matrix.elements.slice() : null}); } catch {}
    }
    return result;
  }
  function updateExposure(source) {
    const landmarks = lastResult?.faceLandmarks?.[0];
    if (mode !== 'VIDEO' || !landmarks) { exposureGain = 1; return; }
    try {
      exposureCanvas ||= document.createElement('canvas');
      if (exposureCanvas.width !== 64) exposureCanvas.width = exposureCanvas.height = 64;
      const context = exposureCanvas.getContext('2d', {willReadFrequently:true});
      context.drawImage(source, 0, 0, 64, 64);
      const pixels = context.getImageData(0, 0, 64, 64).data;
      exposureGain = exposureTracker.update(sampleFaceLuminance(pixels, 64, 64, landmarks), lastTimestamp);
    } catch { exposureGain = 1; exposureTracker.reset(); }
  }
  try {
    onLoad('renderer');
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1); renderer.setClearColor(0x000000, 0); renderer.outputColorSpace = THREE.SRGBColorSpace;
    scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight(0xf0efe5, 0x46513e, 1.25));
    const light = new THREE.DirectionalLight(0xffffff, 1.4); light.position.set(-50, 80, 120); scene.add(light);
    head = new THREE.Group(); head.matrixAutoUpdate = false; head.visible = false; scene.add(head);
    // Original procedural skull approximation. It cannot erase real camera hair pixels.
    occluder = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true, depthTest: true }));
    occluder.position.set(0, 0.5, -2.3); occluder.scale.set(7.05, 10.1, 7.1); occluder.renderOrder = -10; head.add(occluder);
    onLoad('original_mesh');
    // Original, deterministic hair-card geometry and strand atlases, generated on-device.
    hair = createHairStyle(selectedStyle);
    head.add(hair);
    onLoad('face_model');
    const { FaceLandmarker, FilesetResolver, ImageSegmenter } = await import(CDN + '/vision_bundle.mjs'); assertActive();
    const files = await FilesetResolver.forVisionTasks(CDN + '/wasm'); assertActive();
    const options = { baseOptions: { modelAssetPath: MODEL, delegate: 'GPU' }, runningMode: 'VIDEO', numFaces: 1, outputFacialTransformationMatrixes: true, outputFaceBlendshapes: false };
    let created;
    try { created = await FaceLandmarker.createFromOptions(files, options); delegate = 'GPU'; }
    catch { assertActive(); created = await FaceLandmarker.createFromOptions(files, { ...options, baseOptions: { ...options.baseOptions, delegate: 'CPU' } }); delegate = 'CPU'; }
    if (disposed || signal?.aborted) { created.close(); throw failure('initialization_cancelled'); }
    detector = created;
    onLoad('hair_segmentation');
    // Cleanup is optional. Tracking and style preview remain available on a device
    // where the segmentation model cannot initialize.
    try {
      const next = await createHairCleanup({ fileset:files, ImageSegmenter, signal });
      if (disposed || signal?.aborted) { next.dispose(); throw failure('initialization_cancelled'); }
      cleanup = next;
    }
    catch (error) { assertActive(); cleanup = null; cleanupStats = { hairCleanupStatus:'unavailable', hairCleanupApplied:false }; }
    assertActive(); onLoad('reference_hair');
    try {
      const next = await createPhotoHairLibrary({ FaceLandmarker, ImageSegmenter, fileset:files, signal });
      if (disposed || signal?.aborted) { next.dispose(); throw failure('initialization_cancelled'); }
      photoLibrary = next;
      const photographic = photoLibrary.createStyle(selectedStyle);
      if (photographic) { head.remove(hair); releaseHair(hair); hair = photographic; head.add(hair); }
    } catch { assertActive(); }
    // Optional original side/back cards. This experiment is off by default;
    // it fills volume only and never claims to recover unseen real hair.
    try {
      if (SIDE_BACK_PREVIEW_ENABLED) { sideLibrary = await createHybridHairLibrary({signal}); assertActive(); }
    } catch { assertActive(); sideLibrary?.dispose(); sideLibrary = null; sideHair = null; }
    onLoad('ready');
  } catch (error) { dispose(); throw error; }
  return Object.freeze({
    canvas,
    async setMode(nextMode) {
      assertActive(); if (!['IMAGE', 'VIDEO'].includes(nextMode)) throw failure('invalid_mode');
      if (mode !== nextMode) {
        await detector.setOptions({ runningMode:nextMode });
        assertActive();
        try { await cleanup?.setMode(nextMode); } catch { cleanup?.dispose(); cleanup = null; }
        assertActive();
        mode = nextMode; lastResult = null; lastSource = processedSource = null; lastTimestamp = null; resetTemporal();
        hideSide(); head.visible = false; renderer.clear();
      }
    },
    process(source, options = {}) {
      assertActive(); dimensions(options.width, options.height);
      if (mode === 'VIDEO' && !Number.isFinite(options.timestamp)) throw failure('invalid_timestamp');
      const before = performance.now(); lastResult = mode === 'IMAGE' ? detector.detect(source) : detector.detectForVideo(source, options.timestamp);
      inferenceMs = performance.now() - before;
      lastTimestamp = options.timestamp;
      lastSource = source;
      settings = { ...settings, ...options };
      updateExposure(source);
      const enabled = settings.removeHair === true && settings.showHair !== false && lastResult?.faceLandmarks?.length === 1;
      if (cleanup) {
        try {
          const result = cleanup.process(source, {width, height, timestamp:options.timestamp, enabled, landmarks:lastResult?.faceLandmarks?.[0]});
          processedSource = result.canvas; cleanupStats = result.stats;
        } catch { cleanup.dispose(); cleanup = null; }
      }
      if (!cleanup) { processedSource = source; cleanupStats = { hairCleanupStatus:enabled?'unavailable':'off', hairCleanupApplied:false }; }
      return finish(draw(lastResult, options), before, 'process');
    },
    redraw(options = {}) {
      assertActive(); const before = performance.now(); settings = { ...settings, ...options };
      const enabled = settings.removeHair === true && settings.showHair !== false && lastResult?.faceLandmarks?.length === 1;
      if (cleanup && lastSource) {
        try { const result = cleanup.redraw(enabled); processedSource = result.canvas; cleanupStats = result.stats; }
        catch { cleanup.dispose(); cleanup = null; }
      }
      if (!cleanup || !lastSource) { processedSource = lastSource; cleanupStats = { hairCleanupStatus:enabled?'unavailable':'off', hairCleanupApplied:false }; }
      return finish(draw(lastResult, options), before, 'redraw');
    },
    setStyle(nextStyle) {
      assertActive(); if (!HAIR_STYLE_IDS.includes(nextStyle)) throw failure('style_unavailable');
      if (nextStyle === selectedStyle) return;
      const next = makeHair(nextStyle);
      const nextSide = settings.sideBack === true ? makeSide(nextStyle, next) : null;
      if (sideHair) sideLibrary?.disposeStyle(sideHair);
      sideHair = nextSide;
      if (sideHair) head.add(sideHair);
      head.remove(hair); releaseHair(hair); hair = next; head.add(hair); selectedStyle = nextStyle;
    },
    getProcessedSource() { assertActive(); return processedSource || lastSource; },
    dispose,
  });
}
