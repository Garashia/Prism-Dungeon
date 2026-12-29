#pragma once

#include "prism/types.hpp"

namespace prism {

// Validates room overlaps, portal seam alignment, progression reachability (fixed-point BFS),
// softlock absence, shortcut/loop counts, and generated mesh sanity (no NaN / degenerate tris).
ValidationReport validate_world(const WorldData& world, bool check_meshes);

} // namespace prism
