#pragma once

#include <cstddef>
#include <cstdint>

#ifdef __cplusplus
extern "C" {
#endif

// Opaque handle so Three.js can load via Emscripten Wasm directly in the future:
//   const ctx = Module._prism_create();
//   Module._prism_generate(ctx, BigInt(seed));
//   const binPtr = Module._prism_get_mesh_bin_ptr(ctx);
//   const binLen = Module._prism_get_mesh_bin_size(ctx);
//   const view = new Uint8Array(Module.HEAPU8.buffer, binPtr, binLen);
typedef struct PrismContext PrismContext;

PrismContext* prism_create(void);
void prism_destroy(PrismContext* ctx);
int prism_generate(PrismContext* ctx, uint64_t seed);

const char* prism_get_meta_ptr(const PrismContext* ctx);
size_t prism_get_meta_size(const PrismContext* ctx);

const uint8_t* prism_get_mesh_bin_ptr(const PrismContext* ctx);
size_t prism_get_mesh_bin_size(const PrismContext* ctx);

const char* prism_get_graph_ptr(const PrismContext* ctx);
size_t prism_get_graph_size(const PrismContext* ctx);

#ifdef __cplusplus
}
#endif
