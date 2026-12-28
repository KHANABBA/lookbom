import { CoreService, Descriptor } from 'LensStudio:CoreService';
import * as FileSystem from 'LensStudio:FileSystem';

// Runs inside Lens Studio, not Node.js. No environment, account, network, or key access.
const CONFIG_FILE = 'authoring.config.json';
const KNOWN_ERRORS = new Set([
  'config_missing', 'config_invalid', 'source_missing', 'output_exists',
  'model_unavailable', 'project_timeout', 'project_missing', 'camera_missing',
  'prefab_missing', 'prefab_instantiate_failed', 'occluder_shader_unavailable',
  'occluder_failed', 'compile_unavailable', 'typescript_failed',
  'project_save_failed', 'cancelled',
]);

function failure(code) {
  const error = new Error('LOOKBOM authoring stopped');
  error.lookbomCode = code;
  return error;
}

function live(value) {
  return value !== undefined && value !== null && !Editor.isNull(value);
}

function typeIs(value, type) {
  return live(value) && typeof value.isOfType === 'function' && value.isOfType(type);
}

function absolutePath(value, extension) {
  if (typeof value !== 'string' || value.length > 1024 || /[\r\n\u0000]/.test(value) ||
      !(/^[A-Za-z]:[\\/]/.test(value) || /^\//.test(value)) || /:\/\//.test(value) ||
      /(?:^|[\\/])\.\.(?:[\\/]|$)/.test(value) || !extension.test(value)) {
    throw failure('config_invalid');
  }
  return new Editor.Path(value);
}

function triple(value, fallback, scale) {
  const result = value === undefined ? fallback : value;
  if (!Array.isArray(result) || result.length !== 3 || result.some(item =>
    typeof item !== 'number' || !Number.isFinite(item) || Math.abs(item) > 1000 || (scale && item <= 0))) {
    throw failure('config_invalid');
  }
  return result.slice();
}

function readConfiguration() {
  const path = new Editor.Path(import.meta.resolve(CONFIG_FILE));
  if (!FileSystem.isFile(path)) throw failure('config_missing');
  if (FileSystem.size(path) > 16384) throw failure('config_invalid');
  let value;
  try { value = JSON.parse(FileSystem.readFile(path)); }
  catch (_) { throw failure('config_invalid'); }
  const allowed = ['enabled', 'assetObjPath', 'outputProjectPath', 'reportPath', 'allowOverwrite',
    'requireOccluder', 'checkTypeScript', 'timeoutMs', 'modelTransform'];
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some(key => allowed.indexOf(key) === -1) || typeof value.enabled !== 'boolean') {
    throw failure('config_invalid');
  }
  // A disabled example must never replace the project open in an editor.
  if (!value.enabled) return { enabled: false };
  const source = absolutePath(value.assetObjPath, /(?:^|[\\/])lookbom_bob\.obj$/i);
  const output = absolutePath(value.outputProjectPath, /\.(?:esproj|lsproj)$/i);
  const report = absolutePath(value.reportPath, /\.json$/i);
  const mtl = source.parent.appended(new Editor.Path('lookbom_bob.mtl'));
  if (!FileSystem.isFile(source) || !FileSystem.isFile(mtl)) throw failure('source_missing');
  if (!report.isInside(output.parent) || report.equals(source) || report.equals(output)) throw failure('config_invalid');
  for (const field of ['allowOverwrite', 'requireOccluder', 'checkTypeScript']) {
    if (value[field] !== undefined && typeof value[field] !== 'boolean') throw failure('config_invalid');
  }
  if (FileSystem.exists(output) && value.allowOverwrite !== true) throw failure('output_exists');
  const transform = value.modelTransform || {};
  if (typeof transform !== 'object' || Array.isArray(transform) ||
      Object.keys(transform).some(key => ['positionCm', 'rotationDegrees', 'scale'].indexOf(key) === -1)) {
    throw failure('config_invalid');
  }
  const timeoutMs = value.timeoutMs === undefined ? 30000 : value.timeoutMs;
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 120000) throw failure('config_invalid');
  return {
    enabled: true, source, output, report, timeoutMs,
    requireOccluder: value.requireOccluder !== false,
    checkTypeScript: value.checkTypeScript !== false,
    position: triple(transform.positionCm, [0, 0, 0], false),
    rotation: triple(transform.rotationDegrees, [0, 0, 0], false),
    scale: triple(transform.scale, [1, 1, 1], true),
  };
}

function importedAssets(result) {
  const assets = [];
  if (live(result.primary)) assets.push(result.primary);
  for (const metadata of result.files || []) {
    for (const asset of metadata.assets || []) if (assets.indexOf(asset) === -1) assets.push(asset);
  }
  return assets;
}

function shaderPassForOccluder(assets) {
  // Reuse a shader asset already produced by our own OBJ/MTL import, not a hair
  // material instance. The new material has its own independent PassInfo state.
  const queue = assets.filter(asset => typeIs(asset, 'Material'));
  const visited = new Set();
  while (queue.length && visited.size < 300) {
    const entity = queue.shift();
    if (!live(entity) || visited.has(entity)) continue;
    visited.add(entity);
    if (typeIs(entity, 'Pass')) return entity;
    if (typeof entity.getDirectlyReferencedEntities === 'function') {
      queue.push(...entity.getDirectlyReferencedEntities());
    }
    if (typeIs(entity, 'Material')) queue.push(...entity.passInfos);
  }
  return null;
}

function createDepthOccluder(scene, assetManager, anchor, assets, destination) {
  const pass = shaderPassForOccluder(assets);
  if (!live(pass)) throw failure('occluder_shader_unavailable');
  const material = assetManager.createNativeAsset('Material', 'LOOKBOM_DepthOnly', destination);
  const passInfo = material.addPass(pass);
  passInfo.colorMask = new vec4b(false, false, false, false);
  passInfo.depthTest = true;
  passInfo.depthWrite = true;
  passInfo.twoSided = true;
  const mesh = assetManager.createNativeAsset('FaceMesh', 'LOOKBOM_FaceDepthMesh', destination);
  mesh.faceIndex = 0;
  mesh.faceGeometryEnabled = true;
  mesh.eyeGeometryEnabled = true;
  mesh.eyeCornerGeometryEnabled = true;
  mesh.mouthGeometryEnabled = true;
  mesh.earGeometryEnabled = true;
  mesh.skullGeometryEnabled = true;
  const object = scene.createSceneObject('LOOKBOM_FaceDepthOccluder');
  scene.reparentSceneObject(object, anchor);
  const visual = object.addComponent('RenderMeshVisual');
  visual.mesh = mesh;
  visual.mainMaterial = material;
  visual.renderOrder = -100;
  return { created: true, kind: 'tracked_face_and_skull_depth_only', cameraHairRemoval: false };
}

export class LookbomBobCloudAuthoring extends CoreService {
  static descriptor() {
    const descriptor = new Descriptor();
    descriptor.id = 'app.lookbom.cloud-bob-authoring';
    descriptor.name = 'LOOKBOM Bob Cloud Authoring';
    descriptor.description = 'Builds the original bob authoring project; no Lens export or publishing.';
    descriptor.dependencies = [Editor.Model.IModel];
    descriptor.intendedPlatforms = [Editor.TargetPlatform.Snapchat];
    return descriptor;
  }

  constructor(pluginSystem, descriptor) {
    super(pluginSystem, descriptor);
    this.generation = 0;
    this.cancelProjectWait = null;
    this.configuration = null;
    this.report = null;
    this.runTask = null;
  }

  start() {
    const generation = ++this.generation;
    this.runTask = this.build(generation).catch(error => {
      const code = KNOWN_ERRORS.has(error && error.lookbomCode) ? error.lookbomCode : 'editor_api_failed';
      if (this.report) {
        this.report.status = 'failed';
        this.report.error = code;
        this.writeReport();
      }
      console.log('LOOKBOM_AUTHORING_FAILED ' + code);
    });
  }

  stop() {
    ++this.generation;
    if (this.cancelProjectWait) this.cancelProjectWait();
    this.cancelProjectWait = null;
  }

  assertActive(generation) {
    if (generation !== this.generation) throw failure('cancelled');
  }

  writeReport() {
    if (!this.configuration || !this.report) return;
    try {
      FileSystem.createDir(this.configuration.report.parent, { recursive: true });
      FileSystem.writeFile(this.configuration.report, JSON.stringify(this.report, null, 2) + '\n');
    } catch (_) { console.log('LOOKBOM_AUTHORING_REPORT_WRITE_FAILED'); }
  }

  stage(name) {
    this.report.stage = name;
    this.writeReport();
  }

  loadDefaultProject(model, timeoutMs) {
    return new Promise((resolve, reject) => {
      let settled = false;
      let connection;
      let timer;
      const finish = error => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        if (connection) connection.disconnect();
        this.cancelProjectWait = null;
        if (error) reject(error); else resolve(model.project);
      };
      connection = model.onProjectChanged.connect(() => finish(null));
      timer = setTimeout(() => finish(failure('project_timeout')), timeoutMs);
      this.cancelProjectWait = () => finish(failure('cancelled'));
      try { model.setDefaultProject(); } catch (_) { finish(failure('project_missing')); }
    });
  }

  async waitForFile(path, timeoutMs, generation) {
    const deadline = Date.now() + timeoutMs;
    while (!FileSystem.isFile(path)) {
      this.assertActive(generation);
      if (Date.now() >= deadline) throw failure('project_save_failed');
      await new Promise(resolve => setTimeout(resolve, 50));
    }
  }

  async build(generation) {
    const config = readConfiguration();
    if (!config.enabled) { console.log('LOOKBOM_AUTHORING_DISABLED'); return; }
    this.configuration = config;
    this.report = {
      schemaVersion: 1, status: 'running', stage: 'configuration', styleId: 'bob',
      source: 'original_lookbom_bob_obj_mtl',
      projectFileExists: false, prefabInstantiated: false, cameraPreserved: false,
      headBinding: { created: false, faceIndex: 0, attachmentPoint: 'HeadCenter' },
      occlusion: { created: false, cameraHairRemoval: false },
      compile: { attempted: false },
      fullLensExport: { implemented: false }, publishing: { implemented: false },
      deviceTrackingVerified: false, visualFitVerified: false,
    };
    this.writeReport();
    const model = this.pluginSystem.findInterface(Editor.Model.IModel);
    if (!live(model)) throw failure('model_unavailable');
    this.stage('default_project');
    const project = await this.loadDefaultProject(model, config.timeoutMs);
    this.assertActive(generation);
    if (!live(project) || !live(project.scene)) throw failure('project_missing');
    // Camera Kit is a client compatibility flag, not an invented TargetPlatform.
    project.targetPlatform = Editor.TargetPlatform.Snapchat;
    const meta = project.metaInfo;
    meta.lensName = 'LOOKBOM Bob PoC';
    meta.activationCamera = Editor.Model.LensActivationCamera.Front;
    meta.lensClientCompatibilities = [Editor.Model.LensClientCompatibility.CameraKit, Editor.Model.LensClientCompatibility.Web];
    project.metaInfo = meta;
    const scene = project.scene;
    const camera = scene.mainCamera;
    if (!live(camera) || !live(camera.sceneObject)) throw failure('camera_missing');
    camera.enabled = true;
    this.report.cameraPreserved = true;

    this.stage('import_obj_mtl');
    const assetManager = project.assetManager;
    const destination = new Editor.Model.SourcePath(new Editor.Path(''), Editor.Model.SourceRootDirectory.Assets);
    const imported = await assetManager.importExternalFileAsync(config.source, destination, Editor.Model.ResultType.Packed);
    this.assertActive(generation);
    const assets = importedAssets(imported);
    const prefab = assets.find(asset => typeIs(asset, 'ObjectPrefab'));
    if (!live(prefab)) throw failure('prefab_missing');

    this.stage('head_binding');
    const anchor = scene.createSceneObject('LOOKBOM_HeadBinding');
    scene.reparentSceneObject(anchor, camera.sceneObject);
    const head = anchor.addComponent('Head');
    head.faceIndex = 0;
    head.attachmentPoint = Editor.Components.HeadAttachmentPointType.HeadCenter;
    const fittedRoot = scene.createSceneObject('LOOKBOM_BobFit');
    scene.reparentSceneObject(fittedRoot, anchor);
    fittedRoot.localTransform.position = new vec3(...config.position);
    fittedRoot.localTransform.rotation = new vec3(...config.rotation);
    fittedRoot.localTransform.scale = new vec3(...config.scale);
    const instance = scene.instantiatePrefab(prefab, fittedRoot);
    if (!live(instance)) throw failure('prefab_instantiate_failed');
    this.report.prefabInstantiated = true;
    this.report.headBinding.created = true;

    this.stage('depth_occlusion');
    try { this.report.occlusion = createDepthOccluder(scene, assetManager, anchor, assets, destination); }
    catch (error) {
      this.report.occlusion = { created: false, cameraHairRemoval: false, reason: 'depth_occluder_not_created' };
      if (config.requireOccluder) throw error;
    }
    this.assertActive(generation);
    if (config.checkTypeScript) {
      this.stage('typescript_check');
      const { ITypeScriptCompilationApi } = await import('LensStudio:TypeScript');
      const compiler = this.pluginSystem.findInterface(ITypeScriptCompilationApi);
      if (!live(compiler)) throw failure('compile_unavailable');
      const result = await compiler.refreshProjectCompilation();
      this.report.compile = { attempted: true, succeeded: result.succeeded === true, errorCount: result.errors.length };
      if (!result.succeeded) throw failure('typescript_failed');
    }
    this.assertActive(generation);
    this.stage('save_project');
    FileSystem.createDir(config.output.parent, { recursive: true });
    project.saveTo(config.output);
    await this.waitForFile(config.output, config.timeoutMs, generation);
    this.report.projectFileExists = true;
    this.report.status = 'project_created_runtime_unverified';
    this.report.stage = 'complete';
    this.writeReport();
    console.log('LOOKBOM_AUTHORING_PROJECT_CREATED_RUNTIME_UNVERIFIED');
  }
}
