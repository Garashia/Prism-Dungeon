#include "prism/world_validator.hpp"

#include <cmath>
#include <queue>
#include <sstream>
#include <unordered_set>

namespace prism {

namespace {

bool is_finite_f(float v) {
    return std::isfinite(v);
}

std::string mask_to_label(uint32_t mask) {
    if (mask == 0) return "None";
    std::string out;
    auto add = [&](uint32_t bit, const char* name) {
        if ((mask & bit) != 0) {
            if (!out.empty()) out += "+";
            out += name;
        }
    };
    add(ABILITY_PRISM_DASH, "PrismDash");
    add(ABILITY_OPAL_WING, "OpalWing");
    add(ABILITY_CRYSTAL_CLAW, "CrystalClaw");
    add(ABILITY_PHASE_SHIFT, "PhaseShift");
    add(KEY_CORAL, "KeyCoral");
    add(KEY_ASTRAL, "KeyAstral");
    add(KEY_ABYSS, "KeyAbyss");
    return out;
}

} // namespace

ValidationReport validate_world(const WorldData& world, bool check_meshes) {
    ValidationReport rep;
    rep.total_rooms = static_cast<uint32_t>(world.rooms.size());
    rep.total_pois = static_cast<uint32_t>(world.pois.size());

    if (world.rooms.empty()) {
        rep.errors.push_back("World has no rooms.");
        return rep;
    }

    // 1. Check unintended room AABB overlaps (touching edges are valid seams).
    constexpr float EPS = 0.05f;
    for (size_t i = 0; i < world.rooms.size(); ++i) {
        const auto& a = world.rooms[i];
        if (a.x1 <= a.x0 || a.y1 <= a.y0) {
            rep.errors.push_back("Invalid room bounds: " + a.code);
        }
        for (size_t j = i + 1; j < world.rooms.size(); ++j) {
            const auto& b = world.rooms[j];
            bool overlap_x = (a.x0 < b.x1 - EPS) && (a.x1 > b.x0 + EPS);
            bool overlap_y = (a.y0 < b.y1 - EPS) && (a.y1 > b.y0 + EPS);
            if (overlap_x && overlap_y) {
                std::ostringstream os;
                os << "Room overlap detected: " << a.code << " <-> " << b.code;
                rep.errors.push_back(os.str());
            }
        }
    }

    // 2. Verify portal seams lie on shared boundaries and count shortcuts.
    for (const auto& p : world.portals) {
        if (p.from_room >= world.rooms.size() || p.to_room >= world.rooms.size()) {
            rep.errors.push_back("Portal references out-of-range room id.");
            rep.portal_seams_valid = false;
            continue;
        }
        if (p.is_shortcut) rep.shortcut_count++;

        const auto& a = world.rooms[p.from_room];
        const auto& b = world.rooms[p.to_room];
        bool touches = false;
        if (p.horizontal) {
            bool shared_right = std::fabs(a.x1 - b.x0) < 0.25f && std::fabs(p.anchor.x - a.x1) < 0.5f;
            bool shared_left  = std::fabs(a.x0 - b.x1) < 0.25f && std::fabs(p.anchor.x - a.x0) < 0.5f;
            bool y_in_a = p.anchor.y >= a.y0 - 0.5f && p.anchor.y <= a.y1 + 0.5f;
            bool y_in_b = p.anchor.y >= b.y0 - 0.5f && p.anchor.y <= b.y1 + 0.5f;
            touches = (shared_right || shared_left) && y_in_a && y_in_b;
        } else {
            bool shared_top = std::fabs(a.y1 - b.y0) < 0.25f && std::fabs(p.anchor.y - a.y1) < 0.5f;
            bool shared_bot = std::fabs(a.y0 - b.y1) < 0.25f && std::fabs(p.anchor.y - a.y0) < 0.5f;
            bool x_in_a = p.anchor.x >= a.x0 - 0.5f && p.anchor.x <= a.x1 + 0.5f;
            bool x_in_b = p.anchor.x >= b.x0 - 0.5f && p.anchor.x <= b.x1 + 0.5f;
            touches = (shared_top || shared_bot) && x_in_a && x_in_b;
        }
        if (!touches) {
            std::ostringstream os;
            os << "Portal seam mismatch: " << a.code << " -> " << b.code
               << " at (" << p.anchor.x << ", " << p.anchor.y << ")";
            rep.errors.push_back(os.str());
            rep.portal_seams_valid = false;
        }
    }

    // 3. Metroidvania fixed-point reachability solver from Spawn room (id 0).
    uint32_t spawn_room = 0;
    for (const auto& r : world.rooms) {
        if (r.kind == RoomKind::Spawn) {
            spawn_room = r.id;
            break;
        }
    }

    uint32_t inventory = 0u;
    std::vector<bool> visited(world.rooms.size(), false);
    std::vector<bool> collected_poi(world.pois.size(), false);
    std::unordered_set<uint32_t> unlocked_gates;

    // Shortcut latches become opened once the destination side (to_room or from_room as noted) is reached.
    // Specifically: for ShortcutLatch, portal is open in BOTH directions once room_b (or latched side) is visited.
    std::vector<bool> opened_latches(world.portals.size(), false);

    bool changed = true;
    int iter = 0;
    while (changed && iter < 32) {
        changed = false;
        ++iter;
        rep.solver_iterations = static_cast<uint32_t>(iter);

        // BFS across rooms using current inventory + opened latches
        std::queue<uint32_t> q;
        std::vector<bool> iter_vis(world.rooms.size(), false);
        iter_vis[spawn_room] = true;
        q.push(spawn_room);

        while (!q.empty()) {
            uint32_t u = q.front();
            q.pop();
            if (!visited[u]) {
                visited[u] = true;
                changed = true;
            }
            for (size_t pi = 0; pi < world.portals.size(); ++pi) {
                const auto& p = world.portals[pi];
                bool can_go = false;
                uint32_t v = UINT32_MAX;

                if (p.from_room == u) {
                    v = p.to_room;
                    if (p.gate == GateKind::ShortcutLatch) {
                        can_go = opened_latches[pi];
                    } else if (p.gate == GateKind::OneWayDrop) {
                        can_go = true; // forward drop allowed
                    } else {
                        can_go = ((inventory & p.req_mask) == p.req_mask);
                    }
                } else if (p.to_room == u && (p.bidirectional || p.gate == GateKind::ShortcutLatch)) {
                    v = p.from_room;
                    if (p.gate == GateKind::ShortcutLatch) {
                        // Reaching the back side opens the latch forever!
                        if (!opened_latches[pi]) {
                            opened_latches[pi] = true;
                            changed = true;
                            rep.progression_steps.push_back(
                                "Shortcut unlocked: " + world.rooms[p.to_room].code + " -> " +
                                world.rooms[p.from_room].code);
                        }
                        can_go = true;
                    } else if (p.gate == GateKind::OneWayDrop) {
                        can_go = false;
                    } else {
                        can_go = ((inventory & p.req_mask) == p.req_mask);
                    }
                }

                if (can_go && v != UINT32_MAX) {
                    if (p.gate_id != UINT32_MAX) {
                        unlocked_gates.insert(p.gate_id);
                    }
                    if (!iter_vis[v]) {
                        iter_vis[v] = true;
                        q.push(v);
                    }
                }
            }
        }

        // Collect all reachable POIs inside visited rooms
        for (size_t i = 0; i < world.pois.size(); ++i) {
            const auto& poi = world.pois[i];
            if (collected_poi[i]) continue;
            if (!iter_vis[poi.room_id]) continue;
            if ((inventory & poi.req_mask) != poi.req_mask) continue;

            collected_poi[i] = true;
            if (poi.grant_mask != 0 && ((inventory & poi.grant_mask) != poi.grant_mask)) {
                inventory |= poi.grant_mask;
                changed = true;
                std::ostringstream os;
                os << "Wave " << iter << ": Acquired " << mask_to_label(poi.grant_mask)
                   << " in " << world.rooms[poi.room_id].code << " (" << poi.title_en << ")";
                rep.progression_steps.push_back(os.str());
            }
        }
    }

    for (bool v : visited) if (v) rep.reachable_rooms++;
    for (bool c : collected_poi) if (c) rep.reachable_pois++;
    rep.reachable_gates = static_cast<uint32_t>(unlocked_gates.size());

    // Graph cyclomatic complexity (loops = unique undirected edges - reachable vertices + 1)
    std::unordered_set<uint64_t> undirected_edges;
    for (const auto& p : world.portals) {
        uint32_t lo = std::min(p.from_room, p.to_room);
        uint32_t hi = std::max(p.from_room, p.to_room);
        undirected_edges.insert((static_cast<uint64_t>(lo) << 32) | hi);
    }
    if (undirected_edges.size() + 1 > rep.reachable_rooms) {
        rep.loop_count = static_cast<uint32_t>(undirected_edges.size() + 1 - rep.reachable_rooms);
    }

    uint32_t all_relics = ABILITY_PRISM_DASH | ABILITY_OPAL_WING | ABILITY_CRYSTAL_CLAW | ABILITY_PHASE_SHIFT;
    rep.all_relics_reachable = (inventory & all_relics) == all_relics;
    rep.all_keys_reachable = (inventory & ALL_KEYS_MASK) == ALL_KEYS_MASK;

    rep.boss_reachable = false;
    for (const auto& r : world.rooms) {
        if (!visited[r.id]) {
            rep.errors.push_back("Unreachable room: " + r.code + " (" + r.name_en + ")");
        }
        if (r.kind == RoomKind::FinalBoss && visited[r.id]) {
            rep.boss_reachable = true;
        }
    }
    if (!rep.all_relics_reachable) {
        rep.errors.push_back("Not all ability relics are reachable!");
    }
    if (!rep.all_keys_reachable) {
        rep.errors.push_back("Not all 3 Prism Keys are reachable!");
    }
    if (!rep.boss_reachable) {
        rep.errors.push_back("Final Boss Crown Sanctum is NOT reachable!");
    }

    for (size_t i = 0; i < world.pois.size(); ++i) {
        if (!collected_poi[i]) {
            rep.warnings.push_back("Unreachable POI: " + world.pois[i].title_en);
        }
    }

    // 4. Validate mesh buffers if requested
    if (check_meshes) {
        for (size_t li = 0; li < world.meshes.size(); ++li) {
            const auto& m = world.meshes[li];
            uint32_t vc = m.vertex_count();
            if (m.normals.size() != vc * 3 || m.colors.size() != vc * 3 ||
                m.uvs.size() != vc * 2 || m.extras.size() != vc * 4) {
                rep.errors.push_back("Attribute length mismatch on mesh layer " + std::to_string(li));
            }
            for (float f : m.positions) if (!is_finite_f(f)) rep.nan_vertices++;
            for (float f : m.normals)   if (!is_finite_f(f)) rep.nan_vertices++;
            for (float f : m.colors)    if (!is_finite_f(f)) rep.nan_vertices++;
            for (size_t ti = 0; ti + 2 < m.indices.size(); ti += 3) {
                uint32_t a = m.indices[ti];
                uint32_t b = m.indices[ti + 1];
                uint32_t c = m.indices[ti + 2];
                if (a >= vc || b >= vc || c >= vc || a == b || b == c || a == c) {
                    rep.bad_triangles++;
                }
            }
        }
        if (rep.nan_vertices > 0) {
            rep.errors.push_back("Found NaN/Inf vertex values: " + std::to_string(rep.nan_vertices));
        }
        if (rep.bad_triangles > 0) {
            rep.errors.push_back("Found invalid/degenerate index triangles: " + std::to_string(rep.bad_triangles));
        }
    }

    rep.passed = rep.errors.empty();
    return rep;
}

} // namespace prism
