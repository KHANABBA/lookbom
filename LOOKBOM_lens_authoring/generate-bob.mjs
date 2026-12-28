import { writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Original procedural geometry. No external mesh or texture was incorporated.
// Direction: existing LOOKBOM bob card (sleek jaw-length, no bangs).
// The card was visually reviewed; its pixels are not embedded in this asset.
// Artist convention: centimeters, +Y up, +Z forward, +X wearer's right.
const output = dirname(fileURLToPath(import.meta.url));
const segments = 64;
const subdivisionsPerSpan = 3;
const vertices = [];
const faces = [];
const baseRings = [
  { y: 11.4, x: 3.25, z: 3.15, front: 11.4 },
  { y: 9.7, x: 6.65, z: 6.40, front: 10.45 },
  { y: 7.1, x: 8.75, z: 8.25, front: 9.45 },
  { y: 4.0, x: 9.65, z: 9.00, front: 9.00 },
  { y: 0.0, x: 10.05, z: 9.35, front: 8.72 },
  { y: -5.0, x: 10.10, z: 9.40, front: 8.50 },
  { y: -9.8, x: 9.55, z: 8.80, front: 8.30 },
];
// Interpolate the original seven silhouette controls; no extra hairstyle is introduced.
// Six spans × three samples + final endpoint = 19 smoothly varying cross sections.
const ringFields = ['y', 'x', 'z', 'front'];
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}
const rings = [];
for (let span = 0; span < baseRings.length - 1; span++) {
  const controls = [baseRings[Math.max(0, span - 1)], baseRings[span],
    baseRings[span + 1], baseRings[Math.min(baseRings.length - 1, span + 2)]];
  for (let sample = 0; sample < subdivisionsPerSpan; sample++) {
    const t = sample / subdivisionsPerSpan;
    rings.push(Object.fromEntries(ringFields.map(field => [field,
      catmullRom(...controls.map(ring => ring[field]), t)])));
  }
}
rings.push({...baseRings.at(-1)});
const materialNames = ['Espresso', 'Cocoa', 'SoftHighlight', 'DeepShade'];
const addVertex = xyz => { vertices.push(xyz); return vertices.length; };
const smoothstep = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const outerTop = addVertex([-1.1, 12.2, -0.2]);
const outer = rings.map((ring, row) => Array.from({ length: segments }, (_, column) => {
  const theta = column / segments * Math.PI * 2;
  const frontAngle = Math.acos(Math.cos(theta));
  const rowT = row / (rings.length - 1);
  // Raise the front opening above the forehead: this card has no fringe/bangs.
  const opening = 1 - smoothstep(0.50, Math.sin(theta) > 0 ? 1.25 : 1.12, frontAngle);
  // Very shallow, lengthwise flow; avoid row-to-row bumps or checkerboard facets.
  const ridge = 1 + 0.005 * Math.cos(theta * 4) + 0.0025 * Math.cos(theta * 8 + 0.2);
  const asymmetry = 0.18 * Math.sin(theta) * (1 - rowT);
  const tuckAlongLength = smoothstep(0.36, 0.64, rowT) * (1 - smoothstep(0.87, 1, rowT));
  const earTuck = Math.exp(-Math.pow((theta - Math.PI / 2) / 0.38, 2)) * 0.65 * tuckAlongLength;
  const y = ring.y + opening * (ring.front - ring.y) + asymmetry;
  return addVertex([
    Math.sin(theta) * ring.x * ridge - 1.1 * (1 - rowT) - earTuck,
    y,
    Math.cos(theta) * ring.z * ridge - 0.2 - earTuck * 1.1,
  ]);
}));
const innerTop = addVertex([-1.1, 11.88, -0.2]);
const inner = outer.map((ring, row) => ring.map(index => {
  const [x, y, z] = vertices[index - 1];
  return addVertex([x * 0.967, y + (row === rings.length - 1 ? 0.24 : -0.28), (z + 0.2) * 0.967 - 0.2]);
}));

function triangle(indices, uv, material, group) {
  faces.push({ indices, uv, material, group });
}
function materialAt(column) {
  // A column keeps one near-identical tone all the way down the hair.
  // The minor variations suggest longitudinal flow, never alternating face patches.
  const theta = (column + 0.5) / segments * Math.PI * 2;
  const tone = 0.65 * Math.sin(theta * 3 + 0.3) + 0.35 * Math.cos(theta * 7 - 0.2);
  return tone > 0.45 ? 'SoftHighlight' : tone > -0.35 ? 'Cocoa' : 'Espresso';
}
function surface(top, layers, reverse) {
  const group = reverse ? 'inner_shell' : 'outer_hair';
  function emit(indices, uv, material) {
    if (reverse) { indices = [indices[0], indices[2], indices[1]]; uv = [uv[0], uv[2], uv[1]]; }
    triangle(indices, uv, reverse ? 'DeepShade' : material, group);
  }
  for (let column = 0; column < segments; column++) {
    const next = (column + 1) % segments;
    const u0 = column / segments;
    const u1 = (column + 1) / segments;
    emit([top, layers[0][column], layers[0][next]], [[(u0 + u1) / 2, 1], [u0, 0.88], [u1, 0.88]], materialAt(column));
    for (let row = 0; row < layers.length - 1; row++) {
      const a = layers[row][column];
      const b = layers[row + 1][column];
      const c = layers[row + 1][next];
      const d = layers[row][next];
      const v0 = 0.88 * (1 - row / (layers.length - 1));
      const v1 = 0.88 * (1 - (row + 1) / (layers.length - 1));
      const material = materialAt(column);
      emit([a, b, c], [[u0, v0], [u0, v1], [u1, v1]], material);
      emit([a, c, d], [[u0, v0], [u1, v1], [u1, v0]], material);
    }
  }
}
surface(outerTop, outer, false);
surface(innerTop, inner, true);
const last = rings.length - 1;
for (let column = 0; column < segments; column++) {
  const next = (column + 1) % segments;
  const u0 = column / segments;
  const u1 = (column + 1) / segments;
  // Close the shell at the face opening and bob hem, with opposite edge winding.
  triangle([outer[last][column], inner[last][column], inner[last][next]], [[u0, 0], [u0, 1], [u1, 1]], 'DeepShade', 'hem_rim');
  triangle([outer[last][column], inner[last][next], outer[last][next]], [[u0, 0], [u1, 1], [u1, 0]], 'DeepShade', 'hem_rim');
}

const subtract = (a, b) => a.map((value, axis) => value - b[axis]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function normal(indices) {
  const [a, b, c] = indices.map(index => vertices[index - 1]);
  const vector = cross(subtract(b, a), subtract(c, a));
  const length = Math.hypot(...vector);
  if (!Number.isFinite(length) || length < 1e-8) throw new Error('Degenerate or non-finite triangle');
  return vector.map(value => value / length);
}
// Accumulate the unnormalised cross product (twice triangle area) at each source
// vertex. Shared OBJ normal indices keep the same smooth normal across UV/material seams.
function areaWeightedNormals() {
  const sums = vertices.map(() => [0, 0, 0]);
  for (const face of faces) {
    const [a, b, c] = face.indices.map(index => vertices[index - 1]);
    const vector = cross(subtract(b, a), subtract(c, a));
    for (const index of face.indices) for (let axis = 0; axis < 3; axis++) sums[index - 1][axis] += vector[axis];
  }
  return sums.map(vector => {
    const length = Math.hypot(...vector);
    if (!Number.isFinite(length) || length < 1e-8) throw new Error('Invalid smooth vertex normal');
    return vector.map(value => value / length);
  });
}
const vertexNormals = areaWeightedNormals();
function validate() {
  const edges = new Map();
  const directed = new Map();
  let minArea = Infinity;
  for (const vertex of vertices) {
    if (vertex.length !== 3 || vertex.some(value => !Number.isFinite(value))) throw new Error('Non-finite vertex');
  }
  for (const face of faces) {
    if (face.indices.length !== 3 || new Set(face.indices).size !== 3 || face.indices.some(index => !Number.isInteger(index) || index < 1 || index > vertices.length)) throw new Error('Invalid face index');
    if (!materialNames.includes(face.material)) throw new Error('Unknown material');
    if (face.uv.length !== 3 || face.uv.some(uv => uv.length !== 2 || uv.some(value => !Number.isFinite(value) || value < 0 || value > 1))) throw new Error('Invalid UV');
    normal(face.indices);
    const [a, b, c] = face.indices.map(index => vertices[index - 1]);
    const area = Math.hypot(...cross(subtract(b, a), subtract(c, a))) / 2;
    minArea = Math.min(minArea, area);
    face.indices.forEach((a, index) => {
      const b = face.indices[(index + 1) % 3];
      const key = a < b ? a + ':' + b : b + ':' + a;
      edges.set(key, (edges.get(key) || 0) + 1);
      directed.set(a + ':' + b, (directed.get(a + ':' + b) || 0) + 1);
    });
  }
  for (const [key, uses] of edges) {
    if (uses !== 2) throw new Error('Non-manifold edge: ' + key);
    const [a, b] = key.split(':');
    if (directed.get(a + ':' + b) !== 1 || directed.get(b + ':' + a) !== 1) throw new Error('Inconsistent winding: ' + key);
  }
  if (vertexNormals.length !== vertices.length || vertexNormals.some(vector => vector.some(value => !Number.isFinite(value)) || Math.abs(Math.hypot(...vector) - 1) > 1e-8)) throw new Error('Invalid normal count or length');
  if (faces.length > 5000) throw new Error('Mobile triangle budget exceeded');
  const bounds = [0, 1, 2].map(axis => ({ min: Math.min(...vertices.map(vertex => vertex[axis])), max: Math.max(...vertices.map(vertex => vertex[axis])) }));
  return {
    asset: 'LOOKBOM original smooth bob authoring mesh',
    modelVersion: 2,
    angularSegments: segments, baseRings: baseRings.length, sampledRings: rings.length,
    ringInterpolation: 'uniform_Catmull_Rom_3_samples_per_span',
    styleId: 'bob',
    styleName: '슬릭 보브',
    designReference: 'Existing LOOKBOM web/assets/style-bob.webp, visual silhouette review only; no pixels embedded',
    status: 'geometry_validated_editor_and_device_unverified',
    units: 'centimeter_artist_convention_obj_has_no_unit_metadata',
    vertices: vertices.length, triangles: faces.length, uvCoordinates: faces.length * 3,
    normals: vertexNormals.length, smoothingGroup: 1,
    normalMethod: 'source_vertex_area_weighted', finiteUnitNormals: true,
    materialVariation: 'subtle_longitudinal_bands_no_row_checker',
    triangleBudget: 5000, withinTriangleBudget: true,
    finiteCoordinates: true, validIndices: true, nonDegenerateTriangles: true,
    minTriangleAreaCm2: Number(minArea.toFixed(8)),
    manifoldEdges: true, consistentEdgeWinding: true,
    eulerCharacteristic: vertices.length - edges.size + faces.length,
    boundsCm: { x: bounds[0], y: bounds[1], z: bounds[2] },
    externalAssets: [],
    notValidated: ['self_intersection', 'anatomical_fit', 'Lens_Studio_import', 'material_conversion', 'tracking', 'Camera_Kit_delivery', 'existing_hair_removal'],
  };
}

const report = validate();
const number = value => Math.abs(value) < 0.00000005 ? '0' : value.toFixed(6);
const lines = [
  '# LOOKBOM original procedural bob v2. Smooth normals; authoring source, not a published Lens.',
  '# 1 unit = 1 centimeter (artist convention; OBJ does not encode units).',
  '# +Y up; +Z forward; +X wearer right. Origin is an approximate head center.',
  '# No external geometry or textures. See README.md and LICENSE.txt.',
  'mtllib lookbom_bob.mtl', 'o LOOKBOM_Original_Bob', 's 1',
  ...vertices.map(vertex => 'v ' + vertex.map(number).join(' ')),
  ...faces.flatMap(face => face.uv.map(uv => 'vt ' + uv.map(number).join(' '))),
  ...vertexNormals.map(vector => 'vn ' + vector.map(number).join(' ')),
];
let previousMaterial;
let previousGroup;
faces.forEach((face, index) => {
  if (face.group !== previousGroup) { lines.push('g ' + face.group); previousGroup = face.group; }
  if (face.material !== previousMaterial) { lines.push('usemtl ' + face.material); previousMaterial = face.material; }
  lines.push('f ' + face.indices.map((vertex, corner) => vertex + '/' + (index * 3 + corner + 1) + '/' + vertex).join(' '));
});
const mtl = [
  '# Original espresso materials with subtle longitudinal tone variation. No external textures.',
  '# Lens Studio material conversion must be checked in the editor.',
  ...[
    ['Espresso', [0.120, 0.085, 0.065]],
    ['Cocoa', [0.123, 0.087, 0.066]],
    ['SoftHighlight', [0.126, 0.090, 0.069]],
    ['DeepShade', [0.108, 0.076, 0.058]],
  ].flatMap(([name, color]) => [
    'newmtl ' + name, 'Ka 0.030 0.025 0.020',
    'Kd ' + color.map(number).join(' '), 'Ks 0.240 0.210 0.190', 'Ns 64', 'd 1.0', 'illum 2', '',
  ]),
].join('\n');
await writeFile(resolve(output, 'lookbom_bob.obj'), lines.join('\n') + '\n', 'utf8');
await writeFile(resolve(output, 'lookbom_bob.mtl'), mtl + '\n', 'utf8');
await writeFile(resolve(output, 'geometry-validation.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
console.log(JSON.stringify({ modelVersion: report.modelVersion, rings: report.sampledRings, segments: report.angularSegments, vertices: report.vertices, triangles: report.triangles, normals: report.normals, status: report.status }));
