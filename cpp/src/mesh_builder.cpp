#include "prism/mesh_builder.hpp"
#include "prism/noise.hpp"

#include <algorithm>
#include <cmath>

namespace prism {

namespace {

inline Vec3 sub3(const Vec3& a, const Vec3& b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
inline Vec3 add3(const Vec3& a, const Vec3& b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
inline Vec3 mul3(const Vec3& a, float s) { return {a.x * s, a.y * s, a.z * s}; }
inline Vec3 cross3(const Vec3& a, const Vec3& b) {
    return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x};
}
inline Vec3 norm3(const Vec3& v) {
    float l = std::sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
    if (l < 1e-6f) return {0.0f, 1.0f, 0.0f};
    return {v.x / l, v.y / l, v.z / l};
}
inline Color3 mix_c(const Color3& a, const Color3& b, float t) {
    t = std::clamp(t, 0.0f, 1.0f);
    return {lerp(a.r, b.r, t), lerp(a.g, b.g, t), lerp(a.b, b.b, t)};
}
inline Color3 clamp_c(const Color3& c) {
    return {std::clamp(c.r, 0.0f, 1.0f), std::clamp(c.g, 0.0f, 1.0f), std::clamp(c.b, 0.0f, 1.0f)};
}
inline Color3 shift_c(const Color3& c, float s) {
    return clamp_c({c.r + s * 0.45f, c.g + s * 0.2f, c.b - s * 0.35f});
}

uint32_t add_vert(MeshData& m, const Vec3& p, const Vec3& n, const Color3& c,
                  float u, float v, float irid, float emis, float top_l, float ao) {
    uint32_t idx = m.vertex_count();
    m.positions.push_back(p.x); m.positions.push_back(p.y); m.positions.push_back(p.z);
    Vec3 nn = norm3(n);
    m.normals.push_back(nn.x); m.normals.push_back(nn.y); m.normals.push_back(nn.z);
    m.colors.push_back(c.r); m.colors.push_back(c.g); m.colors.push_back(c.b);
    m.uvs.push_back(u); m.uvs.push_back(v);
    m.extras.push_back(irid); m.extras.push_back(emis); m.extras.push_back(top_l); m.extras.push_back(ao);
    return idx;
}

void add_tri(MeshData& m, uint32_t a, uint32_t b, uint32_t c) {
    if (a == b || b == c || a == c) return;
    m.indices.push_back(a); m.indices.push_back(b); m.indices.push_back(c);
}

void add_quad(MeshData& m, uint32_t a, uint32_t b, uint32_t c, uint32_t d) {
    add_tri(m, a, b, c);
    add_tri(m, a, c, d);
}

void add_flat_quad(MeshData& m, const Vec3& p0, const Vec3& p1, const Vec3& p2, const Vec3& p3,
                   const Color3& c0, const Color3& c1, const Color3& c2, const Color3& c3,
                   float irid, float emis, float top_l, float ao, float u0 = 0, float u1 = 1, float v0 = 0, float v1 = 1) {
    Vec3 n = norm3(cross3(sub3(p1, p0), sub3(p2, p0)));
    uint32_t i0 = add_vert(m, p0, n, c0, u0, v0, irid, emis, top_l, ao);
    uint32_t i1 = add_vert(m, p1, n, c1, u1, v0, irid, emis, top_l, ao);
    uint32_t i2 = add_vert(m, p2, n, c2, u1, v1, irid, emis, top_l, ao);
    uint32_t i3 = add_vert(m, p3, n, c3, u0, v1, irid, emis, top_l, ao);
    add_quad(m, i0, i1, i2, i3);
}

// Smooth tapered tube / branch segment for coral flora, organic roots, and foreground tendrils.
void add_tapered_tube(MeshData& m, const std::vector<Vec3>& pts, const std::vector<float>& radii,
                      int sides, const Color3& col_base, const Color3& col_tip,
                      float irid, float emis, float top_l, float ao) {
    if (pts.size() < 2) return;
    uint32_t base_idx = m.vertex_count();
    for (size_t i = 0; i < pts.size(); ++i) {
        Vec3 tang;
        if (i == 0) tang = norm3(sub3(pts[1], pts[0]));
        else if (i + 1 == pts.size()) tang = norm3(sub3(pts[i], pts[i - 1]));
        else tang = norm3(sub3(pts[i + 1], pts[i - 1]));

        Vec3 ref = (std::fabs(tang.y) > 0.9f) ? Vec3{1, 0, 0} : Vec3{0, 1, 0};
        Vec3 u = norm3(cross3(tang, ref));
        Vec3 v = norm3(cross3(tang, u));

        float t = static_cast<float>(i) / static_cast<float>(pts.size() - 1);
        Color3 col = mix_c(col_base, col_tip, t);
        float rad = radii[i];

        for (int s = 0; s < sides; ++s) {
            float ang = static_cast<float>(s) / static_cast<float>(sides) * 6.2831853f;
            Vec3 n = add3(mul3(u, std::cos(ang)), mul3(v, std::sin(ang)));
            Vec3 p = add3(pts[i], mul3(n, rad));
            add_vert(m, p, n, col, t, static_cast<float>(s) / sides, irid, lerp(emis * 0.4f, emis, t), top_l, ao);
        }
    }
    for (size_t i = 0; i + 1 < pts.size(); ++i) {
        uint32_t r0 = base_idx + static_cast<uint32_t>(i * sides);
        uint32_t r1 = base_idx + static_cast<uint32_t>((i + 1) * sides);
        for (int s = 0; s < sides; ++s) {
            int sn = (s + 1) % sides;
            add_quad(m, r0 + s, r0 + sn, r1 + sn, r1 + s);
        }
    }
}

// Sculpted organic torus-like ring / oval arch cutout silhouette!
void add_arch_ring_rib(MeshData& m, float cx, float cy, float cz, float rx, float ry,
                       float depth_z, float thick, int segs,
                       const Color3& c_inner, const Color3& c_outer,
                       float irid, float emis, float top_l, float ao, bool full_oval) {
    float a0 = full_oval ? 0.0f : 0.0f;
    float a1 = full_oval ? 6.2831853f : 3.14159265f;
    int count = full_oval ? segs : segs + 1;

    uint32_t base = m.vertex_count();
    for (int i = 0; i < count; ++i) {
        float t = static_cast<float>(i) / static_cast<float>(segs);
        float ang = lerp(a0, a1, t);
        float ca = std::cos(ang), sa = std::sin(ang);
        float nmod = 1.0f + 0.08f * std::sin(ang * 3.0f + cx * 0.1f);
        float x_in = cx + ca * rx * nmod;
        float y_in = cy + sa * ry * nmod;
        float x_out = cx + ca * (rx + thick) * nmod;
        float y_out = cy + sa * (ry + thick * 1.15f) * nmod;
        Vec3 n_out{ca, sa, 0.25f};
        Vec3 n_in{-ca, -sa, 0.2f};
        float zf = cz + depth_z * 0.5f;
        float zb = cz - depth_z * 0.5f;

        // 4 ring cross-section verts: front-in, front-out, back-out, back-in
        add_vert(m, {x_in, y_in, zf}, norm3(add3(n_in, {0,0,0.8f})), c_inner, t, 0.0f, irid, emis, top_l * (sa > 0 ? 0.8f : 0.2f), ao);
        add_vert(m, {x_out, y_out, zf}, norm3(add3(n_out, {0,0,0.7f})), c_outer, t, 0.5f, irid, emis * 0.6f, top_l, ao);
        add_vert(m, {x_out, y_out, zb}, norm3(add3(n_out, {0,0,-0.7f})), c_outer, t, 1.0f, irid, emis * 0.4f, top_l * 0.7f, ao * 0.85f);
        add_vert(m, {x_in, y_in, zb}, norm3(add3(n_in, {0,0,-0.8f})), c_inner, t, 0.5f, irid, emis * 0.8f, top_l * 0.3f, ao * 0.9f);
    }

    int links = full_oval ? segs : segs;
    for (int i = 0; i < links; ++i) {
        int ni = full_oval ? ((i + 1) % count) : (i + 1);
        uint32_t a = base + static_cast<uint32_t>(i * 4);
        uint32_t b = base + static_cast<uint32_t>(ni * 4);
        add_quad(m, a + 0, a + 1, b + 1, b + 0); // front face
        add_quad(m, a + 1, a + 2, b + 2, b + 1); // outer rim
        add_quad(m, a + 2, a + 3, b + 3, b + 2); // back face
        add_quad(m, a + 3, a + 0, b + 0, b + 3); // inner cutout wall
    }
}

// Fluted translucent hanging crystal drapery / stalactite sheet.
void add_drapery_curtain(MeshData& m, float x0, float y0, float x1, float y1,
                         float z, float max_drop, const Color3& top_col, const Color3& tip_col,
                         Rng& rng) {
    float span = std::fabs(x1 - x0);
    int cols = std::max(5, static_cast<int>(span / 1.55f));
    const int rows = 2;
    uint32_t base = m.vertex_count();

    float phase = rng.range(0.0f, 6.283f);
    for (int c = 0; c <= cols; ++c) {
        float u = static_cast<float>(c) / static_cast<float>(cols);
        float x = lerp(x0, x1, u);
        float y_top = lerp(y0, y1, u);
        float edge_taper = std::sin(u * 3.14159265f);
        float fluted = 0.55f + 0.45f * std::sin(u * 26.0f + phase) * std::sin(u * 10.7f - phase * 0.5f);
        float drop = max_drop * (0.28f + 0.72f * edge_taper) * (0.45f + 0.85f * fluted * rng.range(0.75f, 1.2f));
        float pleat_z = z + std::sin(u * 28.0f + phase) * 0.58f;

        for (int r = 0; r <= rows; ++r) {
            float v = static_cast<float>(r) / static_cast<float>(rows);
            float y = y_top - drop * v;
            float nz = std::cos(u * 28.0f + phase) * 0.7f;
            Vec3 n{std::sin(u * 16.0f) * 0.4f, -0.25f * v, (nz >= 0 ? 1.0f : -1.0f) * 0.85f};
            Color3 col = mix_c(top_col, tip_col, v * v);
            add_vert(m, {x, y, pleat_z}, n, col, u * 4.0f, v, 0.90f, lerp(0.18f, 0.82f, v), 0.1f, 0.9f);
        }
    }

    int stride = rows + 1;
    for (int c = 0; c < cols; ++c) {
        for (int r = 0; r < rows; ++r) {
            uint32_t a = base + static_cast<uint32_t>(c * stride + r);
            uint32_t b = base + static_cast<uint32_t>((c + 1) * stride + r);
            add_quad(m, a, b, b + 1, a + 1);
        }
    }
}

// Sunlit golden coral/root flora clusters perched on top rims (signature tiny-scale detail!).
void add_coral_bush(MeshData& m, const Vec3& root, float scale, const Color3& base_c, const Color3& tip_c, Rng& rng) {
    int stalks = rng.range_int(1, 3);
    for (int s = 0; s < stalks; ++s) {
        std::vector<Vec3> pts;
        std::vector<float> rads;
        Vec3 cur = root;
        Vec3 dir{rng.range(-0.5f, 0.5f), rng.range(0.75f, 1.0f), rng.range(-0.25f, 0.25f)};
        dir = norm3(dir);
        float len = scale * rng.range(0.55f, 1.05f);
        for (int i = 0; i <= 3; ++i) {
            float t = static_cast<float>(i) / 3.0f;
            pts.push_back(cur);
            rads.push_back(scale * 0.095f * (1.0f - 0.78f * t));
            dir = norm3(add3(dir, {rng.range(-0.48f, 0.48f), 0.35f, rng.range(-0.2f, 0.2f)}));
            cur = add3(cur, mul3(dir, len));
        }
        add_tapered_tube(m, pts, rads, 3, base_c, tip_c, 0.35f, 0.48f, 0.94f, 1.0f);

        if (pts.size() >= 3 && rng.next_f01() < 0.48f) {
            std::vector<Vec3> fork = {pts[1], add3(pts[1], {rng.range(-0.8f, 0.8f) * scale, 0.65f * scale, rng.range(-0.25f, 0.25f)})};
            std::vector<float> frad = {scale * 0.06f, scale * 0.015f};
            add_tapered_tube(m, fork, frad, 3, base_c, tip_c, 0.48f, 0.58f, 1.0f, 1.0f);
        }
    }
}

// Sculpted glowing cyan crystal basin/pouch hanging under central arches (iconic image centerpiece!).
void add_drip_pouch(MeshData& m, MeshData& accent_m, const Vec3& center, float rx, float ry,
                    const Color3& rim_c, const Color3& glow_c, Rng& rng) {
    const int rings = 6;
    const int sides = 12;
    uint32_t base = accent_m.vertex_count();

    for (int r = 0; r <= rings; ++r) {
        float v = static_cast<float>(r) / rings; // 0 = top attachment, 1 = bottom glowing tip
        float profile = std::sin(v * 3.14159265f) * (1.0f - v * 0.25f) + 0.08f * (1.0f - v);
        float y = center.y - v * ry;
        float rad_x = rx * std::max(0.06f, profile);
        float rad_z = rx * 0.55f * std::max(0.06f, profile);
        for (int s = 0; s < sides; ++s) {
            float ang = static_cast<float>(s) / sides * 6.2831853f;
            float flute = 1.0f + 0.14f * std::sin(ang * 5.0f + v * 3.0f);
            float x = center.x + std::cos(ang) * rad_x * flute;
            float z = center.z + std::sin(ang) * rad_z * flute;
            Vec3 n{std::cos(ang), -0.35f * v, std::sin(ang)};
            Color3 col = mix_c(rim_c, glow_c, smooth01(v));
            add_vert(accent_m, {x, y, z}, n, col, static_cast<float>(s) / sides, v, 0.92f, 0.72f + 0.35f * v, 0.3f, 1.0f);
        }
    }
    for (int r = 0; r < rings; ++r) {
        for (int s = 0; s < sides; ++s) {
            int sn = (s + 1) % sides;
            uint32_t a = base + static_cast<uint32_t>(r * sides + s);
            uint32_t b = base + static_cast<uint32_t>(r * sides + sn);
            uint32_t c = base + static_cast<uint32_t>((r + 1) * sides + sn);
            uint32_t d = base + static_cast<uint32_t>((r + 1) * sides + s);
            add_quad(accent_m, a, b, c, d);
        }
    }

    // Thin glowing icicle needles descending from pouch bottom
    for (int k = 0; k < 5; ++k) {
        float ox = rng.range(-rx * 0.65f, rx * 0.65f);
        float oz = rng.range(-rx * 0.25f, rx * 0.25f);
        float len = rng.range(1.6f, 4.2f);
        std::vector<Vec3> pts = {
            {center.x + ox, center.y - ry * 0.62f, center.z + oz},
            {center.x + ox * 0.92f, center.y - ry * 0.62f - len * 0.55f, center.z + oz},
            {center.x + ox * 0.85f, center.y - ry * 0.62f - len, center.z + oz}
        };
        std::vector<float> rads = {0.26f, 0.14f, 0.03f};
        add_tapered_tube(m, pts, rads, 5, rim_c, glow_c, 0.95f, 0.88f, 0.4f, 1.0f);
    }
}

void add_platform_mesh(const PlatformDef& p, const BiomePalette& pal, WorldData& w,
                       MeshData& terrain, MeshData& drapery, MeshData& flora, MeshData& accent,
                       Rng& rng) {
    if (p.curve.size() < 2) return;
    size_t N = p.curve.size();

    Color3 top_col = shift_c(pal.top_rim, p.color_shift);
    Color3 mid_col = shift_c(pal.mid_opal, p.color_shift);
    Color3 bot_col = mix_c(pal.deep_wall, pal.mid_opal, 0.45f);
    Color3 rim_glow = mix_c(pal.top_rim, pal.accent_glow, 0.28f);

    uint32_t base = terrain.vertex_count();
    float cum_x = 0.0f;

    // Cross-section ring of 6 vertices per station along the sweeping curve:
    // 0: back-top, 1: front-top (with subtle lip), 2: front-upper-side, 3: front-bottom, 4: back-bottom, 5: back-upper-side
    for (size_t i = 0; i < N; ++i) {
        const Vec2& pt = p.curve[i];
        if (i > 0) {
            cum_x += std::hypot(pt.x - p.curve[i - 1].x, pt.y - p.curve[i - 1].y);
        }
        float t = static_cast<float>(i) / static_cast<float>(N - 1);
        float bell = std::sin(t * 3.14159265f);
        float noise_m = fbm2(pt.x * 0.12f, pt.y * 0.12f, 3, static_cast<uint32_t>(w.seed));
        float th = p.thickness * (0.68f + 0.52f * bell) + p.arch_drop * 0.25f * (1.0f - std::sin(t * 3.14159265f));
        if (p.has_arch_ribs && p.arch_drop > 0.5f) {
            // Sweeping thicker haunches at left/right bridge ends, thin graceful crown at center!
            th = p.thickness * 0.85f + p.arch_drop * 0.55f * (1.0f - 0.65f * bell);
        }

        // Front & back Z flair for painterly wide perspective ribbon feel
        float zf = p.z_front + (noise_m - 0.5f) * 1.4f + (p.is_hero ? 0.6f * bell : 0.0f);
        float zb = p.z_back - (noise_m - 0.5f) * 2.2f - (p.is_hero ? 1.8f * bell : 0.0f);
        float u = cum_x * p.uv_scale;

        float irid_side = p.is_hero ? 0.92f : 0.78f;

        // 0: back top deck
        add_vert(terrain, {pt.x, pt.y + 0.18f, zb}, {0.0f, 1.0f, -0.15f}, mix_c(top_col, mid_col, 0.28f), u, 0.0f, 0.48f, 0.14f, 0.92f, 0.85f);
        // 1: front top deck (glowing sunlit rim!)
        add_vert(terrain, {pt.x, pt.y + 0.06f, zf}, {0.0f, 0.96f, 0.25f}, top_col, u, 0.35f, 0.42f, 0.28f, 1.0f, 1.0f);
        // 2: front upper chamfer/lip
        add_vert(terrain, {pt.x, pt.y - 0.55f, zf + 0.22f}, {0.0f, 0.18f, 0.98f}, rim_glow, u, 0.5f, irid_side, 0.24f, 0.68f, 1.0f);
        // 3: front lower underside edge
        add_vert(terrain, {pt.x, pt.y - th, zf - 0.95f}, {0.0f, -0.72f, 0.68f}, mid_col, u, 0.82f, irid_side, 0.20f, 0.05f, 0.72f);
        // 4: back lower underside edge
        add_vert(terrain, {pt.x, pt.y - th * 1.15f, zb + 0.9f}, {0.0f, -0.82f, -0.58f}, bot_col, u, 1.0f, 0.88f, 0.12f, 0.0f, 0.58f);
        // 5: back upper shoulder
        add_vert(terrain, {pt.x, pt.y - 0.6f, zb - 0.2f}, {0.0f, 0.22f, -0.96f}, mid_col, u, 0.2f, 0.68f, 0.10f, 0.45f, 0.72f);
    }

    for (size_t i = 0; i + 1 < N; ++i) {
        uint32_t a = base + static_cast<uint32_t>(i * 6);
        uint32_t b = base + static_cast<uint32_t>((i + 1) * 6);
        add_quad(terrain, a + 0, b + 0, b + 1, a + 1); // Top sunlit deck
        add_quad(terrain, a + 1, b + 1, b + 2, a + 2); // Glowing lip
        add_quad(terrain, a + 2, b + 2, b + 3, a + 3); // Sculpted front face
        add_quad(terrain, a + 3, b + 3, b + 4, a + 4); // Underside belly
        add_quad(terrain, a + 4, b + 4, b + 5, a + 5); // Back face
        add_quad(terrain, a + 5, b + 5, b + 0, a + 0); // Back rim
    }

    // End caps
    uint32_t e0 = base;
    uint32_t e1 = base + static_cast<uint32_t>((N - 1) * 6);
    add_quad(terrain, e0 + 0, e0 + 1, e0 + 2, e0 + 3);
    add_quad(terrain, e0 + 0, e0 + 3, e0 + 4, e0 + 5);
    add_quad(terrain, e1 + 0, e1 + 3, e1 + 2, e1 + 1);
    add_quad(terrain, e1 + 0, e1 + 5, e1 + 4, e1 + 3);

    float span = std::fabs(p.curve.back().x - p.curve.front().x);

    // Sculpted solid arched spandrel apron with smooth carved elliptical window openings!
    // (Replaces disconnected floating oval rings with cohesive organic curved bridge masonry.)
    if ((p.has_cutouts || p.has_arch_ribs) && span > 16.0f && p.arch_drop > 0.5f) {
        int holes = p.has_cutouts ? std::clamp(static_cast<int>(span / 22.0f), 1, 3) : 1;
        float panel_z_f = p.z_front - 0.82f;
        float panel_z_b = p.z_back + 0.82f;
        Color3 sp_top = mix_c(mid_col, top_col, 0.25f);
        Color3 sp_bot = mix_c(bot_col, pal.accent_glow, 0.30f);

        size_t rib_base = terrain.vertex_count();
        for (size_t i = 0; i < N; ++i) {
            const auto& pt = p.curve[i];
            float t = static_cast<float>(i) / static_cast<float>(N - 1);
            float bell = std::sin(t * 3.14159265f);
            // Smooth rounded scalloped arch wave (zero sharp V-pinch creases!)
            float pier = 0.5f + 0.5f * std::cos(t * static_cast<float>(holes) * 6.2831853f);
            float arch_drop_mod = 0.28f + 0.72f * (pier * pier);
            float y_top = pt.y - p.thickness * 0.92f;
            float y_bot = pt.y - p.thickness - p.arch_drop * arch_drop_mod * (0.45f + 0.55f * bell);
            float zf = lerp(panel_z_f, panel_z_b, 0.14f);
            float zb = lerp(panel_z_f, panel_z_b, 0.86f);
            Color3 c_bot = mix_c(sp_bot, pal.deep_wall, 0.38f * pier);

            add_vert(terrain, {pt.x, y_top, zf}, {0.0f, 0.0f, 1.0f}, sp_top, t * 2.0f, 0.0f, 0.86f, 0.12f, 0.28f, 0.88f);
            add_vert(terrain, {pt.x, y_bot, zf}, {0.0f, -0.5f, 0.85f}, c_bot, t * 2.0f, 1.0f, 0.95f, 0.24f, 0.04f, 0.65f);
            add_vert(terrain, {pt.x, y_bot, zb}, {0.0f, -0.5f, -0.85f}, c_bot, t * 2.0f, 1.0f, 0.95f, 0.18f, 0.0f, 0.52f);
            add_vert(terrain, {pt.x, y_top, zb}, {0.0f, 0.0f, -1.0f}, sp_top, t * 2.0f, 0.0f, 0.82f, 0.08f, 0.12f, 0.70f);
        }
        for (size_t i = 0; i + 1 < N; ++i) {
            uint32_t a = static_cast<uint32_t>(rib_base + i * 4);
            uint32_t b = static_cast<uint32_t>(rib_base + (i + 1) * 4);
            add_quad(terrain, a + 0, a + 1, b + 1, b + 0); // Front arched spandrel
            add_quad(terrain, a + 1, a + 2, b + 2, b + 1); // Curved soffit underside
            add_quad(terrain, a + 2, a + 3, b + 3, b + 2); // Back arched spandrel
        }
    }

    // Hero secondary sweeping hollow arch rib right below Dawn Terrace main spans
    if (p.is_hero && p.has_cutouts && span > 45.0f) {
        const auto& mid = p.curve[N / 2];
        float rx = span * 0.23f;
        float ry = p.arch_drop * 0.82f;
        add_arch_ring_rib(terrain, mid.x - span * 0.18f, mid.y - p.thickness - ry * 0.55f, 0.2f,
                          rx, ry, 3.2f, 1.35f, 20,
                          pal.top_rim, mid_col, 0.95f, 0.24f, 0.42f, 0.82f, false);
        add_arch_ring_rib(terrain, mid.x + span * 0.18f, mid.y - p.thickness - ry * 0.52f, -0.4f,
                          rx * 0.92f, ry * 0.95f, 3.0f, 1.25f, 20,
                          pal.accent_glow, mid_col, 0.95f, 0.28f, 0.36f, 0.82f, false);
    }

    // Glowing hanging cyan crystal pouch/basin under central bridge spans
    if (p.has_drip_pouch && N >= 5) {
        const auto& mid = p.curve[N / 2];
        add_drip_pouch(drapery, accent, {mid.x, mid.y - p.thickness * 0.85f, 0.0f},
                       p.is_hero ? 6.8f : 3.8f,
                       p.is_hero ? 5.2f : 3.2f,
                       mid_col, pal.accent_glow, rng);
    }

    // Fluted translucent hanging mineral drapery beneath platform spans
    if (p.has_drapery && span > 8.0f) {
        int bands = std::max(1, static_cast<int>(span / 16.0f));
        for (int b = 0; b < bands; ++b) {
            float t0 = static_cast<float>(b) / static_cast<float>(bands);
            float t1 = static_cast<float>(b + 1) / static_cast<float>(bands);
            size_t i0 = std::min(N - 1, static_cast<size_t>(t0 * (N - 1)));
            size_t i1 = std::min(N - 1, static_cast<size_t>(t1 * (N - 1)));
            float drop = rng.range(2.6f, p.is_hero ? 7.6f : 5.2f);
            float dz = lerp(p.z_back, p.z_front, rng.range(0.32f, 0.84f));
            add_drapery_curtain(drapery, p.curve[i0].x, p.curve[i0].y - p.thickness * 0.68f,
                                p.curve[i1].x, p.curve[i1].y - p.thickness * 0.68f,
                                dz, drop, mid_col, pal.accent_glow, rng);
        }
    }

    // Sunlit golden coral-root flora perched along top bridge rims
    if (p.has_flora) {
        int count = std::max(2, static_cast<int>(span / (p.is_hero ? 4.8f : 9.5f)));
        for (int f = 0; f < count; ++f) {
            if (!p.is_hero && rng.next_f01() < 0.42f) continue;
            float tf = rng.range(0.05f, 0.95f);
            size_t idx = std::min(N - 1, static_cast<size_t>(tf * (N - 1)));
            const auto& pt = p.curve[idx];
            float fz = rng.range(0.0f, 1.0f) < 0.55f ? (p.z_back + 0.5f) : (p.z_front - 0.5f);
            add_coral_bush(flora, {pt.x, pt.y + 0.05f, fz}, rng.range(0.75f, p.is_hero ? 1.65f : 1.3f),
                           pal.mid_opal, pal.top_rim, rng);
        }
    }
}

void add_wall_mesh(const WallDef& wd, const BiomePalette& pal, MeshData& terrain, Rng& rng) {
    float h = wd.y1 - wd.y0;
    if (h < 1.0f) return;
    int segs = std::max(3, static_cast<int>(h / 3.8f));
    Color3 c_top = mix_c(pal.mid_opal, pal.top_rim, 0.35f);
    Color3 c_deep = pal.deep_wall;
    float nx = wd.solid_left ? 1.0f : -1.0f;

    uint32_t base = terrain.vertex_count();
    for (int i = 0; i <= segs; ++i) {
        float t = static_cast<float>(i) / segs;
        float y = lerp(wd.y0, wd.y1, t);
        float bulge = std::sin(t * 3.14159f) * (wd.climbable ? 0.55f : 1.0f) + (fbm2(wd.x * 0.1f, y * 0.25f, 3, 71u) - 0.5f) * 1.4f;
        float x_in = wd.x + nx * (0.4f + bulge * 0.5f);
        float x_out = wd.x - nx * wd.thickness;
        Color3 c = mix_c(c_deep, wd.climbable ? pal.accent_glow : c_top, 0.25f + 0.45f * std::sin(t * 3.14159f));
        float irid = wd.climbable ? 0.96f : 0.65f;
        float emis = wd.climbable ? 0.28f : 0.08f;

        // 4-vert ring: front-in, back-in, back-out, front-out
        add_vert(terrain, {x_in, y, wd.z_front}, {nx, 0, 0.45f}, c, t, 0, irid, emis, 0.2f, 0.9f);
        add_vert(terrain, {x_in, y, wd.z_back},  {nx, 0, -0.45f}, mix_c(c, c_deep, 0.4f), t, 1, irid, emis * 0.5f, 0.0f, 0.7f);
        add_vert(terrain, {x_out, y, wd.z_back}, {-nx, 0, -0.45f}, c_deep, t, 0.5f, 0.4f, 0.04f, 0.0f, 0.45f);
        add_vert(terrain, {x_out, y, wd.z_front},{-nx, 0, 0.45f}, c_deep, t, 0.2f, 0.5f, 0.05f, 0.1f, 0.6f);
    }
    for (int i = 0; i < segs; ++i) {
        uint32_t a = base + static_cast<uint32_t>(i * 4);
        uint32_t b = base + static_cast<uint32_t>((i + 1) * 4);
        for (int k = 0; k < 4; ++k) {
            int kn = (k + 1) % 4;
            add_quad(terrain, a + k, b + k, b + kn, a + kn);
        }
    }
    // Cap bottom & top
    add_quad(terrain, base, base + 1, base + 2, base + 3);
    uint32_t top = base + static_cast<uint32_t>(segs * 4);
    add_quad(terrain, top, top + 3, top + 2, top + 1);
    (void)rng;
}

// Dark organic perforated root-web framing arches (Z = +10..+20) framing hero vista like the reference image!
void add_foreground_arch_frame(const RoomDef& r, const BiomePalette& pal, MeshData& fg, Rng& rng) {
    if (!r.has_hero_vista && r.kind != RoomKind::FinalBoss && r.kind != RoomKind::RelicAltar) {
        return; // Keep 3D overview clean — no repeated floating sticks pasted across all 40 rooms!
    }
    bool hero = r.has_hero_vista;
    Color3 dark_core{0.07f, 0.03f, 0.11f};
    Color3 dark_rim = mix_c(dark_core, pal.mid_opal, 0.45f);
    float zf = hero ? 14.5f : 15.5f;

    if (hero) {
        // Sweeping right-edge dark perforated cave frame directly echoing the reference silhouette!
        std::vector<Vec3> right_arch = {
            {r.x1 - 1.0f, r.y0 - 6.0f, zf},
            {r.x1 - 7.5f, r.y0 + 6.0f, zf - 0.6f},
            {r.x1 - 13.5f, r.y0 + 20.0f, zf - 0.4f},
            {r.x1 - 21.0f, r.y1 + 6.0f, zf + 0.2f}
        };
        add_tapered_tube(fg, right_arch, {5.6f, 4.2f, 3.2f, 4.8f}, 10, dark_core, dark_rim, 0.30f, 0.04f, 0.1f, 0.3f);

        // Delicate perforated oval root windows nestled inside right framing silhouette
        add_arch_ring_rib(fg, r.x1 - 11.0f, r.y0 + 13.0f, zf - 0.2f,
                          5.8f, 8.2f, 2.8f, 1.85f, 16,
                          dark_rim, dark_core, 0.42f, 0.06f, 0.1f, 0.25f, true);
        add_arch_ring_rib(fg, r.x1 - 16.5f, r.y0 + 24.5f, zf + 0.1f,
                          3.8f, 4.6f, 2.4f, 1.25f, 14,
                          pal.mid_opal, dark_core, 0.48f, 0.08f, 0.1f, 0.25f, true);

        // Left sweeping organic overhang & bottom-left perforated rock rim
        std::vector<Vec3> left_arch = {
            {r.x0 - 4.0f, r.y0 - 4.0f, zf + 1.0f},
            {r.x0 + 3.5f, r.y0 + 10.0f, zf + 0.4f},
            {r.x0 + 9.0f, r.y0 + 26.0f, zf + 0.6f},
            {r.x0 + 22.0f, r.y1 + 7.0f, zf + 0.8f}
        };
        add_tapered_tube(fg, left_arch, {5.2f, 3.4f, 2.8f, 4.6f}, 10, dark_core, dark_rim, 0.28f, 0.04f, 0.1f, 0.3f);

        // Top ceiling sweeping canopy frame framing the upper skylight shaft
        std::vector<Vec3> top_frame = {
            {r.x0 - 2.0f, r.y1 + 3.0f, zf + 0.6f},
            {r.x0 + 20.0f, r.y1 + 0.5f, zf + 0.4f},
            {r.x0 + 44.0f, r.y1 + 3.5f, zf + 0.4f},
            {r.x1 - 12.0f, r.y1 + 2.5f, zf + 0.5f}
        };
        add_tapered_tube(fg, top_frame, {4.6f, 3.0f, 2.4f, 4.2f}, 8, dark_core, dark_rim, 0.25f, 0.02f, 0.1f, 0.25f);

        // Lower foreground web silhouettes framing the bottom edge
        add_arch_ring_rib(fg, r.x0 + 16.0f, r.y0 + 0.2f, zf + 2.2f,
                          8.5f, 3.2f, 2.4f, 1.35f, 16,
                          dark_rim, dark_core, 0.35f, 0.04f, 0.1f, 0.25f, false);
        add_arch_ring_rib(fg, r.x0 + 34.0f, r.y0 - 0.8f, zf + 2.4f,
                          6.2f, 2.6f, 2.2f, 1.1f, 14,
                          dark_rim, dark_core, 0.35f, 0.04f, 0.1f, 0.25f, false);
    } else {
        // Subtle corner vignette rock ribs on Boss / Relic Altar chambers only
        add_arch_ring_rib(fg, r.x0 + 3.0f, r.y0 + (r.y1 - r.y0) * 0.5f, zf,
                          4.0f, (r.y1 - r.y0) * 0.42f, 2.4f, 1.6f, 14,
                          dark_rim, dark_core, 0.3f, 0.04f, 0.1f, 0.3f, false);
        add_arch_ring_rib(fg, r.x1 - 3.0f, r.y0 + (r.y1 - r.y0) * 0.5f, zf,
                          4.0f, (r.y1 - r.y0) * 0.42f, 2.4f, 1.6f, 14,
                          dark_rim, dark_core, 0.3f, 0.04f, 0.1f, 0.3f, false);
    }
    (void)rng;
}

// Distant receding cathedral cavern shells, giant ceiling vaults & serpentine background bridges!
void add_background_cathedral(const WorldData& w, MeshData& bg, MeshData& drapery, Rng& rng) {
    // 1. Per-room curved background cave vaults & distant receding bridges
    for (const auto& r : w.rooms) {
        const auto& pal = w.biomes[static_cast<size_t>(r.biome)];
        float cx = (r.x0 + r.x1) * 0.5f;
        float rw = r.x1 - r.x0;
        float rh = r.y1 - r.y0;
        float z_back = r.has_hero_vista ? -52.0f : -36.0f;

        // Curved scalloped cathedral backdrop shell
        const int cols = 8;
        const int rows = 5;
        uint32_t base = bg.vertex_count();
        for (int i = 0; i <= cols; ++i) {
            float u = static_cast<float>(i) / cols;
            float x = lerp(r.x0 - 16.0f, r.x1 + 16.0f, u);
            float arch_z = z_back - std::sin(u * 3.14159f) * (r.has_hero_vista ? 44.0f : 26.0f);
            for (int j = 0; j <= rows; ++j) {
                float v = static_cast<float>(j) / rows;
                float y = lerp(r.y0 - 14.0f, r.y1 + 18.0f + std::sin(u * 3.14159f) * 14.0f, v);
                float n = fbm2(x * 0.04f, y * 0.05f, 3, 211u);
                float zz = arch_z - (n - 0.5f) * 18.0f;
                Color3 col = mix_c(pal.deep_wall, pal.mid_opal, smooth01(v) * 0.55f + n * 0.25f);
                if (r.open_ceiling && v > 0.72f) {
                    col = mix_c(col, pal.light_top, (v - 0.72f) * 1.4f);
                }
                add_vert(bg, {x, y, zz}, {0.0f, -0.25f, 1.0f}, col, u * 3.0f, v * 2.0f, 0.72f, v > 0.78f ? 0.24f : 0.08f, v * 0.45f, 0.5f + 0.4f * n);
            }
        }
        int stride = rows + 1;
        for (int i = 0; i < cols; ++i) {
            for (int j = 0; j < rows; ++j) {
                uint32_t a = base + static_cast<uint32_t>(i * stride + j);
                uint32_t b = base + static_cast<uint32_t>((i + 1) * stride + j);
                add_quad(bg, a, b, b + 1, a + 1);
            }
        }

        // Giant vaulted sweeping background archways & distant bridges at Z = -18, -32, -52
        int layers = r.has_hero_vista ? 4 : 2;
        for (int li = 0; li < layers; ++li) {
            float lz = -16.0f - static_cast<float>(li) * 14.5f;
            float rx = rw * rng.range(0.32f, 0.56f);
            float ry = rh * rng.range(0.32f, 0.52f);
            float ay = r.y0 + rh * rng.range(0.28f, 0.65f);
            float ax = cx + rng.range(-rw * 0.2f, rw * 0.2f);
            Color3 c_in = mix_c(pal.top_rim, pal.accent_glow, rng.range(0.15f, 0.6f));
            Color3 c_out = mix_c(pal.mid_opal, pal.fog_color, 0.35f + li * 0.14f);
            add_arch_ring_rib(bg, ax, ay, lz, rx, ry, 3.8f, rng.range(1.6f, 2.8f), 18,
                              c_in, c_out, 0.85f, 0.18f, 0.45f, 0.72f, (li % 2 == 1));
        }

        // Ceiling stalactite cathedral curtains hanging along upper vaults
        if (r.has_hero_vista || rw > 54.0f) {
            float ceil_y = r.y1 + (r.open_ceiling ? 4.0f : -0.5f);
            add_drapery_curtain(drapery, r.x0 + 4.0f, ceil_y, r.x0 + rw * 0.42f, ceil_y - 2.0f,
                                rng.range(-6.0f, 3.0f), r.has_hero_vista ? 11.5f : 7.0f,
                                pal.mid_opal, pal.top_rim, rng);
            add_drapery_curtain(drapery, r.x0 + rw * 0.58f, ceil_y - 1.5f, r.x1 - 4.0f, ceil_y,
                                rng.range(-10.0f, -2.0f), r.has_hero_vista ? 10.5f : 6.5f,
                                pal.mid_opal, pal.accent_glow, rng);
        }

        // Extra distant serpentine sky-bridges right behind Dawn Terrace for jaw-dropping parallax!
        if (r.has_hero_vista) {
            for (int k = 0; k < 4; ++k) {
                float zk = -18.0f - k * 14.0f;
                float yk = 9.0f + k * 5.2f;
                std::vector<Vec3> spine;
                std::vector<float> rads;
                for (int s = 0; s <= 12; ++s) {
                    float t = static_cast<float>(s) / 12.0f;
                    float sx = lerp(-12.0f, 118.0f, t);
                    float sy = yk + std::sin(t * 4.5f + k * 1.1f) * 3.8f;
                    float sz = zk + std::cos(t * 3.8f + k) * 4.5f;
                    spine.push_back({sx, sy, sz});
                    rads.push_back(1.25f + 0.55f * std::sin(t * 3.14159f));
                }
                add_tapered_tube(bg, spine, rads, 6, pal.mid_opal, pal.top_rim, 0.85f, 0.25f, 0.72f, 0.8f);
            }
        }
    }
}

void add_river_mesh(const RiverRibbonDef& rv, MeshData& river) {
    if (rv.centerline.size() < 2) return;
    size_t N = rv.centerline.size();
    uint32_t base = river.vertex_count();
    for (size_t i = 0; i < N; ++i) {
        float t = static_cast<float>(i) / static_cast<float>(N - 1);
        const Vec3& c = rv.centerline[i];
        Vec3 tang;
        if (i == 0) tang = norm3(sub3(rv.centerline[1], c));
        else if (i + 1 == N) tang = norm3(sub3(c, rv.centerline[i - 1]));
        else tang = norm3(sub3(rv.centerline[i + 1], rv.centerline[i - 1]));
        Vec3 side = norm3(cross3(tang, {0, 1, 0}));
        float hw = lerp(rv.start_width, rv.end_width, t) * 0.5f;
        Color3 col = mix_c(rv.color_a, rv.color_b, t);

        add_vert(river, add3(c, mul3(side, -hw)), {0, 1, 0}, col, t * 4.0f, 0.0f, 0.95f, 0.65f, 0.9f, 1.0f);
        add_vert(river, c, {0, 1, 0}, mix_c(col, {1, 1, 1}, 0.28f), t * 4.0f, 0.5f, 1.0f, 0.88f, 1.0f, 1.0f);
        add_vert(river, add3(c, mul3(side, hw)), {0, 1, 0}, col, t * 4.0f, 1.0f, 0.95f, 0.65f, 0.9f, 1.0f);
    }
    for (size_t i = 0; i + 1 < N; ++i) {
        uint32_t a = base + static_cast<uint32_t>(i * 3);
        uint32_t b = base + static_cast<uint32_t>((i + 1) * 3);
        add_quad(river, a + 0, b + 0, b + 1, a + 1);
        add_quad(river, a + 1, b + 1, b + 2, a + 2);
    }
}

void add_poi_monument_mesh(const PoiDef& poi, const BiomePalette& pal, MeshData& accent, Rng& rng) {
    // Only build subtle sculptural world pedestals/arches (animated glowing orbs/icons live in Three.js!)
    if (poi.kind == PoiKind::SaveShrine || poi.kind == PoiKind::TravelMirror ||
        poi.kind == PoiKind::RelicDash || poi.kind == PoiKind::RelicWing ||
        poi.kind == PoiKind::RelicClaw || poi.kind == PoiKind::RelicPhase) {
        add_arch_ring_rib(accent, poi.pos.x, poi.pos.y + 1.8f, -1.6f, 2.2f, 3.0f, 0.7f, 0.42f, 12,
                          pal.top_rim, pal.accent_glow, 0.98f, 0.75f, 0.9f, 1.0f, false);
    } else if (poi.kind == PoiKind::LoreMonolith) {
        std::vector<Vec3> pts = {{poi.pos.x, poi.pos.y - 1.2f, -1.5f}, {poi.pos.x, poi.pos.y + 2.4f, -1.4f}};
        std::vector<float> rads = {0.75f, 0.25f};
        add_tapered_tube(accent, pts, rads, 6, pal.mid_opal, pal.top_rim, 0.92f, 0.6f, 0.8f, 1.0f);
    }
    (void)rng;
}

void add_gate_arch_frame(const GateDef& g, const BiomePalette& pal, MeshData& accent) {
    // Frame gated doorways with prismatic crystal rings so players clearly spot ability locks!
    Color3 col = pal.accent_glow;
    if (g.kind == GateKind::DashBarrier)   col = {1.0f, 0.62f, 0.34f};
    if (g.kind == GateKind::PrismSeal)     col = {0.94f, 0.34f, 0.96f};
    if (g.kind == GateKind::TriKeyGate)    col = {1.0f, 0.94f, 0.50f};
    if (g.kind == GateKind::ShortcutLatch) col = {0.42f, 0.96f, 0.74f};

    if (g.vertical) {
        add_arch_ring_rib(accent, g.pos.x, g.pos.y, 0.0f, 1.4f, g.height * 0.52f, 2.2f, 0.48f, 12,
                          col, mix_c(col, {1, 1, 1}, 0.35f), 0.98f, 0.68f, 0.8f, 1.0f, true);
    } else {
        add_arch_ring_rib(accent, g.pos.x, g.pos.y, 0.0f, g.width * 0.52f, 1.2f, 2.2f, 0.48f, 12,
                          col, mix_c(col, {1, 1, 1}, 0.35f), 0.98f, 0.68f, 0.8f, 1.0f, true);
    }
}

} // namespace

void build_world_meshes(WorldData& w) {
    for (auto& m : w.meshes) {
        m.positions.clear();
        m.normals.clear();
        m.colors.clear();
        m.uvs.clear();
        m.extras.clear();
        m.indices.clear();
    }

    Rng rng(w.seed ^ 0xA511E9B3ULL);
    auto& terrain = w.meshes[static_cast<size_t>(MeshLayer::TerrainOpal)];
    auto& drapery = w.meshes[static_cast<size_t>(MeshLayer::DraperyCurtain)];
    auto& flora   = w.meshes[static_cast<size_t>(MeshLayer::CoralFlora)];
    auto& fg      = w.meshes[static_cast<size_t>(MeshLayer::ForegroundDark)];
    auto& bg      = w.meshes[static_cast<size_t>(MeshLayer::BackgroundVault)];
    auto& river   = w.meshes[static_cast<size_t>(MeshLayer::RiverSurface)];
    auto& accent  = w.meshes[static_cast<size_t>(MeshLayer::CrystalAccent)];

    for (const auto& r : w.rooms) {
        const auto& pal = w.biomes[static_cast<size_t>(r.biome)];
        for (const auto& p : r.platforms) {
            add_platform_mesh(p, pal, w, terrain, drapery, flora, accent, rng);
        }
        for (const auto& wd : r.walls) {
            add_wall_mesh(wd, pal, terrain, rng);
        }
        add_foreground_arch_frame(r, pal, fg, rng);
    }

    add_background_cathedral(w, bg, drapery, rng);

    for (const auto& rv : w.rivers) {
        add_river_mesh(rv, river);
    }
    for (const auto& poi : w.pois) {
        const auto& r = w.rooms[poi.room_id];
        add_poi_monument_mesh(poi, w.biomes[static_cast<size_t>(r.biome)], accent, rng);
    }
    for (const auto& g : w.gates) {
        const auto& r = w.rooms[g.room_a];
        add_gate_arch_frame(g, w.biomes[static_cast<size_t>(r.biome)], accent);
    }
    // Unused helper guard
    (void)add_flat_quad;
}

} // namespace prism
