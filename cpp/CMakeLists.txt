cmake_minimum_required(VERSION 3.16)
project(prism_dungeon_gen LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

option(PRISM_BUILD_WASM "Build WebAssembly module via Emscripten" OFF)

add_library(prism_core STATIC
    src/world_gen.cpp
    src/world_validator.cpp
    src/mesh_builder.cpp
    src/exporter.cpp
    src/prism_c_api.cpp
)

target_include_directories(prism_core PUBLIC
    ${CMAKE_CURRENT_SOURCE_DIR}/include
)

if (MSVC)
    target_compile_options(prism_core PRIVATE /W4 /O2)
else()
    target_compile_options(prism_core PRIVATE -Wall -Wextra -Wpedantic -O3)
endif()

if (PRISM_BUILD_WASM OR EMSCRIPTEN)
    add_executable(prism_wasm src/prism_c_api.cpp)
    target_link_libraries(prism_wasm PRIVATE prism_core)
    target_link_options(prism_wasm PRIVATE
        "SHELL:-s WASM=1"
        "SHELL:-s MODULARIZE=1"
        "SHELL:-s EXPORT_ES6=1"
        "SHELL:-s ALLOW_MEMORY_GROWTH=1"
        "SHELL:-s EXPORTED_FUNCTIONS=['_prism_create','_prism_destroy','_prism_generate','_prism_get_meta_ptr','_prism_get_meta_size','_prism_get_mesh_bin_ptr','_prism_get_mesh_bin_size','_prism_get_graph_ptr','_prism_get_graph_size','_malloc','_free']"
        "SHELL:-s EXPORTED_RUNTIME_METHODS=['HEAPU8','HEAPF32','HEAPU32','UTF8ToString']"
    )
else()
    add_executable(prism_gen src/main.cpp)
    target_link_libraries(prism_gen PRIVATE prism_core)
endif()
