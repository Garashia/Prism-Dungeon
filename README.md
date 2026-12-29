# 虹晶の迷宮 — Prism Dungeon

C++20 で **40部屋・7バイオームの巨大な 3D メトロイドヴァニア迷宮** を生成・到達可能性検証し、ゼロパースのバイナリ形式（`PDMB` v1）経由で **Three.js（カスタム GLSL 虹色オパールシェーダー）** に描画する 2.5D マッププロジェクトです。操作は `Z = 0` 平面に固定された 2D アクション、世界は奥行き（`Z = -125..+20`）を持つ立体構造になっています。

## 構成

```
Prism-Dungeon/
├── cpp/                         # C++20 マップ・3Dメッシュ生成エンジン（Wasm対応）
│   ├── CMakeLists.txt           # ネイティブ CLI / Emscripten Wasm 両対応
│   ├── include/prism/
│   │   ├── types.hpp            # 共通データ型（部屋・ポータル・ゲート・判定・メッシュ）
│   │   ├── noise.hpp            # 決定論的 SplitMix64 + fBM ノイズ
│   │   ├── world_gen.hpp        # 40部屋・7バイオーム構成生成器
│   │   ├── world_validator.hpp  # BFS到達可能性ソルバー & 重複/継ぎ目/メッシュ検証
│   │   ├── mesh_builder.hpp     # 曲線橋梁・スパンドレル・垂幕・珊瑚・大聖堂背景生成
│   │   ├── exporter.hpp         # PDMB バイナリ + JSON エクスポーター
│   │   └── prism_c_api.h        # 将来の Emscripten Wasm 直結用 C ABI
│   └── src/
└── web/                         # Three.js レンダラー & 2D 操作ビューア
    ├── public/data/             # C++ が出力した world_meshes.bin / world_meta.json
    └── src/
        ├── shaders/prismShaders.js  # 薄干渉オパール・垂幕・川・前景黒岩・光芒 GLSL
        └── engine/
            ├── pdmbLoader.js    # Float32/Uint32 ゼロパース読込（Wasm メモリフック付）
            ├── player.js        # 2D 移動・跳躍・二段跳び・壁蹴り・ダッシュ + Verlet マフラー
            ├── effects.js       # 光芒・滴下水滴・浮遊光粒・POI・封門バリア
            ├── worldMap.js      # リアルタイムミニマップ + クリック転移対応アトラス図
            └── game.js          # Three.js シーン / Bloom / 2D↔3D自由視点切替
```

## ワールド統計（Seed `20261229`）

- **40 部屋 / 7 バイオーム**（暁の段丘・珊瑚の吹抜・蒼雫の鍾乳洞・オパールの天塔・紫鏡の螺旋廊・黒曜の根底・虹冠の聖域）
- **スケール**: 約 `616 × 286`（2D 探索面）+ 奥行き約 `145`（3D 空間）
- **連結構造**: `61` ポータル / `21` ループ / `16` ショートカット / `4` 能力レリック / `3` 鍵晶 / `6` 雫片 / `3` ボス間 / `5` 保存祠
- **ソルバー検証**: `PASS (40/40 rooms, 27/27 POIs)`（ソフトロック無し・全レリック/鍵晶/ボス到達保証）
- **生成メッシュ**: 約 `91,600` 頂点 / `140,800` 三角形（`world_meshes.bin` 約 `7.0 MB`）

## ビルドと実行

### 1. C++20 マップ生成器（ネイティブ）

```bash
cmake -S cpp -B cpp/build -G Ninja
cmake --build cpp/build
./cpp/build/prism_gen --seed 20261229 --out web/public/data
```

### 2. Emscripten WebAssembly（将来の Three.js 直結用）

```bash
emcmake cmake -S cpp -B cpp/build-wasm -DPRISM_BUILD_WASM=ON
cmake --build cpp/build-wasm
```

`web/src/engine/pdmbLoader.js` の `loadFromWasmModule(Module, seed)` を使うと、同じ `PDMB` バイナリ構造のまま Wasm ヒープから直接 `THREE.BufferGeometry` へ渡せます。

### 3. Three.js ビューア

```bash
cd web
npm install
npm run dev
```

## 操作方法

| キー / UI | 動作 |
| :--- | :--- |
| `A` / `D` / `←` / `→` | 2D 左右移動 |
| `Space` / `W` / `↑` | ジャンプ（能力解放後：二段跳び・壁蹴り） |
| `Shift` / `K` / `X` | プリズムダッシュ（能力解放後） |
| `S` / `↓` | 一方通行の橋を降りる |
| `V` / `3D俯瞰` | 2D プレイ視点 ↔ 3D 自由オービット視点の切替 |
| `全体3D` | 全40部屋の 3D 鳥瞰ビュー |
| `M` / `Tab` / ミニマップ | 全体アトラス表示（部屋クリックで即時転移） |
| `設定・情報` | インスペクタ（全能力解放・全マップ開示・判定線表示・C++検証ログ） |

## スマートフォン・タブレット

画面下の ◀ / ▶ で移動、▼ で橋を降り、跳躍・疾光ボタンでジャンプ・ダッシュできます。移動とジャンプなどの同時押しにも対応しています。ダッシュ等の解放条件はPC版と同じです。3D俯瞰はドラッグ・ピンチで操作できます。

## GitHub Pages

GitHub Pages の Source を **GitHub Actions** に設定すると、main ブランチの更新時に `web/dist` が自動デプロイされます。公開先: https://garashia.github.io/Prism-Dungeon/
