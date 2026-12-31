import { BIOMES, WORLD } from '../game/world.js';
import { completion } from '../game/game.js';
import { HUES } from './ray.js';
import { el, hms } from './screens.js';
import { esc } from './keys.js';

/** 題字・旅のしかた・結末 */
export const title = {
  title() {
    this.popAll();
    const save = this.app.store.load(),
      n = el(
        `<section class="screen title"><svg class="spectrum" aria-hidden="true"></svg><h1 aria-label="虹晶の迷宮">${[...'虹晶の迷宮'].map((c, i) => `<span class="${i === 1 ? 'core' : ''}" style="--i:${i}">${c}</span>`).join('')}</h1><nav class="lines" data-st>${
          save
            ? `<button data-do="go" data-first class="go"><b data-ray>つづきから</b><small>${esc(BIOMES[WORLD.rooms[save.spawn.room].biome].name)}　${hms(save.time)}　踏破 ${completion(save)}%</small></button>`
            : ''
        }<button data-do="new" ${save ? '' : 'data-first'}><b data-ray>${save ? '新しい旅' : '旅をはじめる'}</b></button><button data-do="set"><b data-ray>設定</b></button></nav><footer></footer></section>`,
      ),
      foot = n.querySelector('footer');
    this.push(n, {
      veil: 'none',
      act: (d) => {
        if (d === 'go') this.app.play(save);
        if (d === 'set') this.settings();
        if (d === 'new') this.newGame(save);
      },
      retext: () => {
        foot.innerHTML = this.input.device === 'touch' ? '音が出ます' : this.keys('{up}{down} 選ぶ　{ok} 決める');
      },
    });
    const draw = () => this.spectrum(n);
    requestAnimationFrame(draw);
    document.fonts?.ready.then(draw);
    const ro = new ResizeObserver(() => (n.isConnected ? draw() : ro.disconnect()));
    ro.observe(n);
  },
  /** 左から差した白い光が「晶」の字に入り、五色に分かれて迷宮へ抜ける */
  spectrum(n) {
    const S = n.querySelector('.spectrum'),
      o = n.getBoundingClientRect(),
      r = n.querySelector('.core').getBoundingClientRect(),
      W = o.width,
      H = o.height,
      cx = r.left - o.left + r.width / 2,
      cy = r.top - o.top + r.height * 0.52,
      u = r.width,
      L = W - cx + 40,
      tan = (d) => Math.tan((d * Math.PI) / 180),
      tall = H > W,
      a0 = tall ? -9 : -5.5,
      da = tall ? 6.4 : 3.7,
      sy = cy + (cx + 20) * tan(tall ? 9 : 5);
    if (!r.width) return;
    S.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const x0 = cx + u * 0.2,
      band = HUES.map((c, i) => {
        const y0 = cy + u * (0.05 + i * 0.035),
          y1 = cy + u * (0.05 + (i + 1) * 0.035),
          e0 = y0 + L * tan(a0 + da * i),
          e1 = y1 + L * tan(a0 + da * (i + 1) + 0.25);
        return `<path style="--i:${i}" d="M${x0} ${y0}L${W + 40} ${e0}V${e1}L${x0} ${y1}Z" fill="url(#sp${i})"/>`;
      }).join('');
    S.innerHTML = `<defs><linearGradient id="spw" x1="0" x2="1"><stop stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fffaf0" stop-opacity=".75"/><stop offset="1" stop-color="#fff"/></linearGradient>${HUES.map(
      (c, i) =>
        `<linearGradient id="sp${i}" gradientUnits="userSpaceOnUse" x1="${x0}" x2="${W + 40}" y1="0" y2="0"><stop stop-color="#fff" stop-opacity=".95"/><stop offset=".07" stop-color="${c}" stop-opacity=".85"/><stop offset=".55" stop-color="${c}" stop-opacity=".34"/><stop offset="1" stop-color="${c}" stop-opacity=".04"/></linearGradient>`,
    ).join(
      '',
    )}</defs><g class="in"><path d="M-20 ${sy - 1}L${cx - u * 0.12} ${cy - 1.2}V${cy + 2}L-20 ${sy + 1.4}Z" fill="url(#spw)"/></g><g class="fan">${band}</g>`;
  },
  newGame(save) {
    const n = el(
      `<section class="screen"><div class="sheet"><h2>旅のしかた</h2><div class="picks" data-st><button data-do="n" data-first><b data-ray>標準</b><small>手応えのある旅。敵の構えをよく見て。</small></button><button data-do="e"><b data-ray>やさしい</b><small>体力が 2 多く、敵の動きと刃が少しゆるやか。</small></button></div><p class="quiet">難しさは、旅の途中でも設定から変えられます。</p><div class="lines"><button data-do="x">もどる</button></div></div></section>`,
    );
    this.push(n, {
      back: () => this.pop(),
      act: (d) => {
        if (d === 'x') return this.pop();
        const go = () => this.app.play(null, d === 'e');
        if (!save) return go();
        this.ask(
          {
            title: 'いまの記録を消しますか',
            text: `${BIOMES[WORLD.rooms[save.spawn.room].biome].name}、${hms(save.time)}の旅。\n新しい旅を始めると、この記録には戻れません。`,
            yes: '消して始める',
            no: '記録を残す',
          },
          go,
        );
      },
    });
  },
  /** 描き方が途中で替わった */
  plain() {
    if (this.app.state === 'play') this.toast('かんたんな描き方に替えました');
  },

  ending(g) {
    this.app.ending(g);
  },
  credits(g, onDone) {
    const s = g.save,
      n = el(
        `<section class="screen credits"><div class="sheet"><h2>色は、迷宮に還った。</h2><dl data-st><dt>旅の時</dt><dd>${hms(s.time)}</dd><dt>踏破</dt><dd>${g.completion()}%</dd><dt>倒れた数</dt><dd>${s.deaths}</dd><dt>砕いた影</dt><dd>${s.kills || 0}</dd></dl><p>${g.completion() >= 100 ? 'すべての灯が、あなたを覚えている。' : 'まだ誰も見ていない部屋が、どこかに残っている。'}</p><div class="lines"><button data-do="x" data-first>題字へ</button></div></div></section>`,
      );
    this.push(n, { hold: 900, veil: 'dim', act: onDone });
  },
};
