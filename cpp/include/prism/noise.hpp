#pragma once

#include <cmath>
#include <cstdint>

namespace prism {

// Deterministic SplitMix64 PRNG so native C++ and future Emscripten Wasm produce bit-identical worlds.
class Rng {
public:
    explicit Rng(uint64_t seed = 20261229ULL) : state_(seed) {}

    uint64_t next_u64() {
        uint64_t z = (state_ += 0x9E3779B97F4A7C15ULL);
        z = (z ^ (z >> 30)) * 0xBF58476D1CE4E5B9ULL;
        z = (z ^ (z >> 27)) * 0x94D049BB133111EBULL;
        return z ^ (z >> 31);
    }

    float next_f01() {
        return static_cast<float>((next_u64() >> 40) * (1.0 / 16777216.0));
    }

    float range(float lo, float hi) {
        return lo + (hi - lo) * next_f01();
    }

    int range_int(int lo, int hi) {
        if (hi <= lo) return lo;
        return lo + static_cast<int>(next_u64() % static_cast<uint64_t>(hi - lo + 1));
    }

    uint64_t state() const { return state_; }

private:
    uint64_t state_;
};

inline float hash2(int x, int y, uint32_t seed) {
    uint32_t h = static_cast<uint32_t>(x) * 374761393u +
                 static_cast<uint32_t>(y) * 668265263u +
                 seed * 1442695041u;
    h = (h ^ (h >> 13)) * 1274126177u;
    h = h ^ (h >> 16);
    return static_cast<float>(h & 0xFFFFFFu) / static_cast<float>(0x1000000u);
}

inline float hash3(int x, int y, int z, uint32_t seed) {
    uint32_t h = static_cast<uint32_t>(x) * 374761393u +
                 static_cast<uint32_t>(y) * 668265263u +
                 static_cast<uint32_t>(z) * 2147483647u +
                 seed * 1442695041u;
    h = (h ^ (h >> 13)) * 1274126177u;
    h = h ^ (h >> 16);
    return static_cast<float>(h & 0xFFFFFFu) / static_cast<float>(0x1000000u);
}

inline float smooth01(float t) {
    return t * t * (3.0f - 2.0f * t);
}

inline float lerp(float a, float b, float t) {
    return a + (b - a) * t;
}

inline float value_noise2(float x, float y, uint32_t seed = 17u) {
    int xi = static_cast<int>(std::floor(x));
    int yi = static_cast<int>(std::floor(y));
    float xf = smooth01(x - static_cast<float>(xi));
    float yf = smooth01(y - static_cast<float>(yi));

    float v00 = hash2(xi, yi, seed);
    float v10 = hash2(xi + 1, yi, seed);
    float v01 = hash2(xi, yi + 1, seed);
    float v11 = hash2(xi + 1, yi + 1, seed);

    return lerp(lerp(v00, v10, xf), lerp(v01, v11, xf), yf);
}

inline float fbm2(float x, float y, int octaves = 4, uint32_t seed = 17u) {
    float sum = 0.0f;
    float amp = 0.5f;
    float freq = 1.0f;
    float norm = 0.0f;
    for (int i = 0; i < octaves; ++i) {
        sum += value_noise2(x * freq, y * freq, seed + static_cast<uint32_t>(i * 97)) * amp;
        norm += amp;
        amp *= 0.5f;
        freq *= 2.03f;
    }
    return norm > 0.0f ? (sum / norm) : 0.0f;
}

inline float value_noise3(float x, float y, float z, uint32_t seed = 31u) {
    int xi = static_cast<int>(std::floor(x));
    int yi = static_cast<int>(std::floor(y));
    int zi = static_cast<int>(std::floor(z));
    float xf = smooth01(x - static_cast<float>(xi));
    float yf = smooth01(y - static_cast<float>(yi));
    float zf = smooth01(z - static_cast<float>(zi));

    float c000 = hash3(xi, yi, zi, seed);
    float c100 = hash3(xi + 1, yi, zi, seed);
    float c010 = hash3(xi, yi + 1, zi, seed);
    float c110 = hash3(xi + 1, yi + 1, zi, seed);
    float c001 = hash3(xi, yi, zi + 1, seed);
    float c101 = hash3(xi + 1, yi, zi + 1, seed);
    float c011 = hash3(xi, yi + 1, zi + 1, seed);
    float c111 = hash3(xi + 1, yi + 1, zi + 1, seed);

    float x00 = lerp(c000, c100, xf);
    float x10 = lerp(c010, c110, xf);
    float x01 = lerp(c001, c101, xf);
    float x11 = lerp(c011, c111, xf);

    return lerp(lerp(x00, x10, yf), lerp(x01, x11, yf), zf);
}

inline float fbm3(float x, float y, float z, int octaves = 3, uint32_t seed = 31u) {
    float sum = 0.0f;
    float amp = 0.5f;
    float freq = 1.0f;
    float norm = 0.0f;
    for (int i = 0; i < octaves; ++i) {
        sum += value_noise3(x * freq, y * freq, z * freq, seed + static_cast<uint32_t>(i * 131)) * amp;
        norm += amp;
        amp *= 0.5f;
        freq *= 2.02f;
    }
    return norm > 0.0f ? (sum / norm) : 0.0f;
}

} // namespace prism
