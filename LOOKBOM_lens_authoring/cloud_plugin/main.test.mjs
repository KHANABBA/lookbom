import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('./main.js', import.meta.url), 'utf8');
const CONFIG = 'D:/plugin/authoring.config.json';
const OBJ = 'D:/source/lookbom_bob.obj';
const PROJECT = 'D:/output/LOOKBOM_Bob.esproj';
const REPORT = 'D:/output/authoring-report.json';

class Path {
  constructor(value) { this.value = String(value).replace(/\\/g, '/'); }
  get parent() { return new Path(this.value.slice(0, this.value.lastIndexOf('/'))); }
  appended(value) { return new Path(this.value.replace(/\/$/, '') + '/' + value.toString()); }
  equals(other) { return this.value === other.toString(); }
  isInside(other) { return this.value.startsWith(other.toString().replace(/\/$/, '') + '/'); }
  toString() { return this.value; }
}
class Signal {
  constructor() { this.listeners = new Set(); }
  connect(callback) { this.listeners.add(callback); return { disconnect: () => this.listeners.delete(callback) }; }
  emit() { for (const callback of [...this.listeners]) callback(); }
}
class Vector { constructor(...values) { this.values = values; } }
const entity = (type, extra = {}) => ({ isOfType: value => value === type, ...extra });

async function harness(options = {}) {
  const config = {
    enabled: true, assetObjPath: OBJ, outputProjectPath: PROJECT, reportPath: REPORT,
    requireOccluder: true, checkTypeScript: true,
    ...options.config,
  };
  const files = new Map([[CONFIG, JSON.stringify(config)], [OBJ, 'mock OBJ'], ['D:/source/lookbom_bob.mtl', 'mock MTL']]);
  const reads = [];
  const writes = [];
  const logs = [];
  const objects = [];
  const imports = [];
  const materialPasses = [];
  const nativeAssets = [];
  let resets = 0;
  let instantiated = 0;
  let compiled = 0;
  const shader = entity('Pass');
  const originalPass = entity('PassInfo', { depthWrite: false, colorMask: 'unchanged', getDirectlyReferencedEntities: () => [shader] });
  const material = entity('Material', { passInfos: [originalPass], getDirectlyReferencedEntities: () => [originalPass] });
  const prefab = entity('ObjectPrefab');
  const makeObject = name => {
    const object = { name, parent: null, localTransform: {}, components: [], addComponent(type) {
      const component = entity(type, { sceneObject: object });
      object.components.push(component);
      return component;
    } };
    objects.push(object);
    return object;
  };
  const cameraObject = makeObject('Default Camera');
  const scene = {
    mainCamera: { sceneObject: cameraObject, enabled: true },
    createSceneObject: makeObject,
    reparentSceneObject(object, parent) { object.parent = parent; },
    instantiatePrefab(asset, parent) {
      assert.equal(asset, prefab);
      assert.equal(parent.name, 'LOOKBOM_BobFit');
      instantiated++;
      const object = makeObject('Bob prefab instance');
      object.parent = parent;
      return object;
    },
  };
  const assetManager = {
    async importExternalFileAsync(path, destination, resultType) {
      imports.push(path.toString());
      assert.equal(destination.root, 1);
      assert.equal(resultType, 2);
      if (options.importDelay) await options.importDelay;
      return { primary: options.noPrefab ? entity('FileMesh') : prefab, files: [{ assets: options.noShader ? [] : [material] }] };
    },
    createNativeAsset(type, name) {
      const asset = entity(type, { name });
      if (type === 'Material') asset.addPass = pass => {
        assert.equal(pass, shader);
        const info = {};
        materialPasses.push(info);
        return info;
      };
      nativeAssets.push(asset);
      return asset;
    },
  };
  const project = {
    scene, assetManager, metaInfo: {},
    saveTo(path) { assert.equal(path.toString(), PROJECT); files.set(PROJECT, 'Editor-generated project mock'); },
  };
  const model = {
    project, onProjectChanged: new Signal(),
    setDefaultProject() { resets++; queueMicrotask(() => this.onProjectChanged.emit()); },
  };
  class BaseService { constructor(pluginSystem) { this.pluginSystem = pluginSystem; } }
  const IModel = { interfaceId: 'model' };
  const Compiler = { interfaceId: 'compiler' };
  const pluginSystem = { findInterface(type) {
    if (type === IModel) return model;
    if (type === Compiler) return { async refreshProjectCompilation() { compiled++; return { succeeded: true, errors: [] }; } };
    throw new Error('Unexpected interface');
  } };
  const fs = {
    isFile: path => files.has(path.toString()),
    exists: path => files.has(path.toString()),
    size: path => files.get(path.toString()).length,
    readFile(path) { reads.push(path.toString()); assert.equal(path.toString(), CONFIG); return files.get(CONFIG); },
    createDir() {},
    writeFile(path, text) { writes.push(path.toString()); files.set(path.toString(), text); },
  };
  const context = vm.createContext({
    Editor: {
      isNull: value => value == null, Path,
      TargetPlatform: { Snapchat: 1 },
      Model: {
        IModel,
        SourcePath: class { constructor(path, root) { this.path = path; this.root = root; } },
        SourceRootDirectory: { Assets: 1 }, ResultType: { Packed: 2 },
        LensActivationCamera: { Front: 1 }, LensClientCompatibility: { CameraKit: 2, Web: 3 },
      },
      Components: { HeadAttachmentPointType: { HeadCenter: 7 } },
    },
    vec3: Vector, vec4b: Vector, setTimeout, clearTimeout, Date,
    console: { log: value => logs.push(value) },
  });
  const modules = new Map();
  const synthetic = (id, values) => {
    const module = new vm.SyntheticModule(Object.keys(values), function () {
      for (const [key, value] of Object.entries(values)) this.setExport(key, value);
    }, { context, identifier: id });
    modules.set(id, module);
    return module;
  };
  synthetic('LensStudio:CoreService', { CoreService: BaseService, Descriptor: class {} });
  synthetic('LensStudio:FileSystem', fs);
  synthetic('LensStudio:TypeScript', { ITypeScriptCompilationApi: Compiler });
  const main = new vm.SourceTextModule(source, {
    context,
    initializeImportMeta(meta) { meta.resolve = value => 'D:/plugin/' + value; },
    async importModuleDynamically(id) {
      const module = modules.get(id);
      assert.ok(module, 'only documented Lens Studio modules may be loaded');
      if (module.status === 'unlinked') await module.link(() => {});
      if (module.status !== 'evaluated') await module.evaluate();
      return module;
    },
  });
  await main.link(id => { assert.ok(modules.has(id)); return modules.get(id); });
  await main.evaluate();
  const service = new main.namespace.LookbomBobCloudAuthoring(pluginSystem);
  return { service, files, reads, writes, objects, imports, originalPass, materialPasses, nativeAssets, project,
    get resets() { return resets; }, get instantiated() { return instantiated; }, get compiled() { return compiled; },
    report: () => files.has(REPORT) ? JSON.parse(files.get(REPORT)) : null,
  };
}

test('disabled config never replaces an editor project or accesses source files', async () => {
  const h = await harness({ config: { enabled: false } });
  h.service.start();
  await h.service.runTask;
  assert.equal(h.resets, 0);
  assert.equal(h.imports.length, 0);
  assert.equal(h.writes.length, 0);
  assert.deepEqual(h.reads, [CONFIG]);
});

test('creates a bob project using exact prefab/head APIs and independent depth state', async () => {
  const h = await harness();
  h.service.start();
  await h.service.runTask;
  assert.equal(h.resets, 1);
  assert.equal(h.instantiated, 1);
  assert.equal(h.compiled, 1);
  assert.deepEqual(h.imports, [OBJ]);
  const anchor = h.objects.find(object => object.name === 'LOOKBOM_HeadBinding');
  assert.equal(anchor.parent.name, 'Default Camera');
  assert.equal(anchor.components[0].faceIndex, 0);
  assert.equal(anchor.components[0].attachmentPoint, 7);
  assert.deepEqual(h.materialPasses[0].colorMask.values, [false, false, false, false]);
  assert.equal(h.materialPasses[0].depthWrite, true);
  assert.equal(h.originalPass.colorMask, 'unchanged');
  assert.equal(h.originalPass.depthWrite, false);
  const faceMesh = h.nativeAssets.find(asset => asset.isOfType('FaceMesh'));
  assert.equal(faceMesh.faceIndex, 0);
  assert.equal(faceMesh.skullGeometryEnabled, true);
  const report = h.report();
  assert.equal(report.status, 'project_created_runtime_unverified');
  assert.equal(report.projectFileExists, true);
  assert.equal(report.fullLensExport.implemented, false);
  assert.equal(report.publishing.implemented, false);
  assert.equal(report.occlusion.cameraHairRemoval, false);
});

test('missing shader stops required occlusion without a false saved-project result', async () => {
  const h = await harness({ noShader: true });
  h.service.start();
  await h.service.runTask;
  assert.equal(h.report().status, 'failed');
  assert.equal(h.report().error, 'occluder_shader_unavailable');
  assert.equal(h.files.has(PROJECT), false);
});

test('stop invalidates an import already in progress before Head or prefab creation', async () => {
  let release;
  const importDelay = new Promise(resolve => { release = resolve; });
  const h = await harness({ importDelay });
  h.service.start();
  for (let turn = 0; turn < 30 && h.imports.length === 0; turn++) await Promise.resolve();
  assert.equal(h.imports.length, 1);
  h.service.stop();
  release();
  await h.service.runTask;
  assert.equal(h.instantiated, 0);
  assert.equal(h.objects.some(object => object.name === 'LOOKBOM_HeadBinding'), false);
  assert.equal(h.files.has(PROJECT), false);
  assert.equal(h.report().error, 'cancelled');
});
