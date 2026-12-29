#pragma once

#include <array>
#include <cstdint>
#include <string>
#include <vector>

namespace prism {

struct Vec2 {
    float x = 0.0f;
    float y = 0.0f;
};

struct Vec3 {
    float x = 0.0f;
    float y = 0.0f;
    float z = 0.0f;
};

struct Color3 {
    float r = 1.0f;
    float g = 1.0f;
    float b = 1.0f;
};

// Ability flags required for Metroidvania gating and solver validation.
enum AbilityFlag : uint32_t {
    ABILITY_NONE        = 0u,
    ABILITY_PRISM_DASH  = 1u << 0,
    ABILITY_OPAL_WING   = 1u << 1, // Double jump
    ABILITY_CRYSTAL_CLAW= 1u << 2, // Wall cling / wall jump
    ABILITY_PHASE_SHIFT = 1u << 3, // Refraction phase through prism seals
    KEY_CORAL           = 1u << 4,
    KEY_ASTRAL          = 1u << 5,
    KEY_ABYSS           = 1u << 6,
    ALL_KEYS_MASK       = KEY_CORAL | KEY_ASTRAL | KEY_ABYSS,
};

enum class BiomeId : uint32_t {
    DawnTerrace   = 0,
    CoralAtrium   = 1,
    AzureGrotto   = 2,
    OpalSpire     = 3,
    AmethystHalls = 4,
    ObsidianRoots = 5,
    CrownSanctum  = 6,
};

enum class RoomKind : uint32_t {
    Normal       = 0,
    Spawn        = 1,
    Hub          = 2,
    SaveShrine   = 3,
    RelicAltar   = 4,
    SubBoss      = 5,
    FinalBoss    = 6,
    SecretVault  = 7,
    GateChamber  = 8,
    VerticalShaft= 9,
};

enum class GateKind : uint32_t {
    Open         = 0,
    DashBarrier  = 1, // Requires ABILITY_PRISM_DASH
    HighLedge    = 2, // Requires ABILITY_OPAL_WING
    WallShaft    = 3, // Requires ABILITY_CRYSTAL_CLAW
    PrismSeal    = 4, // Requires ABILITY_PHASE_SHIFT
    TriKeyGate   = 5, // Requires KEY_CORAL | KEY_ASTRAL | KEY_ABYSS
    OneWayDrop   = 6, // Passable only from higher/first room to lower/second
    ShortcutLatch= 7, // Opened from the destination side (tracked as room latch)
};

enum class ColliderKind : uint32_t {
    SolidFloor   = 0,
    OneWayBridge = 1,
    SolidWall    = 2,
    ClimbWall    = 3, // Wall-jumpable fluted crystal surface
    Ceiling      = 4,
    HazardPool   = 5,
    GateBarrier  = 6,
};

enum class PoiKind : uint32_t {
    SpawnPoint     = 0,
    SaveShrine     = 1,
    TravelMirror   = 2,
    RelicDash      = 3,
    RelicWing      = 4,
    RelicClaw      = 5,
    RelicPhase     = 6,
    KeyCoral       = 7,
    KeyAstral      = 8,
    KeyAbyss       = 9,
    HealthShard    = 10,
    LoreMonolith   = 11,
    SubBossCoral   = 12,
    SubBossAbyss   = 13,
    FinalBoss      = 14,
};

enum class MeshLayer : uint32_t {
    TerrainOpal      = 0, // Main playable curved bridges, terraces, arches (Z ~ -8..+8)
    DraperyCurtain   = 1, // Translucent fluted hanging stalactites & crystal curtains
    CoralFlora       = 2, // Sunlit branching golden-pearl coral root twigs
    ForegroundDark   = 3, // Deep plum-obsidian perforated framing arches (Z ~ +10..+24)
    BackgroundVault  = 4, // Receding cathedral cave vaults & distant serpentine bridges (Z ~ -14..-150)
    RiverSurface     = 5, // Shimmering luminous water ribbons in lower depths
    CrystalAccent    = 6, // Hanging glowing cyan pouches, shrine spires, prism crystals
};

struct BiomePalette {
    BiomeId id = BiomeId::DawnTerrace;
    const char* name_en = "";
    const char* name_ja = "";
    Color3 top_rim;
    Color3 mid_opal;
    Color3 deep_wall;
    Color3 accent_glow;
    Color3 fog_color;
    Color3 light_top;
    Color3 light_bottom;
    float fog_density = 0.0042f;
};

struct PhysicsConfig {
    float gravity = 38.0f;
    float run_speed = 12.5f;
    float jump_speed = 16.5f;
    float double_jump_speed = 15.8f;
    float dash_speed = 30.0f;
    float dash_duration = 0.26f;
    float player_width = 0.9f;
    float player_height = 2.0f;
    float max_single_jump_h = 3.55f;
    float max_double_jump_h = 6.75f;
    float max_dash_gap = 18.0f;
};

struct PlatformDef {
    std::vector<Vec2> curve; // Walkable top surface polyline (world coordinates)
    float thickness = 2.6f;  // Mid slab thickness
    float z_front = 4.6f;
    float z_back = -5.6f;
    bool one_way = false;
    bool has_arch_ribs = true;
    bool has_cutouts = false;
    bool has_drapery = true;
    bool has_flora = true;
    bool has_drip_pouch = false;
    float arch_drop = 0.0f;  // Downward sweeping spandrel curve height
    float uv_scale = 0.14f;
    float color_shift = 0.0f;
    bool is_hero = false;
};

struct WallDef {
    float x = 0.0f;
    float y0 = 0.0f;
    float y1 = 0.0f;
    float thickness = 2.4f;
    bool climbable = false;
    bool solid_left = true;  // Normal faces +X (left wall of room) or -X (right wall)
    float z_front = 5.2f;
    float z_back = -6.2f;
};

struct GateDef {
    uint32_t id = 0;
    uint32_t room_a = 0;
    uint32_t room_b = 0;
    GateKind kind = GateKind::Open;
    Vec2 pos;       // Center of physical gate barrier
    float width = 2.0f;
    float height = 10.0f;
    uint32_t req_mask = 0;
    bool vertical = true; // true = doorway barrier, false = horizontal seal floor
    std::string label;
};

struct PortalEdge {
    uint32_t id = 0;
    uint32_t from_room = 0;
    uint32_t to_room = 0;
    Vec2 anchor;          // Shared seam coordinate
    float opening_span = 11.0f;
    bool horizontal = true; // true = left/right wall opening, false = floor/ceiling opening
    GateKind gate = GateKind::Open;
    uint32_t req_mask = 0;
    bool bidirectional = true;
    bool is_shortcut = false;
    uint32_t gate_id = UINT32_MAX;
    std::string note;
};

struct ColliderSegment {
    uint32_t id = 0;
    uint32_t room_id = 0;
    ColliderKind kind = ColliderKind::SolidFloor;
    Vec2 a;
    Vec2 b;
    uint32_t gate_id = UINT32_MAX; // Active only while gate is locked
};

struct PoiDef {
    uint32_t id = 0;
    uint32_t room_id = 0;
    PoiKind kind = PoiKind::LoreMonolith;
    Vec2 pos;
    uint32_t grant_mask = 0;
    uint32_t req_mask = 0;
    std::string title_ja;
    std::string title_en;
};

struct LightShaftDef {
    uint32_t room_id = 0;
    Vec3 top_pos;
    Vec3 bottom_pos;
    float top_radius = 4.5f;
    float bottom_radius = 12.0f;
    Color3 color_top;
    Color3 color_bottom;
    float intensity = 1.0f;
};

struct DripPointDef {
    uint32_t room_id = 0;
    Vec3 origin;
    float fall_y = 0.0f;
    Color3 color;
    float rate = 1.2f;
    float scale = 1.0f;
};

struct RiverRibbonDef {
    uint32_t room_id = 0;
    std::vector<Vec3> centerline;
    float start_width = 7.0f;
    float end_width = 12.0f;
    Color3 color_a;
    Color3 color_b;
};

struct RoomDef {
    uint32_t id = 0;
    std::string code;     // e.g. "R00"
    std::string name_ja;
    std::string name_en;
    BiomeId biome = BiomeId::DawnTerrace;
    RoomKind kind = RoomKind::Normal;
    float x0 = 0.0f;
    float y0 = 0.0f;
    float x1 = 0.0f;
    float y1 = 0.0f;
    int depth_hint = 0;
    bool open_ceiling = false;
    bool has_hero_vista = false;
    bool discovered_default = false;
    float ceiling_height_extra = 0.0f;
    std::vector<PlatformDef> platforms;
    std::vector<WallDef> walls;
    std::vector<uint32_t> portals;
    std::vector<uint32_t> pois;
};

struct ValidationReport {
    bool passed = false;
    uint32_t reachable_rooms = 0;
    uint32_t total_rooms = 0;
    uint32_t reachable_pois = 0;
    uint32_t total_pois = 0;
    uint32_t reachable_gates = 0;
    uint32_t loop_count = 0;
    uint32_t shortcut_count = 0;
    uint32_t solver_iterations = 0;
    uint32_t bad_triangles = 0;
    uint32_t nan_vertices = 0;
    bool portal_seams_valid = true;
    bool boss_reachable = false;
    bool all_relics_reachable = false;
    bool all_keys_reachable = false;
    std::vector<std::string> progression_steps;
    std::vector<std::string> warnings;
    std::vector<std::string> errors;
};

// Packed vertex attributes aligned for direct Three.js BufferAttribute binding (or Wasm view)
struct MeshData {
    std::vector<float> positions; // 3 floats per vertex
    std::vector<float> normals;   // 3 floats per vertex
    std::vector<float> colors;    // 3 floats per vertex (base albedo / biome tint)
    std::vector<float> uvs;       // 2 floats per vertex
    std::vector<float> extras;    // 4 floats per vertex: [iridescence, emissive, topLight, rimAO]
    std::vector<uint32_t> indices;

    uint32_t vertex_count() const { return static_cast<uint32_t>(positions.size() / 3); }
    uint32_t triangle_count() const { return static_cast<uint32_t>(indices.size() / 3); }
};

struct WorldData {
    uint64_t seed = 20261229ULL;
    uint32_t version = 1;
    PhysicsConfig physics;
    std::array<BiomePalette, 7> biomes;
    std::vector<RoomDef> rooms;
    std::vector<PortalEdge> portals;
    std::vector<GateDef> gates;
    std::vector<ColliderSegment> colliders;
    std::vector<PoiDef> pois;
    std::vector<LightShaftDef> light_shafts;
    std::vector<DripPointDef> drip_points;
    std::vector<RiverRibbonDef> rivers;
    std::array<MeshData, 7> meshes; // Indexed by MeshLayer
    Vec2 spawn_pos{11.0f, 9.0f};
    ValidationReport validation;
};

const BiomePalette& default_biome_palette(BiomeId id);
std::array<BiomePalette, 7> make_all_biome_palettes();

} // namespace prism
