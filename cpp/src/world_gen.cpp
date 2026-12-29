#include "prism/world_gen.hpp"
#include "prism/noise.hpp"

#include <algorithm>
#include <cmath>

namespace prism {

std::array<BiomePalette, 7> make_all_biome_palettes() {
    std::array<BiomePalette, 7> p;

    // 0: Dawn Terrace — directly mirrors the reference image!
    p[0] = {
        BiomeId::DawnTerrace, "Dawn Terrace", "暁の段丘",
        {1.00f, 0.88f, 0.72f}, // Sunlit champagne/peach top rim
        {0.89f, 0.56f, 0.78f}, // Iridescent rose-lilac opal mid
        {0.20f, 0.11f, 0.24f}, // Deep dark plum-indigo frame
        {0.34f, 0.94f, 0.88f}, // Glowing cyan crystal pouch accent
        {0.20f, 0.11f, 0.34f}, // Violet atmospheric fog
        {1.00f, 0.95f, 0.78f}, // Golden-white skylight top
        {0.44f, 0.90f, 0.94f}, // Cyan-aqua skylight bottom
        0.0038f
    };
    // 1: Rose Coral Atrium
    p[1] = {
        BiomeId::CoralAtrium, "Coral Atrium", "珊瑚の吹抜",
        {1.00f, 0.80f, 0.62f},
        {0.93f, 0.42f, 0.60f},
        {0.22f, 0.08f, 0.18f},
        {1.00f, 0.68f, 0.38f},
        {0.24f, 0.09f, 0.24f},
        {1.00f, 0.86f, 0.62f},
        {0.96f, 0.48f, 0.68f},
        0.0041f
    };
    // 2: Azure Drip Grotto
    p[2] = {
        BiomeId::AzureGrotto, "Azure Grotto", "蒼雫の鍾乳洞",
        {0.78f, 0.98f, 0.96f},
        {0.28f, 0.72f, 0.92f},
        {0.08f, 0.13f, 0.28f},
        {0.42f, 1.00f, 0.82f},
        {0.09f, 0.14f, 0.32f},
        {0.76f, 0.98f, 1.00f},
        {0.34f, 0.92f, 0.80f},
        0.0043f
    };
    // 3: Opal Canopy Spire
    p[3] = {
        BiomeId::OpalSpire, "Opal Spire", "オパールの天塔",
        {1.00f, 0.96f, 0.86f},
        {0.78f, 0.80f, 0.98f},
        {0.18f, 0.16f, 0.30f},
        {0.82f, 0.96f, 1.00f},
        {0.22f, 0.18f, 0.40f},
        {1.00f, 0.98f, 0.88f},
        {0.66f, 0.88f, 1.00f},
        0.0034f
    };
    // 4: Amethyst Mirror Halls
    p[4] = {
        BiomeId::AmethystHalls, "Amethyst Halls", "紫鏡の螺旋廊",
        {0.98f, 0.80f, 0.94f},
        {0.66f, 0.36f, 0.94f},
        {0.16f, 0.08f, 0.26f},
        {0.94f, 0.42f, 0.90f},
        {0.18f, 0.09f, 0.34f},
        {1.00f, 0.78f, 0.98f},
        {0.58f, 0.46f, 1.00f},
        0.0044f
    };
    // 5: Obsidian Root Catacombs
    p[5] = {
        BiomeId::ObsidianRoots, "Obsidian Roots", "黒曜の根底",
        {0.88f, 0.62f, 0.78f},
        {0.44f, 0.20f, 0.56f},
        {0.08f, 0.05f, 0.12f},
        {0.98f, 0.32f, 0.64f},
        {0.09f, 0.06f, 0.18f},
        {0.96f, 0.54f, 0.72f},
        {0.22f, 0.88f, 0.76f},
        0.0048f
    };
    // 6: Crown Sanctum
    p[6] = {
        BiomeId::CrownSanctum, "Crown Sanctum", "虹冠の聖域",
        {1.00f, 0.97f, 0.82f},
        {0.94f, 0.74f, 0.98f},
        {0.22f, 0.14f, 0.32f},
        {1.00f, 0.92f, 0.56f},
        {0.26f, 0.18f, 0.44f},
        {1.00f, 1.00f, 0.92f},
        {0.56f, 0.94f, 1.00f},
        0.0032f
    };
    return p;
}

const BiomePalette& default_biome_palette(BiomeId id) {
    static const auto palettes = make_all_biome_palettes();
    return palettes[static_cast<size_t>(id)];
}

namespace {

std::vector<Vec2> make_arch_curve(float x0, float y0, float x1, float y1,
                                  float arch_lift, float wave_amp, int steps, Rng& rng,
                                  bool flat_ends = true) {
    std::vector<Vec2> pts;
    pts.reserve(steps + 1);
    float phase = rng.range(0.0f, 6.283f);
    for (int i = 0; i <= steps; ++i) {
        float t = static_cast<float>(i) / static_cast<float>(steps);
        float x = lerp(x0, x1, t);
        float base_y = lerp(y0, y1, t);
        float bell = std::sin(t * 3.14159265f);
        float end_fade = flat_ends ? bell : 1.0f;
        float y = base_y + bell * arch_lift + std::sin(t * 9.424f + phase) * wave_amp * end_fade;
        pts.push_back({x, y});
    }
    return pts;
}

PlatformDef make_plat(std::vector<Vec2> curve, float thickness, bool one_way,
                      bool arch_ribs = true, bool cutouts = false, bool drapery = true,
                      bool flora = true, float arch_drop = 0.0f, bool drip_pouch = false,
                      float color_shift = 0.0f, bool is_hero = false) {
    PlatformDef p;
    p.curve = std::move(curve);
    p.thickness = thickness;
    p.z_front = one_way ? 3.8f : 4.6f;
    p.z_back = one_way ? -4.2f : -5.8f;
    p.one_way = one_way;
    p.has_arch_ribs = arch_ribs;
    p.has_cutouts = cutouts;
    p.has_drapery = drapery;
    p.has_flora = flora;
    p.arch_drop = arch_drop;
    p.has_drip_pouch = drip_pouch;
    p.color_shift = color_shift;
    p.is_hero = is_hero;
    return p;
}

void push_segment_polyline(WorldData& w, uint32_t room_id, const PlatformDef& plat) {
    ColliderKind kind = plat.one_way ? ColliderKind::OneWayBridge : ColliderKind::SolidFloor;
    for (size_t i = 0; i + 1 < plat.curve.size(); ++i) {
        ColliderSegment seg;
        seg.id = static_cast<uint32_t>(w.colliders.size());
        seg.room_id = room_id;
        seg.kind = kind;
        seg.a = plat.curve[i];
        seg.b = plat.curve[i + 1];
        w.colliders.push_back(seg);
    }
}

void push_room_boundary_walls(WorldData& w, RoomDef& r, Rng& rng) {
    // Collect portal openings along each of the 4 sides so we automatically carve doorways!
    struct Gap { float lo, hi; };
    std::vector<Gap> left_gaps, right_gaps, top_gaps, bot_gaps;

    for (uint32_t pid : r.portals) {
        const auto& p = w.portals[pid];
        float half = p.opening_span * 0.5f;
        if (p.horizontal) {
            if (std::fabs(p.anchor.x - r.x0) < 0.6f) left_gaps.push_back({p.anchor.y - half, p.anchor.y + half});
            if (std::fabs(p.anchor.x - r.x1) < 0.6f) right_gaps.push_back({p.anchor.y - half, p.anchor.y + half});
        } else {
            if (std::fabs(p.anchor.y - r.y0) < 0.6f) bot_gaps.push_back({p.anchor.x - half, p.anchor.x + half});
            if (std::fabs(p.anchor.y - r.y1) < 0.6f) top_gaps.push_back({p.anchor.x - half, p.anchor.x + half});
        }
    }

    auto subtract_gaps = [](float lo, float hi, std::vector<Gap>& gaps) {
        std::sort(gaps.begin(), gaps.end(), [](const Gap& a, const Gap& b) { return a.lo < b.lo; });
        std::vector<Gap> solid;
        float cur = lo;
        for (const auto& g : gaps) {
            float glo = std::max(lo, g.lo);
            float ghi = std::min(hi, g.hi);
            if (glo > cur + 1.0f) solid.push_back({cur, glo});
            cur = std::max(cur, ghi);
        }
        if (hi > cur + 1.0f) solid.push_back({cur, hi});
        return solid;
    };

    bool climbable_room = (r.kind == RoomKind::VerticalShaft ||
                           r.biome == BiomeId::AmethystHalls ||
                           r.biome == BiomeId::OpalSpire);

    for (const auto& seg : subtract_gaps(r.y0, r.y1, left_gaps)) {
        WallDef wd;
        wd.x = r.x0;
        wd.y0 = seg.lo;
        wd.y1 = seg.hi;
        wd.thickness = 2.6f;
        wd.solid_left = true;
        wd.climbable = climbable_room && (seg.hi - seg.lo >= 10.0f);
        r.walls.push_back(wd);

        ColliderSegment c;
        c.id = static_cast<uint32_t>(w.colliders.size());
        c.room_id = r.id;
        c.kind = wd.climbable ? ColliderKind::ClimbWall : ColliderKind::SolidWall;
        c.a = {r.x0 + 0.6f, seg.lo};
        c.b = {r.x0 + 0.6f, seg.hi};
        w.colliders.push_back(c);
    }

    for (const auto& seg : subtract_gaps(r.y0, r.y1, right_gaps)) {
        WallDef wd;
        wd.x = r.x1;
        wd.y0 = seg.lo;
        wd.y1 = seg.hi;
        wd.thickness = 2.6f;
        wd.solid_left = false;
        wd.climbable = climbable_room && (seg.hi - seg.lo >= 10.0f);
        r.walls.push_back(wd);

        ColliderSegment c;
        c.id = static_cast<uint32_t>(w.colliders.size());
        c.room_id = r.id;
        c.kind = wd.climbable ? ColliderKind::ClimbWall : ColliderKind::SolidWall;
        c.a = {r.x1 - 0.6f, seg.lo};
        c.b = {r.x1 - 0.6f, seg.hi};
        w.colliders.push_back(c);
    }

    // Bottom floor slab segments (skipping drop portals)
    for (const auto& seg : subtract_gaps(r.x0, r.x1, bot_gaps)) {
        float wlen = seg.hi - seg.lo;
        if (wlen < 1.5f) continue;
        // Skip generating redundant heavy floor inside R00 where hero sculpted terraces define the floor
        if (r.id == 0 && seg.lo < 4.0f && seg.hi > 10.0f) {
            auto c = make_arch_curve(seg.lo, r.y0 + 1.2f, seg.hi, r.y0 + 1.2f, 0.35f, 0.25f, std::max(4, int(wlen / 7.0f)), rng);
            r.platforms.push_back(make_plat(std::move(c), 3.0f, false, false, false, false, false, 0.0f, false, -0.15f));
            continue;
        }
        int steps = std::max(4, static_cast<int>(wlen / 6.0f));
        float lift = (wlen > 24.0f) ? rng.range(0.3f, 1.3f) : 0.2f;
        auto curve = make_arch_curve(seg.lo, r.y0 + 1.4f, seg.hi, r.y0 + 1.4f, lift, 0.35f, steps, rng);
        r.platforms.push_back(make_plat(std::move(curve), 2.8f, false, wlen > 20.0f, false, true, true, 0.0f, false, -0.05f));
    }

    // Top ceiling collider segments (skipping upward portal openings & open-skylight shafts)
    for (const auto& seg : subtract_gaps(r.x0, r.x1, top_gaps)) {
        if (seg.hi - seg.lo < 1.5f) continue;
        ColliderSegment c;
        c.id = static_cast<uint32_t>(w.colliders.size());
        c.room_id = r.id;
        c.kind = ColliderKind::Ceiling;
        c.a = {seg.lo, r.y1 - 0.8f};
        c.b = {seg.hi, r.y1 - 0.8f};
        w.colliders.push_back(c);
    }
}

void populate_hero_dawn_terrace(WorldData& w, RoomDef& r, Rng& rng) {
    // Directly echoes the attached reference image composition!
    // Spawn on left sunlit coral terrace, dual sweeping arches with hollow oval cutouts,
    // glowing cyan hanging crystal basin dripping into lower winding river,
    // colossal golden-cyan skylight shaft descending center-right.
    r.has_hero_vista = true;
    r.open_ceiling = true;
    r.discovered_default = true;

    // 1. Left foreground sunlit stepped coral terrace (where the scarf traveler runs)
    std::vector<Vec2> left_terrace = {
        {0.0f, 12.6f}, {6.0f, 12.2f}, {11.5f, 11.2f}, {16.5f, 9.8f},
        {21.5f, 9.2f}, {26.8f, 7.6f}, {32.0f, 6.2f}, {37.5f, 4.4f},
        {42.5f, 3.0f}, {47.5f, 2.2f}
    };
    r.platforms.push_back(make_plat(left_terrace, 3.8f, false, true, false, true, true, 1.8f, false, 0.14f, true));

    // 2. Lower right sunlit terrace connecting to river & portal east
    std::vector<Vec2> right_low = {
        {59.5f, 2.4f}, {66.5f, 3.8f}, {73.5f, 6.0f}, {81.0f, 8.2f}, {92.0f, 10.2f}
    };
    r.platforms.push_back(make_plat(right_low, 3.4f, false, true, false, true, true, 1.4f, false, 0.08f, true));

    // 3. Central sweeping iconic arch bridge (spanning above the cyan drip basin!)
    std::vector<Vec2> main_span;
    for (int i = 0; i <= 24; ++i) {
        float t = static_cast<float>(i) / 24.0f;
        float x = lerp(18.0f, 92.0f, t);
        float y = 13.0f + std::sin(t * 3.14159f) * 2.2f + std::cos(t * 6.283f - 0.6f) * 0.55f;
        main_span.push_back({x, y});
    }
    r.platforms.push_back(make_plat(main_span, 2.5f, true, true, true, true, true, 5.2f, true, 0.02f, true));

    // 4. Grand upper soaring oval-cutout arch ribbon (signature silhouette of the image!)
    std::vector<Vec2> upper_span;
    for (int i = 0; i <= 24; ++i) {
        float t = static_cast<float>(i) / 24.0f;
        float x = lerp(14.5f, 92.0f, t);
        float y = 19.6f + std::sin(t * 3.14159f) * 3.6f - std::sin(t * 6.283f) * 0.9f;
        upper_span.push_back({x, y});
    }
    r.platforms.push_back(make_plat(upper_span, 2.1f, true, true, true, true, true, 5.6f, false, -0.06f, true));

    // 5. Right-side radiant sunlit mezzanine catching the colossal god-ray shaft
    std::vector<Vec2> sun_ledge = {
        {52.0f, 24.6f}, {59.5f, 25.8f}, {67.5f, 26.2f}, {75.5f, 25.0f}, {84.5f, 24.2f}, {92.0f, 24.6f}
    };
    r.platforms.push_back(make_plat(sun_ledge, 2.2f, true, true, true, true, true, 4.2f, false, 0.18f, true));

    // 6. Western rising stepping arches leading toward upper chimney portal (x=42, y=38)
    r.platforms.push_back(make_plat(make_arch_curve(22.0f, 27.6f, 40.0f, 29.4f, 1.0f, 0.2f, 8, rng), 1.9f, true, true, false, true, true, 2.8f, false, 0.10f));
    r.platforms.push_back(make_plat(make_arch_curve(32.0f, 33.4f, 52.0f, 33.8f, 0.8f, 0.2f, 8, rng), 1.8f, true, true, false, true, true, 2.2f, false, 0.12f));

    // Stepping ledge from left terrace up to main_span and upper_span for effortless single jumps
    r.platforms.push_back(make_plat(make_arch_curve(10.0f, 15.8f, 21.0f, 17.6f, 0.5f, 0.15f, 6, rng), 1.6f, true, false, false, true, true));

    // Hero Skylight Shaft pouring directly into the upper-right sunlit deck & central basin
    const auto& pal = default_biome_palette(BiomeId::DawnTerrace);
    w.light_shafts.push_back({r.id, {62.0f, 54.0f, -2.5f}, {56.0f, 2.0f, 0.0f}, 4.8f, 13.5f, pal.light_top, pal.light_bottom, 1.35f});
    w.light_shafts.push_back({r.id, {54.0f, 48.0f, -12.0f}, {46.0f, 4.0f, -8.0f}, 3.4f, 10.0f, {1.0f, 0.90f, 0.72f}, {0.82f, 0.52f, 0.95f}, 0.85f});
    w.light_shafts.push_back({r.id, {25.0f, 46.0f, -5.0f}, {16.0f, 9.0f, -1.0f}, 2.4f, 7.2f, {1.0f, 0.86f, 0.64f}, {0.98f, 0.56f, 0.64f}, 0.68f});

    // Hanging cyan pouch drip points falling straight down into the winding subterranean river
    w.drip_points.push_back({r.id, {51.5f, 10.8f, 0.2f}, 2.2f, {0.38f, 0.98f, 0.92f}, 1.8f, 1.25f});
    w.drip_points.push_back({r.id, {54.2f, 11.4f, -0.4f}, 2.2f, {0.52f, 0.94f, 1.00f}, 1.3f, 0.9f});
    w.drip_points.push_back({r.id, {48.8f, 11.5f, 0.5f}, 2.2f, {0.72f, 0.98f, 0.86f}, 1.1f, 0.85f});
    w.drip_points.push_back({r.id, {60.0f, 11.9f, -1.2f}, 2.4f, {0.60f, 0.86f, 1.00f}, 0.9f, 0.75f});

    // Iconic winding iridescent river ribbon disappearing into the deep violet cavern behind the basin!
    w.rivers.push_back({
        r.id,
        {
            {52.5f, 2.2f, 4.5f},
            {53.5f, 1.8f, -1.5f},
            {58.0f, 1.2f, -12.0f},
            {50.0f, -0.5f, -24.0f},
            {66.0f, -2.5f, -38.0f},
            {54.0f, -4.8f, -56.0f},
            {72.0f, -7.0f, -78.0f}
        },
        6.0f, 15.0f,
        {0.34f, 0.92f, 0.94f}, {0.76f, 0.42f, 0.96f}
    });

    w.spawn_pos = {11.0f, 13.6f};
}

void populate_generic_room(WorldData& w, RoomDef& r, Rng& rng) {
    float width = r.x1 - r.x0;
    float height = r.y1 - r.y0;
    const auto& pal = default_biome_palette(r.biome);

    // Collect portal positions to guarantee smooth reachable paths to EVERY doorway!
    std::vector<Vec2> anchors;
    for (uint32_t pid : r.portals) {
        const auto& p = w.portals[pid];
        anchors.push_back(p.anchor);
    }

    // Place approach decks at every horizontal portal
    for (uint32_t pid : r.portals) {
        const auto& p = w.portals[pid];
        if (p.horizontal) {
            bool on_left = std::fabs(p.anchor.x - r.x0) < 0.6f;
            float dx = std::min(16.0f, width * 0.28f);
            float x_start = on_left ? r.x0 : (r.x1 - dx);
            float x_end   = on_left ? (r.x0 + dx) : r.x1;
            float y_deck  = p.anchor.y - 3.6f;
            if (y_deck > r.y0 + 3.2f && y_deck < r.y1 - 4.0f) {
                auto c = make_arch_curve(x_start, y_deck, x_end, y_deck, 0.5f, 0.2f, 6, rng);
                r.platforms.push_back(make_plat(std::move(c), 2.2f, true, true, width > 56.0f, true, true, 3.0f, false, rng.range(-0.1f, 0.1f)));
            }
        } else {
            // Vertical portal approach landing ledge just below top or above bottom
            bool on_top = std::fabs(p.anchor.y - r.y1) < 0.6f;
            float half_w = 7.5f;
            float lx0 = std::max(r.x0 + 2.5f, p.anchor.x - half_w);
            float lx1 = std::min(r.x1 - 2.5f, p.anchor.x + half_w);
            float ly = on_top ? (r.y1 - 4.8f) : (r.y0 + 4.4f);
            if (!on_top && p.gate == GateKind::OneWayDrop) ly = r.y0 + 5.2f;
            auto c = make_arch_curve(lx0, ly, lx1, ly, 0.45f, 0.15f, 5, rng);
            r.platforms.push_back(make_plat(std::move(c), 1.9f, true, true, false, true, true, 2.4f, false, rng.range(-0.08f, 0.12f)));
        }
    }

    // Main architectural sweeping bridges based on room archetype
    if (r.kind == RoomKind::VerticalShaft) {
        // Staggered spiral crystal ledges zig-zagging up the tall fluted shaft
        int tiers = std::max(5, static_cast<int>(height / 8.5f));
        for (int i = 0; i < tiers; ++i) {
            float fy = r.y0 + 6.5f + (height - 13.0f) * (static_cast<float>(i) / static_cast<float>(std::max(1, tiers - 1)));
            bool left_side = (i % 2 == 0);
            float seg_w = std::min(22.0f, width * 0.46f);
            float lx0 = left_side ? (r.x0 + 3.0f) : (r.x1 - 3.0f - seg_w);
            float lx1 = lx0 + seg_w;
            auto c = make_arch_curve(lx0, fy, lx1, fy + (left_side ? 1.2f : -1.0f), rng.range(0.6f, 1.4f), 0.25f, 7, rng);
            r.platforms.push_back(make_plat(std::move(c), 2.0f, true, true, seg_w > 16.0f, true, true, 2.8f, (i == tiers / 2), rng.range(-0.14f, 0.14f)));
        }
        w.light_shafts.push_back({r.id, {r.x0 + width * 0.5f, r.y1 + 20.0f, -2.0f}, {r.x0 + width * 0.52f, r.y0 + 2.0f, 0.0f}, 4.2f, 9.5f, pal.light_top, pal.light_bottom, 1.05f});
    } else if (r.kind == RoomKind::FinalBoss || r.kind == RoomKind::SubBoss) {
        // Grand multi-tiered arena with curved side balconies and high central arch bridge!
        float mid_y = r.y0 + height * 0.34f;
        float top_y = r.y0 + height * 0.62f;
        auto main_span = make_arch_curve(r.x0 + 8.0f, mid_y, r.x1 - 8.0f, mid_y, 2.2f, 0.4f, 18, rng);
        r.platforms.push_back(make_plat(std::move(main_span), 2.6f, true, true, true, true, true, 4.6f, true, 0.08f, true));

        auto left_balc = make_arch_curve(r.x0 + 5.0f, top_y, r.x0 + width * 0.34f, top_y - 1.2f, 1.1f, 0.2f, 8, rng);
        auto right_balc = make_arch_curve(r.x1 - width * 0.34f, top_y - 1.2f, r.x1 - 5.0f, top_y, 1.1f, 0.2f, 8, rng);
        r.platforms.push_back(make_plat(std::move(left_balc), 2.0f, true, true, true, true, true, 3.4f, false, 0.14f));
        r.platforms.push_back(make_plat(std::move(right_balc), 2.0f, true, true, true, true, true, 3.4f, false, 0.14f));

        // Triple chromatic god-rays for dramatic boss sanctuary atmosphere!
        float cx = (r.x0 + r.x1) * 0.5f;
        w.light_shafts.push_back({r.id, {cx, r.y1 + 26.0f, -3.0f}, {cx, r.y0 + 2.0f, 0.0f}, 5.5f, 14.5f, pal.light_top, pal.light_bottom, 1.35f});
        if (r.kind == RoomKind::FinalBoss) {
            w.light_shafts.push_back({r.id, {cx - 24.0f, r.y1 + 20.0f, -6.0f}, {cx - 18.0f, r.y0 + 4.0f, -2.0f}, 3.2f, 8.8f, {1.0f, 0.85f, 0.94f}, {0.95f, 0.45f, 0.80f}, 0.9f});
            w.light_shafts.push_back({r.id, {cx + 24.0f, r.y1 + 20.0f, -6.0f}, {cx + 18.0f, r.y0 + 4.0f, -2.0f}, 3.2f, 8.8f, {0.82f, 1.0f, 0.98f}, {0.36f, 0.92f, 0.96f}, 0.9f});
        }
    } else if (r.kind == RoomKind::SaveShrine || r.kind == RoomKind::RelicAltar || r.kind == RoomKind::SecretVault) {
        // Peaceful elevated dais centered beneath a glowing skylight!
        float cx = (r.x0 + r.x1) * 0.5f;
        float dais_y = r.y0 + height * 0.34f;
        float dais_hw = std::min(16.0f, width * 0.34f);
        auto dais = make_arch_curve(cx - dais_hw, dais_y, cx + dais_hw, dais_y, 1.4f, 0.15f, 10, rng);
        r.platforms.push_back(make_plat(std::move(dais), 2.5f, true, true, true, true, true, 4.0f, r.kind == RoomKind::RelicAltar, 0.18f, true));

        // Flanking upper wing ribbons
        if (width >= 44.0f && height >= 26.0f) {
            auto high_arc = make_arch_curve(r.x0 + 8.0f, r.y0 + height * 0.68f, r.x1 - 8.0f, r.y0 + height * 0.68f, 2.4f, 0.4f, 12, rng);
            r.platforms.push_back(make_plat(std::move(high_arc), 1.8f, true, true, true, true, true, 3.4f, false, 0.08f));
        }

        w.light_shafts.push_back({r.id, {cx, r.y1 + 22.0f, -2.5f}, {cx, r.y0 + 1.5f, 0.0f}, 4.2f, 10.5f, pal.light_top, pal.light_bottom, 1.25f});
    } else {
        // Sweeping multi-tiered iridescent bridges & oval-cutout arches
        int tiers = (height >= 34.0f) ? 3 : 2;
        for (int t = 0; t < tiers; ++t) {
            float fy = r.y0 + height * (0.28f + 0.25f * static_cast<float>(t));
            float margin = (t == 0) ? 5.0f : rng.range(7.0f, 14.0f);
            float sx = r.x0 + margin;
            float ex = r.x1 - margin;
            if (ex - sx < 14.0f) continue;

            // Leave a scenic dash/jump gap on select mid tiers for platforming rhythm
            bool split = (width > 64.0f && t == 1 && rng.next_f01() < 0.55f);
            if (split) {
                float gap = rng.range(5.5f, 8.0f);
                float mid = lerp(sx, ex, rng.range(0.42f, 0.58f));
                auto c1 = make_arch_curve(sx, fy, mid - gap * 0.5f, fy + rng.range(-1.2f, 1.8f), rng.range(1.2f, 2.6f), 0.35f, 10, rng);
                auto c2 = make_arch_curve(mid + gap * 0.5f, fy + rng.range(-1.2f, 1.8f), ex, fy, rng.range(1.2f, 2.6f), 0.35f, 10, rng);
                r.platforms.push_back(make_plat(std::move(c1), 2.2f, true, true, true, true, true, 4.2f, false, rng.range(-0.12f, 0.14f)));
                r.platforms.push_back(make_plat(std::move(c2), 2.2f, true, true, true, true, true, 4.2f, true, rng.range(-0.12f, 0.14f)));
            } else {
                auto curve = make_arch_curve(sx, fy, ex, fy + rng.range(-2.0f, 2.2f), rng.range(1.6f, 3.6f), 0.55f, 16, rng);
                r.platforms.push_back(make_plat(std::move(curve), 2.2f, true, true, width > 46.0f, true, true, 4.6f, (t == 0 && width > 48.0f), rng.range(-0.12f, 0.16f)));
            }
        }

        // Light shafts inside sunlit/spacious chambers
        if (width >= 48.0f || r.biome == BiomeId::OpalSpire || r.biome == BiomeId::CrownSanctum) {
            float sx = lerp(r.x0, r.x1, rng.range(0.32f, 0.68f));
            w.light_shafts.push_back({
                r.id,
                {sx + rng.range(-4.0f, 4.0f), r.y1 + 18.0f, -3.5f},
                {sx, r.y0 + 1.5f, 0.0f},
                rng.range(3.0f, 4.4f),
                rng.range(8.5f, 12.0f),
                pal.light_top, pal.light_bottom,
                (r.biome == BiomeId::ObsidianRoots) ? 0.55f : 0.95f
            });
        }
    }

    // Add drip points under hero/pouch bridges
    for (const auto& p : r.platforms) {
        if (p.has_drip_pouch && !p.curve.empty()) {
            const auto& mid = p.curve[p.curve.size() / 2];
            w.drip_points.push_back({
                r.id,
                {mid.x, mid.y - p.thickness - 2.6f, 0.0f},
                r.y0 + 1.6f,
                pal.accent_glow,
                rng.range(0.8f, 1.5f),
                rng.range(0.75f, 1.15f)
            });
        }
    }

    // Add winding subterranean luminous rivers in aquatic / deep rooms
    if (r.biome == BiomeId::AzureGrotto || r.id == 3 || r.id == 31 || r.id == 34) {
        float ry = r.y0 + 1.9f;
        w.rivers.push_back({
            r.id,
            {
                {r.x0 + 4.0f, ry, -1.0f},
                {lerp(r.x0, r.x1, 0.35f), ry - 0.1f, 1.5f},
                {lerp(r.x0, r.x1, 0.68f), ry + 0.05f, -2.5f},
                {r.x1 - 4.0f, ry - 0.3f, -14.0f},
                {lerp(r.x0, r.x1, 0.60f), ry - 2.2f, -34.0f}
            },
            6.5f, 11.5f,
            pal.accent_glow, pal.mid_opal
        });
    }
}

} // namespace

void build_world_layout(WorldData& w) {
    w.biomes = make_all_biome_palettes();
    w.rooms.clear();
    w.portals.clear();
    w.gates.clear();
    w.colliders.clear();
    w.pois.clear();
    w.light_shafts.clear();
    w.drip_points.clear();
    w.rivers.clear();

    Rng rng(w.seed);

    auto add_room = [&](const char* code, const char* name_ja, const char* name_en,
                        BiomeId biome, RoomKind kind, float x0, float y0, float x1, float y1,
                        bool open_ceil = false) -> uint32_t {
        RoomDef r;
        r.id = static_cast<uint32_t>(w.rooms.size());
        r.code = code;
        r.name_ja = name_ja;
        r.name_en = name_en;
        r.biome = biome;
        r.kind = kind;
        r.x0 = x0; r.y0 = y0; r.x1 = x1; r.y1 = y1;
        r.open_ceiling = open_ceil;
        w.rooms.push_back(std::move(r));
        return w.rooms.back().id;
    };

    // ===== 40 INTERCONNECTED ROOMS (FLUSH SEAMS, ZERO OVERLAPS) =====
    // Biome 0: Dawn Terrace
    add_room("R00", "黎明の回廊", "Dawn Terrace",           BiomeId::DawnTerrace,   RoomKind::Spawn,        0,    0,  92,  38, true);
    add_room("R01", "虹橋の交差路", "Prism Crossway",       BiomeId::DawnTerrace,   RoomKind::Hub,         92,    0, 166,  34, true);
    add_room("R02", "暁影の前室", "Dawn Antechamber",       BiomeId::DawnTerrace,   RoomKind::Normal,     -54,    0,   0,  30);
    add_room("R03", "雫の礼拝堂", "Chapel of Drops",        BiomeId::DawnTerrace,   RoomKind::Normal,      34,  -28, 128,   0);
    add_room("R04", "薄明の保存祠", "Twilight Shrine",      BiomeId::DawnTerrace,   RoomKind::SaveShrine, 166,    0, 204,  24, true);
    add_room("R05", "裂け目の回廊", "Rift Gallery",         BiomeId::DawnTerrace,   RoomKind::Normal,      92,   34, 152,  58);

    // Biome 1: Rose Coral Atrium
    add_room("R06", "珊瑚のアーケード", "Coral Arcade",     BiomeId::CoralAtrium,   RoomKind::Hub,        204,    0, 282,  34);
    add_room("R07", "陽炎の跳躍路", "Shimmer Leapway",      BiomeId::CoralAtrium,   RoomKind::Normal,     282,    0, 354,  34);
    add_room("R08", "疾光の祭壇", "Altar of Prism Dash",    BiomeId::CoralAtrium,   RoomKind::RelicAltar, 204,   34, 274,  62, true);
    add_room("R09", "紅樹の縦穴", "Crimson Root Shaft",     BiomeId::CoralAtrium,   RoomKind::VerticalShaft,274, 34, 316,  92, true);
    add_room("R10", "花弁の隠し間", "Petal Reliquary",      BiomeId::CoralAtrium,   RoomKind::SecretVault,354,   10, 404,  36);
    add_room("R11", "紅晶の闘技場", "Rose Crystal Arena",   BiomeId::CoralAtrium,   RoomKind::SubBoss,    354,  -26, 438,  10, true);

    // Biome 2: Azure Drip Grotto
    add_room("R12", "蒼霧の溜池", "Azure Mist Basin",       BiomeId::AzureGrotto,   RoomKind::Hub,        128,  -38, 244,   0);
    add_room("R13", "反響の水路", "Echoing Waterway",       BiomeId::AzureGrotto,   RoomKind::Normal,     244,  -42, 324,  -4);
    add_room("R14", "滴る聖泉", "Weeping Spring Shrine",    BiomeId::AzureGrotto,   RoomKind::SaveShrine, 324,  -56, 376, -26);
    add_room("R15", "翠光の跳石", "Emerald Stepping Vault", BiomeId::AzureGrotto,   RoomKind::Normal,     192,  -78, 244, -38);
    add_room("R16", "蒼翼の聖壇", "Altar of Opal Wing",     BiomeId::AzureGrotto,   RoomKind::RelicAltar, 244,  -78, 324, -42);
    add_room("R17", "蒼底の秘蔵", "Abyssal Tide Vault",     BiomeId::AzureGrotto,   RoomKind::SecretVault,324,  -88, 408, -56);

    // Biome 3: Opal Canopy Spire
    add_room("R18", "天光の回廊", "Skylight Promenade",     BiomeId::OpalSpire,     RoomKind::Normal,     152,   62, 238,  96, true);
    add_room("R19", "白虹の橋梁群", "White Rainbow Spans",  BiomeId::OpalSpire,     RoomKind::Hub,         68,   58, 152,  94, true);
    add_room("R20", "天塔の保存祠", "Spire Shrine",         BiomeId::OpalSpire,     RoomKind::SaveShrine, 238,   62, 274,  88, true);
    add_room("R21", "晶柱の縦廊", "Crystal Pillar Chimney", BiomeId::OpalSpire,     RoomKind::VerticalShaft, 14, 38,  68, 134, true);
    add_room("R22", "虚光の尖塔", "Astral Apex",            BiomeId::OpalSpire,     RoomKind::SubBoss,     68,   94, 152, 132, true);
    add_room("R23", "虹雲の展望台", "Prism Cloud Overlook", BiomeId::OpalSpire,     RoomKind::SecretVault,152,   96, 246, 134, true);

    // Biome 4: Amethyst Mirror Halls
    add_room("R24", "紫晶の門前", "Amethyst Gatehouse",     BiomeId::AmethystHalls, RoomKind::Normal,    -116,    2, -54,  36);
    add_room("R25", "鏡面の縦穴", "Mirror Shaft",           BiomeId::AmethystHalls, RoomKind::VerticalShaft,-162,-12,-116, 62, true);
    add_room("R26", "爪晶の霊廟", "Altar of Crystal Claw",  BiomeId::AmethystHalls, RoomKind::RelicAltar,-116,  -32, -54,   2);
    add_room("R27", "紫影の保存祠", "Amethyst Shrine",      BiomeId::AmethystHalls, RoomKind::SaveShrine,-162,   62,-116,  88);
    add_room("R28", "万華の螺旋廊", "Kaleidoscope Helix",   BiomeId::AmethystHalls, RoomKind::Normal,    -116,   58,  14,  96);
    add_room("R29", "惑鏡の隠し室", "Hall of Illusions",    BiomeId::AmethystHalls, RoomKind::SecretVault,-178, -48,-116, -12);

    // Biome 5: Obsidian Root Catacombs
    add_room("R30", "根絡みの降下路", "Tangled Descent",    BiomeId::ObsidianRoots, RoomKind::Hub,        -54,  -44,  34,   0);
    add_room("R31", "深淵の水鏡", "Abyssal Mirror River",   BiomeId::ObsidianRoots, RoomKind::Normal,      34,  -66, 128, -28);
    add_room("R32", "黒曜の断崖", "Obsidian Precipice",     BiomeId::ObsidianRoots, RoomKind::Normal,    -116,  -74, -54, -32);
    add_room("R33", "屈折の聖壇", "Altar of Refraction",    BiomeId::ObsidianRoots, RoomKind::RelicAltar, -54,  -88,  34, -44);
    add_room("R34", "脈動の深核", "Pulsing Root Core",      BiomeId::ObsidianRoots, RoomKind::SubBoss,     34, -108, 128, -66);
    add_room("R35", "忘却の宝庫", "Forgotten Reliquary",    BiomeId::ObsidianRoots, RoomKind::SecretVault,128, -108, 192, -38);

    // Biome 6: Sovereign Prism Sanctum
    add_room("R36", "三鍵の封門", "Tri-Key Seal Gate",      BiomeId::CrownSanctum,  RoomKind::GateChamber,246,   92, 316, 134, true);
    add_room("R37", "虹昇の回廊", "Prismatic Ascent",       BiomeId::CrownSanctum,  RoomKind::Normal,     170,  134, 278, 168, true);
    add_room("R38", "聖域前の祠", "Sanctum Threshold",      BiomeId::CrownSanctum,  RoomKind::SaveShrine, 126,  134, 170, 166, true);
    add_room("R39", "虹冠の王座", "Crown of the Sovereign", BiomeId::CrownSanctum,  RoomKind::FinalBoss,   14,  134, 126, 182, true);

    // Helper to connect portals + register physical gate barrier if gated
    auto add_portal = [&](uint32_t a, uint32_t b, Vec2 anchor, bool horiz, float span,
                          GateKind gate = GateKind::Open, uint32_t req = ABILITY_NONE,
                          bool bidir = true, bool is_shortcut = false, const char* note = "") {
        PortalEdge pe;
        pe.id = static_cast<uint32_t>(w.portals.size());
        pe.from_room = a;
        pe.to_room = b;
        pe.anchor = anchor;
        pe.horizontal = horiz;
        pe.opening_span = span;
        pe.gate = gate;
        pe.req_mask = req;
        pe.bidirectional = bidir;
        pe.is_shortcut = is_shortcut;
        pe.note = note;

        if (gate != GateKind::Open && gate != GateKind::OneWayDrop && gate != GateKind::HighLedge && gate != GateKind::WallShaft) {
            GateDef gd;
            gd.id = static_cast<uint32_t>(w.gates.size());
            gd.room_a = a;
            gd.room_b = b;
            gd.kind = gate;
            gd.pos = anchor;
            gd.vertical = horiz;
            gd.width = horiz ? 1.8f : span;
            gd.height = horiz ? span : 1.8f;
            gd.req_mask = req;
            gd.label = note;
            pe.gate_id = gd.id;
            w.gates.push_back(gd);

            // Physical gate barrier collider (deactivated in client when player acquires req_mask / opens latch)
            ColliderSegment seg;
            seg.id = static_cast<uint32_t>(w.colliders.size());
            seg.room_id = a;
            seg.kind = ColliderKind::GateBarrier;
            seg.gate_id = gd.id;
            if (horiz) {
                seg.a = {anchor.x, anchor.y - span * 0.5f};
                seg.b = {anchor.x, anchor.y + span * 0.5f};
            } else {
                seg.a = {anchor.x - span * 0.5f, anchor.y};
                seg.b = {anchor.x + span * 0.5f, anchor.y};
            }
            w.colliders.push_back(seg);
        }

        w.rooms[a].portals.push_back(pe.id);
        w.rooms[b].portals.push_back(pe.id);
        w.portals.push_back(std::move(pe));
    };

    // ===== PORTALS & METROIDVANIA LOCK/LOOP GRAPH =====
    // Dawn Terrace connections
    add_portal(0, 1,  {92, 13.8f},  true, 11.0f, GateKind::Open, ABILITY_NONE, true, false, "Dawn main span");
    add_portal(0, 1,  {92, 26.8f},  true,  9.0f, GateKind::Open, ABILITY_NONE, true, false, "Dawn upper arch");
    add_portal(0, 2,  {0,  15.0f},  true, 10.0f, GateKind::Open, ABILITY_NONE, true, false, "West terrace");
    add_portal(0, 3,  {54,  0.0f}, false, 11.0f, GateKind::OneWayDrop, ABILITY_NONE, false, true, "Drip chute drop");
    add_portal(0, 21, {42, 38.0f}, false, 12.0f, GateKind::HighLedge, ABILITY_OPAL_WING, true, true, "Chimney ascent");

    add_portal(1, 4,  {166, 13.0f}, true, 10.0f, GateKind::Open, ABILITY_NONE, true, false, "To Twilight Shrine");
    add_portal(1, 3,  {112,  0.0f},false, 11.0f, GateKind::Open, ABILITY_NONE, true, false, "Chapel stairs");
    add_portal(1, 5,  {122, 34.0f},false, 11.0f, GateKind::HighLedge, ABILITY_OPAL_WING, true, false, "Up to Rift Gallery");

    add_portal(2, 30, {-24,  0.0f},false, 10.0f, GateKind::ShortcutLatch, ABILITY_NONE, false, true, "Roots shortcut latch");
    add_portal(2, 24, {-54, 15.0f}, true, 10.0f, GateKind::DashBarrier, ABILITY_PRISM_DASH, true, false, "Dash to Amethyst");

    add_portal(3, 30, {34, -14.0f}, true, 10.0f, GateKind::Open, ABILITY_NONE, true, false, "Tangled root entry");
    add_portal(3, 12, {128,-16.0f}, true, 11.0f, GateKind::Open, ABILITY_NONE, true, false, "Azure basin entry");
    add_portal(3, 31, {72, -28.0f},false, 12.0f, GateKind::OneWayDrop, ABILITY_NONE, false, true, "Abyss river drop");

    // Coral Atrium
    add_portal(4, 6,  {204, 13.0f}, true, 10.0f, GateKind::Open, ABILITY_NONE, true, false, "Coral entrance");
    add_portal(6, 8,  {238, 34.0f},false, 11.0f, GateKind::Open, ABILITY_NONE, true, false, "To Prism Dash Altar");
    add_portal(6, 7,  {282, 16.0f}, true, 11.0f, GateKind::DashBarrier, ABILITY_PRISM_DASH, true, false, "Shimmer Dash gate");
    add_portal(7, 10, {354, 22.0f}, true,  9.0f, GateKind::DashBarrier, ABILITY_PRISM_DASH, true, false, "Petal vault seal");
    add_portal(7, 11, {354,  5.0f}, true,  8.5f, GateKind::Open, ABILITY_NONE, true, false, "Coral Boss entry");
    add_portal(7, 9,  {296, 34.0f},false, 10.0f, GateKind::WallShaft, ABILITY_CRYSTAL_CLAW, true, true, "Shaft shortcut");
    add_portal(8, 9,  {274, 46.0f}, true, 10.0f, GateKind::WallShaft, ABILITY_CRYSTAL_CLAW, true, false, "Crimson shaft");
    add_portal(8, 18, {220, 62.0f},false, 11.0f, GateKind::HighLedge, ABILITY_OPAL_WING, true, true, "Promenade leap");
    add_portal(11,14, {364,-26.0f},false, 10.0f, GateKind::OneWayDrop, ABILITY_NONE, false, true, "Boss exit drop");

    // Azure Drip Grotto
    add_portal(12,13, {244,-20.0f}, true, 11.0f, GateKind::Open, ABILITY_NONE, true, false, "Waterway arch");
    add_portal(12,15, {218,-38.0f},false, 11.0f, GateKind::Open, ABILITY_NONE, true, false, "Emerald vault");
    add_portal(13,14, {324,-34.0f}, true,  9.0f, GateKind::Open, ABILITY_NONE, true, false, "Weeping spring");
    add_portal(13,16, {288,-42.0f},false, 11.0f, GateKind::DashBarrier, ABILITY_PRISM_DASH, true, false, "Opal Wing chute");
    add_portal(15,16, {244,-58.0f}, true, 10.0f, GateKind::ShortcutLatch, ABILITY_NONE, false, true, "Azure return latch");
    add_portal(16,14, {324,-49.0f}, true,  9.0f, GateKind::HighLedge, ABILITY_OPAL_WING, true, false, "Wing escape");
    add_portal(16,17, {324,-66.0f}, true, 10.0f, GateKind::DashBarrier, ABILITY_PRISM_DASH | ABILITY_OPAL_WING, true, false, "Tide vault");
    add_portal(17,14, {350,-56.0f},false, 10.0f, GateKind::HighLedge, ABILITY_OPAL_WING, true, true, "Vault escape");

    // Opal Canopy Spire
    add_portal(5, 19, {122, 58.0f},false, 11.0f, GateKind::HighLedge, ABILITY_OPAL_WING, true, false, "Rainbow spans");
    add_portal(19,18, {152, 76.0f}, true, 11.0f, GateKind::Open, ABILITY_NONE, true, false, "Skylight walk");
    add_portal(18,20, {238, 74.0f}, true, 10.0f, GateKind::Open, ABILITY_NONE, true, false, "Spire Shrine");
    add_portal(9, 20, {274, 74.0f}, true, 10.0f, GateKind::WallShaft, ABILITY_CRYSTAL_CLAW, true, true, "East Spire link");
    add_portal(19,21, {68,  76.0f}, true, 11.0f, GateKind::Open, ABILITY_NONE, true, false, "Chimney balcony");
    add_portal(21,22, {68, 112.0f}, true, 11.0f, GateKind::WallShaft, ABILITY_CRYSTAL_CLAW | ABILITY_OPAL_WING, true, false, "Astral apex entry");
    add_portal(22,23, {152,114.0f}, true, 10.0f, GateKind::DashBarrier, ABILITY_PRISM_DASH, true, false, "Cloud overlook");
    add_portal(18,23, {196, 96.0f},false, 10.0f, GateKind::HighLedge, ABILITY_OPAL_WING, true, true, "Skylight shortcut");

    // Amethyst Mirror Halls
    add_portal(24,25, {-116, 18.0f}, true, 11.0f, GateKind::Open, ABILITY_NONE, true, false, "Mirror canyon");
    add_portal(24,26, {-84,   2.0f},false, 11.0f, GateKind::Open, ABILITY_NONE, true, false, "Claw mausoleum");
    add_portal(26,25, {-116, -6.0f}, true, 10.0f, GateKind::Open, ABILITY_NONE, true, false, "Shaft base");
    add_portal(26,30, {-54, -16.0f}, true, 10.0f, GateKind::ShortcutLatch, ABILITY_NONE, false, true, "Catacomb latch");
    add_portal(25,27, {-138, 62.0f},false, 11.0f, GateKind::WallShaft, ABILITY_CRYSTAL_CLAW, true, false, "Climb Mirror Shaft");
    add_portal(27,28, {-116, 74.0f}, true, 10.0f, GateKind::Open, ABILITY_NONE, true, false, "Helix corridor");
    add_portal(28,21, {14,   76.0f}, true, 11.0f, GateKind::ShortcutLatch, ABILITY_NONE, false, true, "Great West-Spire loop");
    add_portal(25,29, {-138,-12.0f},false, 10.0f, GateKind::PrismSeal, ABILITY_PHASE_SHIFT, true, false, "Illusion seal");

    // Obsidian Root Catacombs
    add_portal(30,31, {34,  -36.0f}, true, 10.0f, GateKind::Open, ABILITY_NONE, true, false, "Abyssal river");
    add_portal(26,32, {-84, -32.0f},false, 11.0f, GateKind::HighLedge, ABILITY_OPAL_WING, true, false, "Precipice drop");
    add_portal(30,33, {-10, -44.0f},false, 11.0f, GateKind::HighLedge, ABILITY_OPAL_WING, true, false, "Refraction descent");
    add_portal(32,33, {-54, -58.0f}, true, 10.0f, GateKind::DashBarrier, ABILITY_PRISM_DASH, true, false, "Obsidian leap");
    add_portal(31,34, {78,  -66.0f},false, 11.0f, GateKind::PrismSeal, ABILITY_PHASE_SHIFT, true, false, "Root Core seal");
    add_portal(33,34, {34,  -76.0f}, true, 10.0f, GateKind::PrismSeal, ABILITY_PHASE_SHIFT, true, false, "Phase Sanctum door");
    add_portal(31,35, {128, -52.0f}, true, 10.0f, GateKind::PrismSeal, ABILITY_PHASE_SHIFT, true, false, "Reliquary seal");
    add_portal(34,35, {128, -84.0f}, true, 10.0f, GateKind::PrismSeal, ABILITY_PHASE_SHIFT, true, false, "Core vault");
    add_portal(35,15, {192, -56.0f}, true, 10.0f, GateKind::ShortcutLatch, ABILITY_NONE, false, true, "Abyss-Azure loop");

    // Crown Sanctum Finale
    add_portal(9, 36, {294,  92.0f},false, 11.0f, GateKind::WallShaft, ABILITY_CRYSTAL_CLAW, true, true, "East Crown climb");
    add_portal(23,36, {246, 114.0f}, true, 11.0f, GateKind::Open, ABILITY_NONE, true, false, "Overlook to Seal");
    add_portal(36,37, {262, 134.0f},false, 13.0f, GateKind::TriKeyGate, ALL_KEYS_MASK, true, false, "Tri-Key Sanctum Gate");
    add_portal(37,38, {170, 148.0f}, true, 11.0f, GateKind::Open, ABILITY_NONE, true, false, "Final Shrine");
    add_portal(38,39, {126, 150.0f}, true, 13.0f, GateKind::Open, ABILITY_NONE, true, false, "Sovereign Throne");
    add_portal(39,21, {42,  134.0f},false, 13.0f, GateKind::OneWayDrop, ABILITY_NONE, false, true, "Victory sky-drop");

    // ===== BUILD ROOM PLATFORMS, WALLS & COLLIDERS =====
    for (auto& r : w.rooms) {
        if (r.id == 0) {
            populate_hero_dawn_terrace(w, r, rng);
        } else {
            populate_generic_room(w, r, rng);
        }
        push_room_boundary_walls(w, r, rng);
        for (const auto& p : r.platforms) {
            push_segment_polyline(w, r.id, p);
        }
    }

    // ===== POPULATE POIs (Relics, Keys, Shrines, Mirrors, Bosses, Secrets) =====
    auto add_poi = [&](uint32_t room_id, PoiKind kind, Vec2 pos,
                       uint32_t grant, uint32_t req, const char* ja, const char* en) {
        PoiDef p;
        p.id = static_cast<uint32_t>(w.pois.size());
        p.room_id = room_id;
        p.kind = kind;
        p.pos = pos;
        p.grant_mask = grant;
        p.req_mask = req;
        p.title_ja = ja;
        p.title_en = en;
        w.rooms[room_id].pois.push_back(p.id);
        w.pois.push_back(std::move(p));
    };

    auto center_of = [&](uint32_t rid, float yf) -> Vec2 {
        const auto& r = w.rooms[rid];
        return {lerp(r.x0, r.x1, 0.5f), lerp(r.y0, r.y1, yf)};
    };

    add_poi(0,  PoiKind::SpawnPoint,   w.spawn_pos,           0, 0, "旅立ちの段丘", "Dawn Arrival");
    add_poi(0,  PoiKind::LoreMonolith, {67.0f, 27.6f},        0, 0, "虹晶の碑文", "Prism Monolith");
    add_poi(4,  PoiKind::SaveShrine,   center_of(4, 0.42f),   0, 0, "薄明の保存祠", "Twilight Shrine");
    add_poi(4,  PoiKind::TravelMirror, {194.0f, 11.2f},       0, 0, "転移鏡：暁", "Mirror: Dawn");
    add_poi(14, PoiKind::SaveShrine,   center_of(14, 0.42f),  0, 0, "滴る聖泉", "Weeping Spring");
    add_poi(14, PoiKind::TravelMirror, {364.0f, -43.0f},      0, 0, "転移鏡：蒼雫", "Mirror: Azure");
    add_poi(20, PoiKind::SaveShrine,   center_of(20, 0.42f),  0, 0, "天塔の保存祠", "Spire Shrine");
    add_poi(20, PoiKind::TravelMirror, {264.0f, 73.0f},       0, 0, "転移鏡：天塔", "Mirror: Spire");
    add_poi(27, PoiKind::SaveShrine,   center_of(27, 0.42f),  0, 0, "紫影の保存祠", "Amethyst Shrine");
    add_poi(27, PoiKind::TravelMirror, {-126.0f, 73.0f},      0, 0, "転移鏡：紫鏡", "Mirror: Amethyst");
    add_poi(38, PoiKind::SaveShrine,   center_of(38, 0.42f),  0, 0, "聖域前の祠", "Sanctum Threshold");

    // 4 Major Traversal Relics
    add_poi(8,  PoiKind::RelicDash,    center_of(8, 0.45f),   ABILITY_PRISM_DASH,   0, "プリズムダッシュ", "Prism Dash");
    add_poi(16, PoiKind::RelicWing,    center_of(16, 0.45f),  ABILITY_OPAL_WING,    0, "オパールウィング", "Opal Wing");
    add_poi(26, PoiKind::RelicClaw,    center_of(26, 0.45f),  ABILITY_CRYSTAL_CLAW, 0, "晶壁の鉤爪", "Crystal Claw");
    add_poi(33, PoiKind::RelicPhase,   center_of(33, 0.45f),  ABILITY_PHASE_SHIFT,  0, "屈折フェイズ", "Refraction Phase");

    // 3 Prism Keys (Coral East, Astral North, Abyss South)
    add_poi(11, PoiKind::SubBossCoral, center_of(11, 0.36f),  0, 0, "紅晶の守護者", "Coral Warden");
    add_poi(11, PoiKind::KeyCoral,     {412.0f, -12.0f},      KEY_CORAL, 0, "暁紅の鍵晶", "Coral Prism Key");
    add_poi(22, PoiKind::KeyAstral,    center_of(22, 0.48f),  KEY_ASTRAL, 0, "天光の鍵晶", "Astral Prism Key");
    add_poi(34, PoiKind::SubBossAbyss, center_of(34, 0.36f),  0, 0, "深根の織手", "Abyssal Weaver");
    add_poi(34, PoiKind::KeyAbyss,     {102.0f, -90.0f},      KEY_ABYSS, 0, "深根の鍵晶", "Abyss Prism Key");

    // Final Boss
    add_poi(39, PoiKind::FinalBoss,    center_of(39, 0.46f),  0, ALL_KEYS_MASK, "虹冠の覇者", "Prism Sovereign");

    // 6 Secret Health / Resonance Shards
    add_poi(10, PoiKind::HealthShard,  center_of(10, 0.46f),  0, ABILITY_PRISM_DASH, "花弁の雫片", "Petal Shard");
    add_poi(17, PoiKind::HealthShard,  center_of(17, 0.46f),  0, ABILITY_OPAL_WING,  "蒼底の雫片", "Tide Shard");
    add_poi(23, PoiKind::HealthShard,  center_of(23, 0.46f),  0, ABILITY_PRISM_DASH, "虹雲の雫片", "Cloud Shard");
    add_poi(29, PoiKind::HealthShard,  center_of(29, 0.46f),  0, ABILITY_PHASE_SHIFT,"惑鏡の雫片", "Illusion Shard");
    add_poi(35, PoiKind::HealthShard,  center_of(35, 0.46f),  0, ABILITY_PHASE_SHIFT,"忘却の雫片", "Relic Shard");
    add_poi(2,  PoiKind::HealthShard,  {-26.0f, 22.5f},       0, ABILITY_OPAL_WING,  "暁影の雫片", "Dawn Shard");
}

} // namespace prism
