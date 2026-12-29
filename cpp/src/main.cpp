#include "prism/exporter.hpp"
#include "prism/mesh_builder.hpp"
#include "prism/world_gen.hpp"
#include "prism/world_validator.hpp"

#include <cstdlib>
#include <filesystem>
#include <iostream>
#include <string>

int main(int argc, char** argv) {
    uint64_t seed = 20261229ULL;
    std::string out_dir = "../web/public/data";

    for (int i = 1; i < argc; ++i) {
        std::string arg = argv[i];
        if (arg == "--seed" && i + 1 < argc) {
            seed = std::strtoull(argv[++i], nullptr, 10);
        } else if (arg == "--out" && i + 1 < argc) {
            out_dir = argv[++i];
        }
    }

    std::filesystem::create_directories(out_dir);

    prism::WorldData world;
    world.seed = seed;

    std::cout << "[PrismGen] Generating 40-room 3D Metroidvania (seed=" << seed << ")...\n";
    prism::build_world_layout(world);
    prism::build_world_meshes(world);
    world.validation = prism::validate_world(world, true);

    const auto& v = world.validation;
    std::cout << "[PrismGen] Solver: " << (v.passed ? "PASS" : "FAIL")
              << " | Rooms: " << v.reachable_rooms << "/" << v.total_rooms
              << " | POIs: " << v.reachable_pois << "/" << v.total_pois
              << " | Loops: " << v.loop_count
              << " | Shortcuts: " << v.shortcut_count
              << " | Waves: " << v.solver_iterations << "\n";

    std::cout << "[PrismGen] Progression:\n";
    for (const auto& step : v.progression_steps) {
        std::cout << "  - " << step << "\n";
    }
    if (!v.warnings.empty()) {
        std::cout << "[PrismGen] Warnings:\n";
        for (const auto& w : v.warnings) std::cout << "  ! " << w << "\n";
    }
    if (!v.errors.empty()) {
        std::cerr << "[PrismGen] Errors:\n";
        for (const auto& e : v.errors) std::cerr << "  x " << e << "\n";
    }

    auto blobs = prism::serialize_world(world);
    std::string err;
    if (!prism::write_export_files(blobs, out_dir, err)) {
        std::cerr << "[PrismGen] Export error: " << err << "\n";
        return 2;
    }

    uint32_t total_verts = 0, total_tris = 0;
    for (const auto& m : world.meshes) {
        total_verts += m.vertex_count();
        total_tris += m.triangle_count();
    }
    std::cout << "[PrismGen] Exported to " << out_dir << "\n"
              << "  Vertices: " << total_verts << " | Triangles: " << total_tris << "\n"
              << "  world_meshes.bin: " << (blobs.mesh_bin.size() / 1024) << " KB\n"
              << "  world_meta.json:  " << (blobs.meta_json.size() / 1024) << " KB\n";

    return v.passed ? 0 : 1;
}
