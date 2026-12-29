#pragma once

#include "prism/types.hpp"

namespace prism {

// Generates all 7 layered 3D mesh buffers from WorldData for direct Three.js rendering.
void build_world_meshes(WorldData& world);

} // namespace prism
