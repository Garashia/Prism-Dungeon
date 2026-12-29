#pragma once

#include "prism/types.hpp"

namespace prism {

// Builds the 40-room, 7-biome Metroidvania layout, portals, gates, POIs,
// playable curve platforms, collision segments, light shafts, rivers, and drip points.
void build_world_layout(WorldData& world);

} // namespace prism
