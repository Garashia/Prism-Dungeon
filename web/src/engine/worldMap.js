const BIOME_MAP_COLORS = [
  '#f4b589', // Dawn Terrace
  '#ef6e8a', // Coral Atrium
  '#4cd8e2', // Azure Grotto
  '#d8d8fb', // Opal Spire
  '#b272ec', // Amethyst Halls
  '#7e4b96', // Obsidian Roots
  '#ffe58f', // Crown Sanctum
];

const GATE_COLORS = {
  1: '#ff9472', // DashBarrier
  2: '#57ece4', // HighLedge
  3: '#6cf0b4', // WallShaft
  4: '#eb7ab5', // PrismSeal
  5: '#f7d89c', // TriKeyGate
  6: '#b0c4de', // OneWayDrop
  7: '#9fd8ff', // ShortcutLatch
};

export class PrismWorldMap {
  constructor(meta, miniCanvas, atlasCanvas, onTeleportRoom) {
    this.meta = meta;
    this.miniCanvas = miniCanvas;
    this.atlasCanvas = atlasCanvas;
    this.onTeleportRoom = onTeleportRoom;

    this.discovered = new Set();
    for (const r of meta.rooms) {
      if (r.discovered) this.discovered.add(r.id);
    }
    this.revealAll = false;

    // Compute world bounding box once
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const r of meta.rooms) {
      minX = Math.min(minX, r.x0);
      maxX = Math.max(maxX, r.x1);
      minY = Math.min(minY, r.y0);
      maxY = Math.max(maxY, r.y1);
    }
    this.bounds = { minX, maxX, minY, maxY, w: maxX - minX, h: maxY - minY };

    this.atlasHitRects = [];
    this.atlasCanvas.addEventListener('click', (e) => this.handleAtlasClick(e));
  }

  markDiscovered(roomId) {
    this.discovered.add(roomId);
  }

  revealEverything() {
    this.revealAll = true;
    for (const r of this.meta.rooms) this.discovered.add(r.id);
  }

  discoveredCount() {
    return this.discovered.size;
  }

  handleAtlasClick(e) {
    const rect = this.atlasCanvas.getBoundingClientRect();
    const sx = (e.clientX - rect.left) * (this.atlasCanvas.width / rect.width);
    const sy = (e.clientY - rect.top) * (this.atlasCanvas.height / rect.height);
    for (const h of this.atlasHitRects) {
      if (sx >= h.x && sx <= h.x + h.w && sy >= h.y && sy <= h.y + h.h) {
        this.onTeleportRoom?.(h.room);
        break;
      }
    }
  }

  drawMinimap(player) {
    const ctx = this.miniCanvas.getContext('2d');
    const W = this.miniCanvas.width;
    const H = this.miniCanvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(14, 7, 26, 0.9)';
    ctx.fillRect(0, 0, W, H);

    // Center minimap around player (showing a generous neighborhood of the giant map)
    const spanX = 340;
    const spanY = 185;
    const cx = player.x;
    const cy = player.y;
    const toX = (wx) => ((wx - (cx - spanX * 0.5)) / spanX) * W;
    const toY = (wy) => H - ((wy - (cy - spanY * 0.5)) / spanY) * H;

    // Rooms
    for (const r of this.meta.rooms) {
      const seen = this.revealAll || this.discovered.has(r.id);
      const x = toX(r.x0);
      const y = toY(r.y1);
      const w = Math.max(2, toX(r.x1) - x);
      const h = Math.max(2, toY(r.y0) - y);
      if (x + w < 0 || x > W || y + h < 0 || y > H) continue;

      const baseCol = BIOME_MAP_COLORS[r.biome] || '#aaa';
      ctx.fillStyle = seen ? `${baseCol}55` : 'rgba(255,255,255,0.06)';
      ctx.strokeStyle =
        r.id === player.currentRoomId ? '#ffffff' : seen ? `${baseCol}cc` : 'rgba(255,255,255,0.16)';
      ctx.lineWidth = r.id === player.currentRoomId ? 1.5 : 0.8;
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);
    }

    // Portals
    ctx.lineWidth = 1.6;
    for (const p of this.meta.portals) {
      const px = toX(p.x);
      const py = toY(p.y);
      if (px < -10 || px > W + 10 || py < -10 || py > H + 10) continue;
      ctx.fillStyle = p.gate === 0 ? 'rgba(255,244,225,0.55)' : GATE_COLORS[p.gate] || '#57ece4';
      ctx.beginPath();
      ctx.arc(px, py, p.gate === 0 ? 1.4 : 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player dot
    const ppx = toX(player.x);
    const ppy = toY(player.y);
    ctx.fillStyle = '#ff6b6b';
    ctx.shadowColor = '#ff6b6b';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(ppx, ppy, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  drawAtlas(player) {
    const ctx = this.atlasCanvas.getContext('2d');
    const W = this.atlasCanvas.width;
    const H = this.atlasCanvas.height;
    ctx.clearRect(0, 0, W, H);

    const grad = ctx.createRadialGradient(W * 0.5, H * 0.45, 40, W * 0.5, H * 0.5, W * 0.65);
    grad.addColorStop(0, '#22133a');
    grad.addColorStop(1, '#0d0618');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    const pad = 42;
    const scale = Math.min((W - pad * 2) / this.bounds.w, (H - pad * 2) / this.bounds.h);
    const ox = (W - this.bounds.w * scale) * 0.5 - this.bounds.minX * scale;
    const oy = (H - this.bounds.h * scale) * 0.5 + this.bounds.maxY * scale;

    const toX = (wx) => wx * scale + ox;
    const toY = (wy) => oy - wy * scale;

    this.atlasHitRects = [];

    // Rooms
    for (const r of this.meta.rooms) {
      const seen = this.revealAll || this.discovered.has(r.id);
      const x = toX(r.x0);
      const y = toY(r.y1);
      const w = (r.x1 - r.x0) * scale;
      const h = (r.y1 - r.y0) * scale;
      const col = BIOME_MAP_COLORS[r.biome] || '#ccc';

      ctx.fillStyle = seen ? `${col}3b` : `${col}1d`;
      ctx.strokeStyle = r.id === player.currentRoomId ? '#ffffff' : seen ? `${col}dd` : `${col}66`;
      ctx.lineWidth = r.id === player.currentRoomId ? 2.4 : 1.1;
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);

      ctx.fillStyle = r.id === player.currentRoomId ? '#fff8e8' : 'rgba(255,246,232,0.82)';
      ctx.font = '600 10px "Cinzel", sans-serif';
      ctx.fillText(r.code, x + 5, y + 13);

      if (w >= 72 && h >= 36) {
        ctx.fillStyle = 'rgba(255,246,232,0.68)';
        ctx.font = '400 10px "Noto Sans JP", sans-serif';
        ctx.fillText(r.nameJa, x + 5, y + 26);
      }

      this.atlasHitRects.push({ room: r, x, y, w, h });
    }

    // Portals / Gate Nodes
    for (const p of this.meta.portals) {
      const px = toX(p.x);
      const py = toY(p.y);
      ctx.fillStyle = p.gate === 0 ? '#fff2d6' : GATE_COLORS[p.gate] || '#57ece4';
      ctx.beginPath();
      ctx.arc(px, py, p.gate === 0 ? 2.6 : 4.2, 0, Math.PI * 2);
      ctx.fill();
      if (p.gate !== 0) {
        ctx.strokeStyle = '#120820';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    // POIs (Relics, Keys, Shrines, Bosses)
    for (const poi of this.meta.pois) {
      if (poi.kind === 0 || poi.kind === 11) continue;
      const px = toX(poi.x);
      const py = toY(poi.y);
      const isKey = poi.kind === 7 || poi.kind === 8 || poi.kind === 9;
      const isRelic = poi.kind >= 3 && poi.kind <= 6;
      const isBoss = poi.kind >= 12;

      ctx.save();
      ctx.translate(px, py);
      if (isBoss) {
        ctx.fillStyle = '#ff6b81';
        ctx.strokeStyle = '#fff5dc';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (isRelic || isKey) {
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = isKey ? '#ffe47a' : '#57ece4';
        ctx.fillRect(-3.8, -3.8, 7.6, 7.6);
      } else if (poi.kind === 1) {
        ctx.fillStyle = '#ffe8b8';
        ctx.fillRect(-2.5, -2.5, 5, 5);
      }
      ctx.restore();
    }

    // Player marker
    const ppx = toX(player.x);
    const ppy = toY(player.y);
    ctx.strokeStyle = '#ff6470';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ppx, ppy, 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(ppx, ppy, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
}
