import { BIOMES, WORLD } from '../game/world.js';
import { CHARMS } from '../game/tuning.js';
import { icon } from './icons.js';
import { MapView } from './map.js';
import { el, rgb } from './screens.js';
import { esc } from './keys.js';

const goods = (k) =>
  k.startsWith('charm:')
    ? [CHARMS[k.slice(6)].name, CHARMS[k.slice(6)].text, k.slice(6)]
    : k === 'heart'
      ? ['命晶', '体力の上限が 1 増える。', 'heart']
      : ['光の器', '溜めておける光が増える。', 'vessel'];

/** 店・祠・灯渡り */
export const places = {
  shop(g, list) {
    const n = el(
        `<section class="screen shop"><div class="sheet wide"><h2>オパの店</h2><div class="split"><div class="lines wares"></div><div class="detail"><div class="fig"></div><h3></h3><p class="text"></p><p class="sum"></p><button class="buy" data-do="buy" tabindex="-1"></button></div></div><div class="lines"><button data-do="x">立ち去る</button></div></div></section>`,
      ),
      L = n.querySelector('.wares'),
      D = n.querySelector('.detail');
    let cur = 0;
    const own = () => g.save.shards,
      draw = () => {
        L.innerHTML = list
          .map((i, k) => {
            const sold = g.save.got[i.id];
            return `<button data-do="${k}" class="${sold ? 'sold' : own() < i.price ? 'poor' : ''}">${icon(goods(i.kind)[2])}<b data-ray>${goods(i.kind)[0]}</b><small>${sold ? '売切' : i.price}</small></button>`;
          })
          .join('');
        detail(cur);
      },
      detail = (k) => {
        const i = list[k],
          [name, text, ic] = goods(i.kind),
          sold = g.save.got[i.id],
          left = own() - i.price;
        cur = k;
        D.classList.toggle('poor', !sold && left < 0);
        D.querySelector('.fig').innerHTML = icon(ic);
        D.querySelector('h3').textContent = name;
        D.querySelector('.text').textContent = text;
        D.querySelector('.sum').innerHTML = sold
          ? `<span>晶屑</span><b>${own()}</b>`
          : left < 0
            ? `<span>晶屑</span><b>${own()}</b><em>あと ${-left} 足りない</em>`
            : `<span>晶屑</span><b>${own()}</b><i>→</i><b class="after">${left}</b>`;
        const B = D.querySelector('.buy');
        B.hidden = !!sold;
        B.disabled = left < 0;
        B.textContent = `${i.price} で買う`;
      };
    // 会話を閉じると寄りが解けるので、もう一度オパを映す
    g.focus = g.ents.find((e) => e.kind === 'opa') || g.p;
    g.aside = true;
    const s = this.push(n, {
      veil: 'side',
      back: () => this.pop(),
      quiet: true,
      sel: (d) => list[d] && detail(+d),
      act: (d) => {
        if (d === 'x') {
          this.sfx('back');
          return this.pop();
        }
        // 指では、まず選んで中身を見せる。もう一度触れるか「買う」で決まる
        if (d !== 'buy' && s.fresh && this.input.device === 'touch') return this.sfx('ui');
        const i = list[d === 'buy' ? cur : d];
        if (g.save.got[i.id] || own() < i.price) {
          this.sfx('deny');
          D.classList.remove('no');
          void D.offsetWidth;
          D.classList.add('no');
          return;
        }
        this.sfx('buy');
        g.save.shards -= i.price;
        this.shards();
        g.collect({ id: i.id, kind: i.kind, x: g.p.x, y: g.p.y, color: [1, 0.86, 0.5] });
        this.top().closed = () => {
          draw();
          L.children[cur].focus({ preventScroll: true });
        };
      },
    });
    draw();
    L.children[0].focus({ preventScroll: true });
  },

  // ---- 祠: 印を座にはめる ----
  shrineMenu(g) {
    const v = g.save,
      ids = Object.keys(v.shrines),
      warp = v.abil.refract && ids.length > 1,
      n = el(
        `<section class="screen shrine"><div class="sheet wide"><h2>灯火の祠<small>${esc(g.room.name)}</small></h2><div class="seats" aria-label="印の座"></div><div class="cells own"></div><p class="desc" aria-live="polite"></p><div class="lines row">${warp ? '<button data-do="warp"><b data-ray>灯渡り</b></button>' : ''}<button data-do="x"><b data-ray>立ち上がる</b></button></div></div></section>`,
      ),
      S = n.querySelector('.seats'),
      O = n.querySelector('.own'),
      D = n.querySelector('.desc'),
      seats = () => {
        S.innerHTML = Array.from({ length: v.slots }, (_, i) => {
          const k = v.equipped[i];
          return `<span class="seat ${k ? 'on' : ''}" data-s="${k || ''}">${k ? icon(k) : ''}</span>`;
        }).join('');
      },
      say = (k) =>
        (D.innerHTML = CHARMS[k]
          ? `<b>${CHARMS[k].name}</b>${CHARMS[k].text}`
          : v.charms.length
            ? `座は ${v.slots} つ。印を選んではめる。`
            : 'まだ印を持っていない。迷宮のどこかに眠っている。');
    O.innerHTML = Object.keys(CHARMS)
      .map((k, i) =>
        v.charms.includes(k)
          ? `<button data-do="c:${k}" class="cell ${v.equipped.includes(k) ? 'eq' : ''}" aria-pressed="${v.equipped.includes(k)}" aria-label="${CHARMS[k].name}">${icon(k)}</button>`
          : `<span class="cell none" style="--i:${i}"></span>`,
      )
      .join('');
    seats();
    /** 印が座へ飛ぶ (外すときは戻る) */
    const fly = (from, to, k) => {
      if (this.calm || !from || !to) return;
      const a = from.getBoundingClientRect(),
        b = to.getBoundingClientRect(),
        f = el(`<span class="fly">${icon(k)}</span>`);
      f.style.cssText = `left:${a.left}px;top:${a.top}px;width:${a.width}px;height:${a.height}px`;
      this.screens.append(f);
      to.classList.add('wait');
      const go = f.animate(
        [
          { transform: 'none' },
          {
            transform: `translate(${(b.left + b.width / 2 - a.left - a.width / 2) * 0.5}px,${(b.top + b.height / 2 - a.top - a.height / 2) * 0.5 - 26}px) scale(1.2)`,
          },
          {
            transform: `translate(${b.left + b.width / 2 - a.left - a.width / 2}px,${b.top + b.height / 2 - a.top - a.height / 2}px) scale(${b.width / a.width})`,
          },
        ],
        { duration: 300, easing: 'cubic-bezier(.4,0,.2,1)' },
      );
      go.onfinish = go.oncancel = () => {
        f.remove();
        to.classList.remove('wait');
        to.classList.add('set');
      };
    };
    g.focus = g.p;
    g.aside = true;
    this.push(n, {
      veil: 'side',
      back: () => this.pop(),
      quiet: true,
      sel: (d) => say(d?.startsWith?.('c:') ? d.slice(2) : null),
      act: (d) => {
        if (d === 'x') {
          this.sfx('back');
          return this.pop();
        }
        if (d === 'warp') {
          this.sfx('ok');
          return this.warp(g);
        }
        const k = d.slice(2),
          i = v.equipped.indexOf(k),
          b = O.querySelector(`[data-do="c:${k}"]`);
        if (i >= 0) {
          fly(S.children[i], b, k);
          v.equipped.splice(i, 1);
          this.sfx('unequip');
        } else if (v.equipped.length < v.slots) {
          v.equipped.push(k);
          this.sfx('equip');
        } else {
          this.sfx('deny');
          S.classList.remove('full');
          void S.offsetWidth;
          S.classList.add('full');
          D.innerHTML = '<b>座が空いていない</b>ほかの印を外してから、はめ直そう。';
          return;
        }
        seats();
        if (i < 0) fly(b, S.children[v.equipped.length - 1], k);
        b.classList.toggle('eq', i < 0);
        b.setAttribute('aria-pressed', i < 0);
        g.persist();
      },
    });
  },

  // ---- 灯渡り: 選んだ祠へ、地図が寄っていく ----
  warp(g) {
    const ids = Object.keys(g.save.shrines),
      n = el(
        `<section class="screen warp"><div class="page map"><canvas aria-hidden="true"></canvas></div><div class="sheet"><h2>灯渡り</h2><p class="quiet">火を灯した祠へ、光の道で渡る。</p><div class="lines">${ids
          .map((id) => {
            const r = WORLD.rooms[id],
              here = id === g.room.id;
            return `<button data-do="${id}" ${here ? 'aria-disabled="true"' : ''} style="--c:${rgb(BIOMES[r.biome].mid)}"><i></i><b data-ray>${esc(r.name)}</b><small>${here ? '現在地' : esc(BIOMES[r.biome].name)}</small></button>`;
          })
          .join('')}</div><div class="lines"><button data-do="x">もどる</button></div></div></section>`,
      ),
      map = new MapView(n.querySelector('canvas'), { still: true });
    const s = this.push(n, {
      back: () => this.pop(),
      sel: (d) => g.save.shrines[d] && map.fly(WORLD.rooms[d], g.save.shrines[d]),
      act: (d) => {
        if (d === 'x') return this.pop();
        if (s.fresh && this.input.device === 'touch') return;
        this.popAll();
        g.warp(d);
      },
    });
    s.frame = (dt) => map.frame(dt);
    requestAnimationFrame(() => {
      if (!n.isConnected) return;
      map.open(g);
      const f = document.activeElement?.dataset?.do;
      if (g.save.shrines[f]) map.fly(WORLD.rooms[f], g.save.shrines[f]);
    });
  },

  // ---- ボタンの配置 ----
  layout() {
    const A = this.app,
      port = this.root.classList.contains('portrait') ? 'port' : 'land',
      acts = document.querySelector('.acts'),
      n = el(
        '<section class="screen layout"><div class="bar"><p>ボタンを指で動かす</p><button data-do="def">はじめの配置</button><button data-do="x">できた</button></div></section>',
      );
    let held = null;
    const end = () => {
      this.root.classList.remove('editing');
      acts.classList.remove('all');
      A.applySettings();
    };
    this.root.classList.add('editing');
    this.push(n, {
      veil: 'dim',
      back: () => this.pop(),
      closed: end,
      act: (d) => {
        if (d === 'def') {
          A.settings.pos = { ...A.settings.pos, [port]: undefined };
          A.applyButtons();
        } else this.pop();
      },
    });
    const at = (e) => {
      let best = null,
        bd = 60;
      for (const b of acts.querySelectorAll('[data-act]')) {
        const r = b.getBoundingClientRect(),
          d = Math.hypot(e.clientX - r.x - r.width / 2, e.clientY - r.y - r.height / 2);
        if (d < bd) ((bd = d), (best = b));
      }
      return best;
    };
    n.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      const b = at(e);
      if (!b) return;
      const p = A.buttonPos(b.dataset.act);
      held = { b, x: e.clientX + p[0], y: e.clientY + p[1] };
      b.classList.add('on');
      n.setPointerCapture?.(e.pointerId);
      this.sfx('ui');
    });
    n.addEventListener('pointermove', (e) => {
      if (!held) return;
      const w = this.root.clientWidth,
        h = this.root.clientHeight,
        q = A.settings.pos || {};
      A.settings.pos = {
        ...q,
        [port]: {
          ...q[port],
          [held.b.dataset.act]: [
            Math.round(Math.min(w * 0.56, Math.max(34, held.x - e.clientX))),
            Math.round(Math.min(h * 0.86, Math.max(34, held.y - e.clientY))),
          ],
        },
      };
      A.applyButtons();
    });
    for (const t of ['pointerup', 'pointercancel'])
      n.addEventListener(t, () => {
        held?.b.classList.remove('on');
        held = null;
      });
  },
};
