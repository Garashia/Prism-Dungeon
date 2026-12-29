import { loadPrismWorld } from './engine/pdmbLoader.js';
import { PrismWorldMap } from './engine/worldMap.js';
import { PrismGame } from './engine/game.js';
import { ABILITY } from './engine/player.js';
import { bindTouchControls } from './engine/input.js';

const $ = (id) => document.getElementById(id);

let roomToastTimer = 0;
let itemToastTimer = 0;

function showRoomToast(biomeJa, roomName) {
  $('room-toast-biome').textContent = biomeJa;
  $('room-toast-name').textContent = roomName;
  const el = $('room-toast');
  el.classList.add('is-visible');
  clearTimeout(roomToastTimer);
  roomToastTimer = setTimeout(() => el.classList.remove('is-visible'), 2900);
}

function showItemToast(kicker, title, desc) {
  $('item-toast-kicker').textContent = kicker;
  $('item-toast-title').textContent = title;
  $('item-toast-desc').textContent = desc;
  const el = $('item-toast');
  el.classList.add('is-visible');
  clearTimeout(itemToastTimer);
  itemToastTimer = setTimeout(() => el.classList.remove('is-visible'), 3600);
}

function updateInventoryHud(inv, totalCollected) {
  $('chip-dash').classList.toggle('is-owned', (inv & ABILITY.DASH) !== 0);
  $('chip-wing').classList.toggle('is-owned', (inv & ABILITY.WING) !== 0);
  $('chip-claw').classList.toggle('is-owned', (inv & ABILITY.CLAW) !== 0);
  $('chip-phase').classList.toggle('is-owned', (inv & ABILITY.PHASE) !== 0);
  $('key-coral').classList.toggle('is-owned', (inv & ABILITY.KEY_CORAL) !== 0);
  $('key-astral').classList.toggle('is-owned', (inv & ABILITY.KEY_ASTRAL) !== 0);
  $('key-abyss').classList.toggle('is-owned', (inv & ABILITY.KEY_ABYSS) !== 0);
  const shardEst = Math.min(6, Math.max(0, totalCollected));
  $('shard-count').textContent = `収集 ${shardEst}/13`;
}

function populateCppInspector(meta) {
  const s = meta.stats;
  const v = meta.validation;
  const rows = [
    ['Seed', meta.seed],
    ['部屋数 / ポータル', `${s.rooms} 室 / ${s.portals} 連結`],
    ['ループ数 / 近道', `${s.loops} loops / ${s.shortcuts} shortcuts`],
    ['当たり判定線分', `${s.colliders.toLocaleString()} seg`],
    ['頂点数 / 三角形', `${s.vertices.toLocaleString()} / ${s.triangles.toLocaleString()}`],
    ['PDMB バイナリ', `${Math.round(s.meshBytes / 1024).toLocaleString()} KB`],
    ['到達可能性ソルバー', v.passed ? `PASS (${v.reachableRooms}/${v.totalRooms})` : 'FAIL'],
    ['ボス到達 / 全レリック', `${v.bossReachable ? 'OK' : 'NG'} / ${v.allRelicsReachable ? 'OK' : 'NG'}`],
  ];
  const dl = $('cpp-stats');
  dl.innerHTML = rows.map(([k, val]) => `<dt>${k}</dt><dd>${val}</dd>`).join('');

  const ol = $('solver-log');
  ol.innerHTML = (v.progressionSteps || []).map((step) => `<li>${step}</li>`).join('');
}

async function boot() {
  const statusEl = $('loading-status');
  const overlay = $('loading-overlay');

  try {
    const world = await loadPrismWorld('./data', (msg) => {
      statusEl.textContent = msg;
    });

    populateCppInspector(world.meta);

    let game = null;
    let releaseTouch = () => {};
    const touchControls = $('touch-controls');
    const syncTouch = () => {
      const available = game?.mode === 'play' && !game.atlasOpen && !game.drawerOpen;
      touchControls.hidden = !available;
      document.body.classList.toggle('play-controls-ready', Boolean(available));
    };
    const atlasOverlay = $('atlas-overlay');
    const toggleAtlas = (open) => {
      const next = typeof open === 'boolean' ? open : !atlasOverlay.classList.contains('is-open');
      atlasOverlay.classList.toggle('is-open', next);
      atlasOverlay.setAttribute('aria-hidden', String(!next));
      if (game) {
        game.clearInput();
        game.atlasOpen = next;
        syncTouch();
      }
    };

    const worldMap = new PrismWorldMap(
      world.meta,
      $('minimap-canvas'),
      $('atlas-canvas'),
      (room) => {
        toggleAtlas(false);
        game?.teleportToRoom(room);
      }
    );

    game = new PrismGame($('prism-canvas'), world, worldMap, {
      onRoomChange: (room, biome, discCount, toast) => {
        $('biome-label').textContent = `${biome.nameJa} · ${biome.nameEn}`;
        $('room-code').textContent = room.code;
        $('room-name').textContent = room.nameJa;
        $('map-progress').textContent = `${discCount} / ${world.meta.stats.rooms}`;
        if (toast) showRoomToast(biome.nameJa, room.nameJa);
      },
      onModeChange: (mode) => {
        const btn = $('btn-mode-toggle');
        btn.classList.toggle('is-active', mode === 'orbit');
        btn.textContent = mode === 'orbit' ? '2D操作へ [V]' : '3D俯瞰 [V]';
        $('controls-hint').style.opacity = mode === 'orbit' ? '0.45' : '1';
        syncTouch();
      },
      onInventoryChange: (inv, count) => updateInventoryHud(inv, count),
      onItemToast: (kicker, title, desc) => showItemToast(kicker, title, desc),
      onInputReset: () => releaseTouch(),
      onToggleAtlas: () => toggleAtlas(),
      onCloseAtlas: () => toggleAtlas(false),
    });

    releaseTouch = bindTouchControls(touchControls, game.input);
    syncTouch();

    // Expose debug handle for automated verification & future Wasm integration testing
    window.__PRISM__ = { game, world, worldMap };

    // Wire UI controls
    $('btn-mode-toggle').addEventListener('click', () => game.toggleCameraMode());
    $('btn-overview').addEventListener('click', () => game.viewEntireWorld3D());
    $('minimap-shell').addEventListener('click', () => toggleAtlas(true));
    $('btn-atlas-close').addEventListener('click', () => toggleAtlas(false));

    const drawer = $('inspector-drawer');
    const toggleDrawer = (open) => {
      const next = typeof open === 'boolean' ? open : !drawer.classList.contains('is-open');
      drawer.classList.toggle('is-open', next);
      drawer.setAttribute('aria-hidden', String(!next));
      $('btn-drawer-toggle').setAttribute('aria-expanded', String(next));
      game.clearInput();
      game.drawerOpen = next;
      syncTouch();
    };
    $('btn-drawer-toggle').addEventListener('click', () => toggleDrawer());
    $('btn-drawer-close').addEventListener('click', () => toggleDrawer(false));

    $('btn-preset-hero').addEventListener('click', () => {
      game.teleportToRoom(world.meta.rooms[0]);
      toggleDrawer(false);
    });
    $('btn-preset-boss').addEventListener('click', () => {
      game.teleportToRoom(world.meta.rooms[39]);
      toggleDrawer(false);
    });
    $('btn-unlock-all').addEventListener('click', () => game.unlockAllAbilities());
    $('btn-reveal-map').addEventListener('click', () => {
      worldMap.revealEverything();
      $('map-progress').textContent = `${world.meta.stats.rooms} / ${world.meta.stats.rooms}`;
    });

    $('chk-foreground').addEventListener('change', (e) => game.setLayerVisible(3, e.target.checked));
    $('chk-background').addEventListener('change', (e) => game.setLayerVisible(4, e.target.checked));
    $('chk-fx').addEventListener('change', (e) => game.setFxVisible(e.target.checked));
    $('chk-colliders').addEventListener('change', (e) => game.setCollidersVisible(e.target.checked));

    // Dismiss loading veil gracefully
    setTimeout(() => {
      overlay.classList.add('is-hidden');
      showRoomToast('暁の段丘 · DAWN TERRACE', '黎明の回廊');
    }, 350);
  } catch (err) {
    console.error('[PrismDungeon] Boot error:', err);
    statusEl.textContent = `読込エラー: ${err.message}`;
  }
}

boot();
