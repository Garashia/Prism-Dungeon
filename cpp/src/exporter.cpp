#include "prism/exporter.hpp"

#include <cstring>
#include <fstream>
#include <iomanip>
#include <sstream>

namespace prism {

namespace {

std::string json_escape(const std::string& s) {
    std::string out;
    out.reserve(s.size() + 8);
    for (char c : s) {
        switch (c) {
            case '"': out += "\\\""; break;
            case '\\': out += "\\\\"; break;
            case '\n': out += "\\n"; break;
            case '\r': out += "\\r"; break;
            case '\t': out += "\\t"; break;
            default: out += c; break;
        }
    }
    return out;
}

void write_u32(std::vector<uint8_t>& buf, uint32_t v) {
    uint8_t b[4];
    std::memcpy(b, &v, 4);
    buf.insert(buf.end(), b, b + 4);
}

void write_f32_vec(std::vector<uint8_t>& buf, const std::vector<float>& vec) {
    if (vec.empty()) return;
    const uint8_t* ptr = reinterpret_cast<const uint8_t*>(vec.data());
    buf.insert(buf.end(), ptr, ptr + vec.size() * sizeof(float));
}

void write_u32_vec(std::vector<uint8_t>& buf, const std::vector<uint32_t>& vec) {
    if (vec.empty()) return;
    const uint8_t* ptr = reinterpret_cast<const uint8_t*>(vec.data());
    buf.insert(buf.end(), ptr, ptr + vec.size() * sizeof(uint32_t));
}

const char* layer_name(size_t i) {
    switch (i) {
        case 0: return "TerrainOpal";
        case 1: return "DraperyCurtain";
        case 2: return "CoralFlora";
        case 3: return "ForegroundDark";
        case 4: return "BackgroundVault";
        case 5: return "RiverSurface";
        case 6: return "CrystalAccent";
        default: return "Unknown";
    }
}

void write_color_json(std::ostringstream& os, const Color3& c) {
    os << "[" << c.r << "," << c.g << "," << c.b << "]";
}

} // namespace

ExportBlobs serialize_world(const WorldData& w) {
    ExportBlobs out;

    // 1. Pack binary mesh blob ("PDMB" v1) for zero-parse Three.js BufferAttribute loading
    auto& bin = out.mesh_bin;
    size_t est_bytes = 256;
    for (const auto& m : w.meshes) {
        est_bytes += (m.positions.size() + m.normals.size() + m.colors.size() + m.uvs.size() + m.extras.size()) * 4
                   + m.indices.size() * 4 + 16;
    }
    bin.reserve(est_bytes);

    bin.push_back('P'); bin.push_back('D'); bin.push_back('M'); bin.push_back('B');
    write_u32(bin, 1u); // version
    write_u32(bin, static_cast<uint32_t>(w.meshes.size()));
    write_u32(bin, 0u); // reserved

    for (size_t i = 0; i < w.meshes.size(); ++i) {
        const auto& m = w.meshes[i];
        write_u32(bin, static_cast<uint32_t>(i));
        write_u32(bin, m.vertex_count());
        write_u32(bin, static_cast<uint32_t>(m.indices.size()));
        write_u32(bin, 0u);
        write_f32_vec(bin, m.positions);
        write_f32_vec(bin, m.normals);
        write_f32_vec(bin, m.colors);
        write_f32_vec(bin, m.uvs);
        write_f32_vec(bin, m.extras);
        write_u32_vec(bin, m.indices);
    }

    // 2. Serialize world_meta.json (compact, complete runtime gameplay/render descriptor)
    std::ostringstream os;
    os << std::fixed << std::setprecision(3);
    os << "{\n";
    os << "  \"format\": \"prism-dungeon-meta\",\n";
    os << "  \"version\": " << w.version << ",\n";
    os << "  \"seed\": \"" << w.seed << "\",\n";
    os << "  \"spawn\": [" << w.spawn_pos.x << "," << w.spawn_pos.y << "],\n";

    os << "  \"physics\": {"
       << "\"gravity\":" << w.physics.gravity
       << ",\"runSpeed\":" << w.physics.run_speed
       << ",\"jumpSpeed\":" << w.physics.jump_speed
       << ",\"doubleJumpSpeed\":" << w.physics.double_jump_speed
       << ",\"dashSpeed\":" << w.physics.dash_speed
       << ",\"dashDuration\":" << w.physics.dash_duration
       << ",\"playerWidth\":" << w.physics.player_width
       << ",\"playerHeight\":" << w.physics.player_height
       << "},\n";

    os << "  \"meshLayers\": [\n";
    uint32_t total_verts = 0, total_tris = 0;
    for (size_t i = 0; i < w.meshes.size(); ++i) {
        total_verts += w.meshes[i].vertex_count();
        total_tris += w.meshes[i].triangle_count();
        os << "    {\"id\":" << i << ",\"name\":\"" << layer_name(i)
           << "\",\"vertices\":" << w.meshes[i].vertex_count()
           << ",\"triangles\":" << w.meshes[i].triangle_count() << "}"
           << (i + 1 < w.meshes.size() ? "," : "") << "\n";
    }
    os << "  ],\n";

    os << "  \"stats\": {"
       << "\"rooms\":" << w.rooms.size()
       << ",\"portals\":" << w.portals.size()
       << ",\"gates\":" << w.gates.size()
       << ",\"colliders\":" << w.colliders.size()
       << ",\"pois\":" << w.pois.size()
       << ",\"vertices\":" << total_verts
       << ",\"triangles\":" << total_tris
       << ",\"meshBytes\":" << bin.size()
       << ",\"loops\":" << w.validation.loop_count
       << ",\"shortcuts\":" << w.validation.shortcut_count
       << ",\"solverPassed\":" << (w.validation.passed ? "true" : "false")
       << ",\"solverIterations\":" << w.validation.solver_iterations
       << "},\n";

    os << "  \"biomes\": [\n";
    for (size_t i = 0; i < w.biomes.size(); ++i) {
        const auto& b = w.biomes[i];
        os << "    {\"id\":" << i
           << ",\"nameEn\":\"" << json_escape(b.name_en)
           << "\",\"nameJa\":\"" << json_escape(b.name_ja)
           << "\",\"topRim\":"; write_color_json(os, b.top_rim);
        os << ",\"midOpal\":"; write_color_json(os, b.mid_opal);
        os << ",\"deepWall\":"; write_color_json(os, b.deep_wall);
        os << ",\"accentGlow\":"; write_color_json(os, b.accent_glow);
        os << ",\"fogColor\":"; write_color_json(os, b.fog_color);
        os << ",\"lightTop\":"; write_color_json(os, b.light_top);
        os << ",\"lightBottom\":"; write_color_json(os, b.light_bottom);
        os << ",\"fogDensity\":" << b.fog_density << "}"
           << (i + 1 < w.biomes.size() ? "," : "") << "\n";
    }
    os << "  ],\n";

    os << "  \"rooms\": [\n";
    for (size_t i = 0; i < w.rooms.size(); ++i) {
        const auto& r = w.rooms[i];
        os << "    {\"id\":" << r.id
           << ",\"code\":\"" << r.code
           << "\",\"nameJa\":\"" << json_escape(r.name_ja)
           << "\",\"nameEn\":\"" << json_escape(r.name_en)
           << "\",\"biome\":" << static_cast<uint32_t>(r.biome)
           << ",\"kind\":" << static_cast<uint32_t>(r.kind)
           << ",\"x0\":" << r.x0 << ",\"y0\":" << r.y0
           << ",\"x1\":" << r.x1 << ",\"y1\":" << r.y1
           << ",\"hero\":" << (r.has_hero_vista ? "true" : "false")
           << ",\"discovered\":" << (r.discovered_default ? "true" : "false")
           << "}" << (i + 1 < w.rooms.size() ? "," : "") << "\n";
    }
    os << "  ],\n";

    os << "  \"portals\": [\n";
    for (size_t i = 0; i < w.portals.size(); ++i) {
        const auto& p = w.portals[i];
        os << "    {\"id\":" << p.id
           << ",\"from\":" << p.from_room
           << ",\"to\":" << p.to_room
           << ",\"x\":" << p.anchor.x << ",\"y\":" << p.anchor.y
           << ",\"horiz\":" << (p.horizontal ? "true" : "false")
           << ",\"span\":" << p.opening_span
           << ",\"gate\":" << static_cast<uint32_t>(p.gate)
           << ",\"req\":" << p.req_mask
           << ",\"bidir\":" << (p.bidirectional ? "true" : "false")
           << ",\"shortcut\":" << (p.is_shortcut ? "true" : "false")
           << ",\"gateId\":" << (p.gate_id == UINT32_MAX ? -1 : static_cast<int>(p.gate_id))
           << ",\"note\":\"" << json_escape(p.note) << "\"}"
           << (i + 1 < w.portals.size() ? "," : "") << "\n";
    }
    os << "  ],\n";

    os << "  \"gates\": [\n";
    for (size_t i = 0; i < w.gates.size(); ++i) {
        const auto& g = w.gates[i];
        os << "    {\"id\":" << g.id
           << ",\"roomA\":" << g.room_a << ",\"roomB\":" << g.room_b
           << ",\"kind\":" << static_cast<uint32_t>(g.kind)
           << ",\"x\":" << g.pos.x << ",\"y\":" << g.pos.y
           << ",\"w\":" << g.width << ",\"h\":" << g.height
           << ",\"req\":" << g.req_mask
           << ",\"vertical\":" << (g.vertical ? "true" : "false")
           << ",\"label\":\"" << json_escape(g.label) << "\"}"
           << (i + 1 < w.gates.size() ? "," : "") << "\n";
    }
    os << "  ],\n";

    os << "  \"colliders\": [\n";
    for (size_t i = 0; i < w.colliders.size(); ++i) {
        const auto& c = w.colliders[i];
        os << "    [" << c.room_id << "," << static_cast<uint32_t>(c.kind)
           << "," << c.a.x << "," << c.a.y << "," << c.b.x << "," << c.b.y
           << "," << (c.gate_id == UINT32_MAX ? -1 : static_cast<int>(c.gate_id)) << "]"
           << (i + 1 < w.colliders.size() ? "," : "") << "\n";
    }
    os << "  ],\n";

    os << "  \"pois\": [\n";
    for (size_t i = 0; i < w.pois.size(); ++i) {
        const auto& p = w.pois[i];
        os << "    {\"id\":" << p.id
           << ",\"room\":" << p.room_id
           << ",\"kind\":" << static_cast<uint32_t>(p.kind)
           << ",\"x\":" << p.pos.x << ",\"y\":" << p.pos.y
           << ",\"grant\":" << p.grant_mask
           << ",\"req\":" << p.req_mask
           << ",\"titleJa\":\"" << json_escape(p.title_ja)
           << "\",\"titleEn\":\"" << json_escape(p.title_en) << "\"}"
           << (i + 1 < w.pois.size() ? "," : "") << "\n";
    }
    os << "  ],\n";

    os << "  \"lightShafts\": [\n";
    for (size_t i = 0; i < w.light_shafts.size(); ++i) {
        const auto& ls = w.light_shafts[i];
        os << "    {\"room\":" << ls.room_id
           << ",\"top\":[" << ls.top_pos.x << "," << ls.top_pos.y << "," << ls.top_pos.z << "]"
           << ",\"bottom\":[" << ls.bottom_pos.x << "," << ls.bottom_pos.y << "," << ls.bottom_pos.z << "]"
           << ",\"rTop\":" << ls.top_radius << ",\"rBot\":" << ls.bottom_radius
           << ",\"cTop\":"; write_color_json(os, ls.color_top);
        os << ",\"cBot\":"; write_color_json(os, ls.color_bottom);
        os << ",\"intensity\":" << ls.intensity << "}"
           << (i + 1 < w.light_shafts.size() ? "," : "") << "\n";
    }
    os << "  ],\n";

    os << "  \"dripPoints\": [\n";
    for (size_t i = 0; i < w.drip_points.size(); ++i) {
        const auto& dp = w.drip_points[i];
        os << "    {\"room\":" << dp.room_id
           << ",\"origin\":[" << dp.origin.x << "," << dp.origin.y << "," << dp.origin.z << "]"
           << ",\"fallY\":" << dp.fall_y
           << ",\"color\":"; write_color_json(os, dp.color);
        os << ",\"rate\":" << dp.rate << ",\"scale\":" << dp.scale << "}"
           << (i + 1 < w.drip_points.size() ? "," : "") << "\n";
    }
    os << "  ],\n";

    os << "  \"validation\": {\n"
       << "    \"passed\": " << (w.validation.passed ? "true" : "false") << ",\n"
       << "    \"reachableRooms\": " << w.validation.reachable_rooms << ",\n"
       << "    \"totalRooms\": " << w.validation.total_rooms << ",\n"
       << "    \"reachablePois\": " << w.validation.reachable_pois << ",\n"
       << "    \"totalPois\": " << w.validation.total_pois << ",\n"
       << "    \"loopCount\": " << w.validation.loop_count << ",\n"
       << "    \"shortcutCount\": " << w.validation.shortcut_count << ",\n"
       << "    \"bossReachable\": " << (w.validation.boss_reachable ? "true" : "false") << ",\n"
       << "    \"allRelicsReachable\": " << (w.validation.all_relics_reachable ? "true" : "false") << ",\n"
       << "    \"allKeysReachable\": " << (w.validation.all_keys_reachable ? "true" : "false") << ",\n"
       << "    \"progressionSteps\": [";
    for (size_t i = 0; i < w.validation.progression_steps.size(); ++i) {
        os << "\"" << json_escape(w.validation.progression_steps[i]) << "\""
           << (i + 1 < w.validation.progression_steps.size() ? "," : "");
    }
    os << "]\n  }\n}\n";

    out.meta_json = os.str();

    // 3. Dedicated debug/inspection world_graph.json
    std::ostringstream gs;
    gs << "{\n"
       << "  \"seed\": \"" << w.seed << "\",\n"
       << "  \"passed\": " << (w.validation.passed ? "true" : "false") << ",\n"
       << "  \"errors\": [";
    for (size_t i = 0; i < w.validation.errors.size(); ++i) {
        gs << "\"" << json_escape(w.validation.errors[i]) << "\""
           << (i + 1 < w.validation.errors.size() ? "," : "");
    }
    gs << "],\n  \"warnings\": [";
    for (size_t i = 0; i < w.validation.warnings.size(); ++i) {
        gs << "\"" << json_escape(w.validation.warnings[i]) << "\""
           << (i + 1 < w.validation.warnings.size() ? "," : "");
    }
    gs << "],\n  \"progression\": [\n";
    for (size_t i = 0; i < w.validation.progression_steps.size(); ++i) {
        gs << "    \"" << json_escape(w.validation.progression_steps[i]) << "\""
           << (i + 1 < w.validation.progression_steps.size() ? "," : "") << "\n";
    }
    gs << "  ]\n}\n";
    out.graph_json = gs.str();

    return out;
}

bool write_export_files(const ExportBlobs& blobs, const std::string& out_dir, std::string& err) {
    auto write_text = [&](const std::string& path, const std::string& data) -> bool {
        std::ofstream f(path, std::ios::binary);
        if (!f) { err = "Failed to open for write: " + path; return false; }
        f.write(data.data(), static_cast<std::streamsize>(data.size()));
        return true;
    };
    auto write_bin = [&](const std::string& path, const std::vector<uint8_t>& data) -> bool {
        std::ofstream f(path, std::ios::binary);
        if (!f) { err = "Failed to open for write: " + path; return false; }
        f.write(reinterpret_cast<const char*>(data.data()), static_cast<std::streamsize>(data.size()));
        return true;
    };

    return write_text(out_dir + "/world_meta.json", blobs.meta_json) &&
           write_text(out_dir + "/world_graph.json", blobs.graph_json) &&
           write_bin(out_dir + "/world_meshes.bin", blobs.mesh_bin);
}

} // namespace prism
