#include "prism/prism_c_api.h"
#include "prism/exporter.hpp"
#include "prism/mesh_builder.hpp"
#include "prism/world_gen.hpp"
#include "prism/world_validator.hpp"

struct PrismContext {
    prism::WorldData world;
    prism::ExportBlobs blobs;
};

extern "C" {

PrismContext* prism_create(void) {
    return new PrismContext();
}

void prism_destroy(PrismContext* ctx) {
    delete ctx;
}

int prism_generate(PrismContext* ctx, uint64_t seed) {
    if (!ctx) return -1;
    ctx->world = prism::WorldData{};
    ctx->world.seed = seed;
    prism::build_world_layout(ctx->world);
    prism::build_world_meshes(ctx->world);
    ctx->world.validation = prism::validate_world(ctx->world, true);
    ctx->blobs = prism::serialize_world(ctx->world);
    return ctx->world.validation.passed ? 0 : 1;
}

const char* prism_get_meta_ptr(const PrismContext* ctx) {
    return ctx ? ctx->blobs.meta_json.c_str() : nullptr;
}
size_t prism_get_meta_size(const PrismContext* ctx) {
    return ctx ? ctx->blobs.meta_json.size() : 0;
}
const uint8_t* prism_get_mesh_bin_ptr(const PrismContext* ctx) {
    return ctx ? ctx->blobs.mesh_bin.data() : nullptr;
}
size_t prism_get_mesh_bin_size(const PrismContext* ctx) {
    return ctx ? ctx->blobs.mesh_bin.size() : 0;
}
const char* prism_get_graph_ptr(const PrismContext* ctx) {
    return ctx ? ctx->blobs.graph_json.c_str() : nullptr;
}
size_t prism_get_graph_size(const PrismContext* ctx) {
    return ctx ? ctx->blobs.graph_json.size() : 0;
}

} // extern "C"
