/**
 * Compresses the GLB exports in public/models/ in place (EXT_meshopt_compression).
 *
 * Every triangle, node, transform and material is kept. Only number precision drops:
 * positions stay in metres with POSITION_BITS of mantissa, normals become NORMAL_BITS octahedral.
 * Positions are not quantized through node transforms (what gltfpack does by default), because
 * the scene code animates named nodes and its shaders read positions in metres.
 *
 * Usage: npm run models:compress        (run after any cad/build_*.py export)
 * Files that are already compressed are skipped, so precision is never lost twice.
 */
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MeshoptEncoder } from 'meshoptimizer/encoder';

const POSITION_BITS = 18;
const NORMAL_BITS = 12;
// three r170 bundles a decoder that only reads version 0 of the vertex format.
const CODEC_VERSION = 0;
const EXT = 'EXT_meshopt_compression';
const FLOAT = 5126;
const SHORT = 5122;
const TYPED_ARRAYS = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const COMPONENTS = { SCALAR: 1, VEC3: 3 };

const align4 = (n) => (n + 3) & ~3;

function readGlb(file) {
  if (file.toString('latin1', 0, 4) !== 'glTF') throw new Error('not a GLB file');
  const jsonLength = file.readUInt32LE(12);
  const binStart = 20 + jsonLength + 8;
  return {
    gltf: JSON.parse(file.toString('utf8', 20, 20 + jsonLength)),
    bin: file.subarray(binStart, binStart + file.readUInt32LE(20 + jsonLength)),
  };
}

function writeGlb(gltf, bin) {
  const json = Buffer.from(JSON.stringify(gltf));
  const jsonChunk = Buffer.alloc(align4(json.length), 0x20);
  json.copy(jsonChunk);
  const header = Buffer.alloc(20);
  header.write('glTF', 0, 'latin1');
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(28 + jsonChunk.length + bin.length, 8);
  header.writeUInt32LE(jsonChunk.length, 12);
  header.write('JSON', 16, 'latin1');
  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(bin.length, 0);
  binHeader.write('BIN\0', 4, 'latin1');
  return Buffer.concat([header, jsonChunk, binHeader, bin]);
}

function readAccessor(gltf, bin, index) {
  const accessor = gltf.accessors[index];
  const view = gltf.bufferViews[accessor.bufferView];
  const Type = TYPED_ARRAYS[accessor.componentType];
  if (view.byteStride || accessor.sparse || !Type) throw new Error('unsupported accessor layout');
  const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const length = accessor.count * COMPONENTS[accessor.type];
  const bytes = bin.subarray(start, start + length * Type.BYTES_PER_ELEMENT);
  return new Type(new Uint8Array(bytes).buffer);
}

function reorderVertices(source, remap, vertexCount, stride) {
  const result = new Float32Array(vertexCount * stride);
  remap.forEach((target, vertex) => {
    if (target === 0xffffffff) return;
    for (let k = 0; k < 3; k += 1) result[target * stride + k] = source[vertex * 3 + k];
  });
  return result;
}

function bounds(positions) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  positions.forEach((value, i) => {
    min[i % 3] = Math.min(min[i % 3], value);
    max[i % 3] = Math.max(max[i % 3], value);
  });
  return { min, max };
}

/** Value the decoder will reconstruct for each exponential-filtered 32-bit word. */
function decodeExp(filtered) {
  const words = new Int32Array(new Uint8Array(filtered).buffer);
  return Float32Array.from(words, (word) => ((word << 8) >> 8) * 2 ** (word >> 24));
}

function compress(file) {
  const { gltf, bin } = readGlb(file);
  if (gltf.extensionsUsed?.includes(EXT)) return null;
  if (gltf.extensionsUsed?.length || gltf.images || gltf.animations || gltf.skins) {
    throw new Error('only plain geometry exports from cad/ are supported');
  }

  const accessors = [];
  const bufferViews = [];
  const chunks = [];
  const seen = new Map();
  let compressedLength = 0;
  let decodedLength = 0;

  // Identical streams (such as repeated valves) are stored once.
  const addStream = (data, stride, mode, filter, accessor) => {
    const count = data.byteLength / stride;
    const encoded = Buffer.from(MeshoptEncoder.encodeGltfBuffer(data, count, stride, mode, CODEC_VERSION));
    const key = `${JSON.stringify(accessor)}:${encoded.toString('base64')}`;
    if (seen.has(key)) return seen.get(key);
    const extension = { buffer: 0, byteOffset: compressedLength, byteLength: encoded.length, byteStride: stride, count, mode };
    if (filter) extension.filter = filter;
    const isVertexData = mode === 'ATTRIBUTES';
    bufferViews.push({
      buffer: 1,
      byteOffset: decodedLength,
      byteLength: data.byteLength,
      ...(isVertexData && { byteStride: stride }),
      target: isVertexData ? 34962 : 34963,
      extensions: { [EXT]: extension },
    });
    accessors.push({ bufferView: bufferViews.length - 1, ...accessor });
    chunks.push(encoded, Buffer.alloc(align4(encoded.length) - encoded.length));
    compressedLength += align4(encoded.length);
    decodedLength += align4(data.byteLength);
    seen.set(key, accessors.length - 1);
    return accessors.length - 1;
  };

  for (const primitive of gltf.meshes.flatMap((mesh) => mesh.primitives)) {
    const names = Object.keys(primitive.attributes).sort().join();
    if (names !== 'NORMAL,POSITION' || (primitive.mode ?? 4) !== 4 || primitive.indices === undefined) {
      throw new Error(`unsupported primitive (${names})`);
    }
    const indices = Uint32Array.from(readAccessor(gltf, bin, primitive.indices));
    const [remap, vertexCount] = MeshoptEncoder.reorderMesh(indices, true, true); // also rewrites indices
    const position = reorderVertices(readAccessor(gltf, bin, primitive.attributes.POSITION), remap, vertexCount, 3);
    const normal = reorderVertices(readAccessor(gltf, bin, primitive.attributes.NORMAL), remap, vertexCount, 4);

    const positionData = MeshoptEncoder.encodeFilterExp(position, vertexCount, 12, POSITION_BITS, 'SharedVector');
    const normalData = MeshoptEncoder.encodeFilterOct(normal, vertexCount, 8, NORMAL_BITS);
    const small = vertexCount <= 65535;
    const indexArray = small ? Uint16Array.from(indices) : indices;
    const indexData = new Uint8Array(indexArray.buffer);

    primitive.attributes = {
      POSITION: addStream(positionData, 12, 'ATTRIBUTES', 'EXPONENTIAL', {
        componentType: FLOAT, count: vertexCount, type: 'VEC3', ...bounds(decodeExp(positionData)),
      }),
      NORMAL: addStream(normalData, 8, 'ATTRIBUTES', 'OCTAHEDRAL', {
        componentType: SHORT, normalized: true, count: vertexCount, type: 'VEC3',
      }),
    };
    primitive.indices = addStream(indexData, small ? 2 : 4, 'TRIANGLES', null, {
      componentType: small ? 5123 : 5125, count: indices.length, type: 'SCALAR',
    });
  }

  gltf.accessors = accessors;
  gltf.bufferViews = bufferViews;
  gltf.buffers = [
    { byteLength: compressedLength },
    { byteLength: decodedLength, extensions: { [EXT]: { fallback: true } } },
  ];
  gltf.extensionsUsed = [EXT, 'KHR_mesh_quantization'];
  gltf.extensionsRequired = [EXT, 'KHR_mesh_quantization'];
  return writeGlb(gltf, Buffer.concat(chunks));
}

await MeshoptEncoder.ready;
const modelsDir = fileURLToPath(new URL('../public/models/', import.meta.url));
const mb = (bytes) => `${(bytes / 1e6).toFixed(2)} MB`;
let total = 0;
for (const name of (await readdir(modelsDir)).filter((n) => n.endsWith('.glb')).sort()) {
  const target = path.join(modelsDir, name);
  const source = await readFile(target);
  const result = compress(source);
  if (result) await writeFile(target, result);
  total += (result ?? source).length;
  console.log(`${name}: ${result ? `${mb(source.length)} -> ${mb(result.length)}` : `${mb(source.length)}, already compressed`}`);
}
console.log(`total: ${mb(total)}`);
