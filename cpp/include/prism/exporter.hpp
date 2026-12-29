#pragma once

#include "prism/types.hpp"
#include <cstdint>
#include <string>
#include <vector>

namespace prism {

struct ExportBlobs {
    std::string meta_json;
    std::string graph_json;
    std::vector<uint8_t> mesh_bin; // "PDMB" v1 packed Float32/Uint32 buffers
};

ExportBlobs serialize_world(const WorldData& world);
bool write_export_files(const ExportBlobs& blobs, const std::string& out_dir, std::string& err);

} // namespace prism
