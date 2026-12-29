import * as THREE from 'three';

/**
 * Zero-parse loader for C++20 "PDMB" v1 binary geometry blobs.
 * The same parsePdmbBuffer(arrayBuffer) contract works seamlessly whether the bytes
 * come from a pre-exported file (./data/world_meshes.bin) OR directly from an
 * Emscripten Wasm heap view: Module.HEAPU8.buffer slice!
 */
export function parsePdmbBuffer(arrayBuffer) {
  const view = new DataView(arrayBuffer);
  const magic =
    String.fromCharCode(view.getUint8(0)) +
    String.fromCharCode(view.getUint8(1)) +
    String.fromCharCode(view.getUint8(2)) +
    String.fromCharCode(view.getUint8(3));

  if (magic !== 'PDMB') {
    throw new Error(`Invalid mesh magic "${magic}" (expected "PDMB")`);
  }

  const version = view.getUint32(4, true);
  if (version !== 1) {
    throw new Error(`Unsupported PDMB version ${version}`);
  }
  const layerCount = view.getUint32(8, true);
  let offset = 16;

  const layers = [];
  for (let i = 0; i < layerCount; i++) {
    const layerId = view.getUint32(offset, true);
    const vertexCount = view.getUint32(offset + 4, true);
    const indexCount = view.getUint32(offset + 8, true);
    offset += 16;

    const posLen = vertexCount * 3;
    const normLen = vertexCount * 3;
    const colLen = vertexCount * 3;
    const uvLen = vertexCount * 2;
    const extraLen = vertexCount * 4;

    const positions = new Float32Array(arrayBuffer, offset, posLen);
    offset += posLen * 4;
    const normals = new Float32Array(arrayBuffer, offset, normLen);
    offset += normLen * 4;
    const colors = new Float32Array(arrayBuffer, offset, colLen);
    offset += colLen * 4;
    const uvs = new Float32Array(arrayBuffer, offset, uvLen);
    offset += uvLen * 4;
    const extras = new Float32Array(arrayBuffer, offset, extraLen);
    offset += extraLen * 4;
    const indices = new Uint32Array(arrayBuffer, offset, indexCount);
    offset += indexCount * 4;

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geom.setAttribute('aExtra', new THREE.BufferAttribute(extras, 4));
    geom.setIndex(new THREE.BufferAttribute(indices, 1));
    geom.computeBoundingSphere();

    layers.push({ id: layerId, geometry: geom, vertexCount, indexCount });
  }

  return layers;
}

export async function loadPrismWorld(baseUrl = './data', onProgress = null) {
  onProgress?.('メタデータ (world_meta.json) を読込中…');
  const metaRes = await fetch(`${baseUrl}/world_meta.json`);
  if (!metaRes.ok) throw new Error(`Failed to fetch world_meta.json (${metaRes.status})`);
  const meta = await metaRes.json();

  onProgress?.(`3Dメッシュバイナリ (${Math.round(meta.stats.meshBytes / 1024)} KB) を展開中…`);
  const binRes = await fetch(`${baseUrl}/world_meshes.bin`);
  if (!binRes.ok) throw new Error(`Failed to fetch world_meshes.bin (${binRes.status})`);
  const binBuf = await binRes.arrayBuffer();

  const layers = parsePdmbBuffer(binBuf);
  return { meta, layers };
}

/**
 * Future Wasm hook: pass an initialized Emscripten module built with -DPRISM_BUILD_WASM=ON
 */
export function loadFromWasmModule(Module, seed = 20261229) {
  const ctx = Module._prism_create();
  Module._prism_generate(ctx, BigInt(seed));
  const metaPtr = Module._prism_get_meta_ptr(ctx);
  const metaLen = Module._prism_get_meta_size(ctx);
  const metaStr = new TextDecoder().decode(new Uint8Array(Module.HEAPU8.buffer, metaPtr, metaLen));
  const meta = JSON.parse(metaStr);

  const binPtr = Module._prism_get_mesh_bin_ptr(ctx);
  const binLen = Module._prism_get_mesh_bin_size(ctx);
  const binCopy = Module.HEAPU8.slice(binPtr, binPtr + binLen).buffer;
  Module._prism_destroy(ctx);

  return { meta, layers: parsePdmbBuffer(binCopy) };
}
