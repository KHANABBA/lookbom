import test from 'node:test';
import assert from 'node:assert/strict';
import { createCamera } from '../web/camera.js';

// A deliberately small DOM/media double. No browser, device, network or image API is used.
class Element extends EventTarget {
  constructor() {
    super();
    this.disabled = false;
    this.hidden = false;
    this.isConnected = true;
    this.attributes = new Map();
    this.classes = new Set();
    this.classList = { toggle: (name, enabled) => enabled ? this.classes.add(name) : this.classes.delete(name) };
  }
  setAttribute(name, value) { this.attributes.set(name, value); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  click() { if (!this.disabled) this.dispatchEvent(new Event('click')); }
}

function stream(events, name = 'camera') {
  const tracks = [0, 1].map(index => {
    const track = new EventTarget();
    track.stopCalls = 0;
    track.stop = () => { track.stopCalls++; events.push(`stop:${name}-${index}`); };
    track.getSettings = () => ({ facingMode: 'user', deviceId: name });
    return track;
  });
  return { tracks, getTracks: () => tracks, getVideoTracks: () => tracks };
}

function harness() {
  const events = [];
  const mediaCalls = [];
  const observers = [];
  const canvasCalls = [];
  const windowDouble = new EventTarget();
  windowDouble.isSecureContext = true;
  const documentDouble = new EventTarget();
  documentDouble.visibilityState = 'visible';
  documentDouble.body = {};
  documentDouble.createElement = tag => {
    assert.equal(tag, 'canvas');
    const record = { width: 0, height: 0, draw: null, format: null, quality: null };
    canvasCalls.push(record);
    return {
      width: 0, height: 0,
      getContext: () => ({ drawImage: (...args) => { record.draw = args; } }),
      toBlob(callback, format, quality) {
        record.width = this.width; record.height = this.height; record.format = format; record.quality = quality;
        queueMicrotask(() => callback(new Blob(['synthetic captured image'], { type: format })));
      }
    };
  };
  let resolveMedia = null;
  let deferMedia = false;
  let lastStream;
  const navigatorDouble = { mediaDevices: { getUserMedia: constraints => {
    mediaCalls.push(constraints);
    if (deferMedia) return new Promise(resolve => { resolveMedia = resolve; });
    lastStream = stream(events, `camera-${mediaCalls.length}`);
    return Promise.resolve(lastStream);
  } } };
  class Observer {
    constructor(callback) { this.callback = callback; this.active = false; observers.push(this); }
    observe() { this.active = true; }
    disconnect() { this.active = false; }
  }
  const globals = { window: windowDouble, document: documentDouble, navigator: navigatorDouble, MutationObserver: Observer };
  const original = new Map(Object.keys(globals).map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  for (const [name, value] of Object.entries(globals)) Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  let ui;
  const ctx = {
    icon: () => '',
    openModal(html, { onMount }) {
      const nodes = new Map();
      for (const selector of ['video', '[data-camera-placeholder]', '[data-camera-start]', '[data-camera-capture]', '[data-camera-flip]', '[data-camera-off]', '[data-camera-status]', '[data-camera-live]', '[data-camera-cancel]']) nodes.set(selector, new Element());
      const root = new Element();
      const dialog = new Element();
      dialog.open = true;
      dialog.contains = element => element === root && root.isConnected;
      dialog.close = () => { dialog.open = false; dialog.dispatchEvent(new Event('close')); };
      root.querySelector = selector => nodes.get(selector);
      root.closest = selector => selector === 'dialog' ? dialog : null;
      const video = nodes.get('video');
      video.videoWidth = 1920; video.videoHeight = 1080; video.readyState = 2;
      video.play = async () => { events.push('play'); };
      video.pause = () => {};
      ui = { html, root, dialog, video, node: selector => nodes.get(selector) };
      onMount({ querySelector: selector => selector === '[data-camera-root]' ? root : null });
    },
    closeModal() { events.push('close'); ui.dialog.close(); },
    toast() { assert.fail('No successful test path should display an error toast'); }
  };
  const camera = createCamera(ctx);
  return {
    camera, events, mediaCalls, canvasCalls, observers, window: windowDouble, document: documentDouble,
    get ui() { return ui; }, get lastStream() { return lastStream; },
    deferMedia() { deferMedia = true; },
    resolveMedia(value) { assert.ok(resolveMedia); resolveMedia(value); },
    mutate() { observers.filter(observer => observer.active).forEach(observer => observer.callback([])); },
    restore() {
      camera.dispose();
      for (const [name, descriptor] of original) {
        if (descriptor) Object.defineProperty(globalThis, name, descriptor); else delete globalThis[name];
      }
    }
  };
}

const flush = () => new Promise(resolve => setImmediate(resolve));

test('camera access is lazy and explicit; stop, close, hidden tab, pagehide and replacement release every track', async t => {
  const h = harness();
  t.after(() => h.restore());
  for (const method of ['stop', 'close', 'hidden', 'pagehide', 'replace']) {
    let cancellations = 0;
    h.document.visibilityState = 'visible';
    const previousCalls = h.mediaCalls.length;
    h.camera.open({ onCancel: () => { cancellations++; } });
    assert.equal(h.mediaCalls.length, previousCalls, 'opening a modal must never request camera permission');
    assert.match(h.ui.html, /라이브 촬영 · AI 결과는 촬영 후 생성/);
    h.ui.node('[data-camera-start]').click();
    await flush();
    assert.equal(h.mediaCalls.length, previousCalls + 1);
    assert.equal(h.mediaCalls.at(-1).audio, false);
    assert.equal(h.mediaCalls.at(-1).video.facingMode.ideal, 'user');
    const active = h.lastStream;
    assert.ok(active.tracks.every(track => track.stopCalls === 0));
    if (method === 'stop') h.camera.stop();
    if (method === 'close') {
      h.ui.dialog.open = false;
      h.ui.dialog.dispatchEvent(new Event('close'));
      h.ui.dialog.open = true;
      await flush();
      assert.ok(active.tracks.every(track => track.stopCalls === 0), 'transient close -> reopen is not a final close');
      h.ui.dialog.close();
    }
    if (method === 'hidden') { h.document.visibilityState = 'hidden'; h.document.dispatchEvent(new Event('visibilitychange')); }
    if (method === 'pagehide') h.window.dispatchEvent(new Event('pagehide'));
    if (method === 'replace') { h.ui.root.isConnected = false; h.mutate(); }
    await flush();
    assert.ok(active.tracks.every(track => track.stopCalls === 1), `${method} must stop all tracks exactly once`);
    assert.equal(h.ui.video.srcObject, null);
    assert.ok(h.observers.every(observer => !observer.active));
    assert.equal(cancellations, method === 'stop' ? 0 : 1);
  }
});

test('an obsolete getUserMedia resolution is stopped and never attached after cancellation', async t => {
  const h = harness();
  t.after(() => h.restore());
  h.deferMedia();
  let captures = 0;
  h.camera.open({ onCapture: () => { captures++; } });
  h.ui.node('[data-camera-start]').click();
  assert.equal(h.mediaCalls.length, 1);
  h.camera.stop();
  const late = stream(h.events, 'obsolete');
  h.resolveMedia(late);
  await flush();
  assert.ok(late.tracks.every(track => track.stopCalls === 1));
  assert.equal(h.ui.video.srcObject, null);
  assert.equal(captures, 0);
});

test('capture keeps the full source aspect ratio, mirrors preview only, and stops every track before returning a JPEG File', async t => {
  const h = harness();
  t.after(() => h.restore());
  for (const [width, height, expectedWidth, expectedHeight] of [[1920, 1080, 1536, 864], [1024, 2048, 768, 1536]]) {
    let captured;
    h.camera.open({ onCapture(file) {
      assert.ok(h.lastStream.tracks.every(track => track.stopCalls === 1), 'no camera remains active during the capture callback');
      h.events.push('capture-callback'); captured = file;
    } });
    h.ui.video.videoWidth = width; h.ui.video.videoHeight = height;
    h.ui.node('[data-camera-start]').click();
    await flush();
    assert.ok(h.ui.video.classes.has('lb-camera-mirror'));
    h.ui.node('[data-camera-capture]').click();
    await flush();
    const rendered = h.canvasCalls.at(-1);
    assert.equal(rendered.width, expectedWidth);
    assert.equal(rendered.height, expectedHeight);
    assert.equal(rendered.width / rendered.height, width / height);
    assert.equal(rendered.draw[0], h.ui.video);
    assert.deepEqual(rendered.draw.slice(1), [0, 0, width, height, 0, 0, expectedWidth, expectedHeight]);
    assert.equal(rendered.format, 'image/jpeg');
    assert.equal(rendered.quality, 0.9);
    assert.ok(captured instanceof File);
    assert.equal(captured.type, 'image/jpeg');
    assert.match(captured.name, /^lookbom-camera-\d+\.jpg$/);
    assert.ok(captured.size > 0);
    const callbackIndex = h.events.lastIndexOf('capture-callback');
    assert.ok(h.events.lastIndexOf(`stop:camera-${h.mediaCalls.length}-0`) < callbackIndex);
    assert.ok(h.events.lastIndexOf(`stop:camera-${h.mediaCalls.length}-1`) < callbackIndex);
    assert.equal(h.ui.dialog.open, false);
    assert.ok(h.observers.every(observer => !observer.active));
  }
});
