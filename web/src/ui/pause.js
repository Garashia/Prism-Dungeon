import { BIOMES } from '../game/world.js';
import { ABIL_INFO, CHARMS, FRAGMENTS } from '../game/tuning.js';
import { clue } from '../game/story.js';
import { icon } from './icons.js';
import { MapView } from './map.js';
import { Stage } from './stage.js';
import { el, hms } from './screens.js';
import { esc } from './keys.js';

const TABS = [
  ['map', '地図'],
  ['arts', 'わざ'],
  ['bag', '持ち物'],
  ['set', '設定'],
];
/** 誰でも使える技。力 (ABIL_INFO) はこの後に並ぶ。 */
const ARTS = [
  ['move', '歩く', '{move}', '走る速さは一定。止まりたい所で手を離せば、すぐに止まる。'],
  ['jump', '跳ぶ', '{jump}', '長く押すほど高く跳ぶ。足場の端を少し過ぎてからでも間に合う。'],
  ['attack', '斬る', '{attack}', '{up} と一緒に押すと真上へ。斬るたびに光が溜まる。'],
  ['pogo', '下斬り', '空中で {down} + {attack}', '敵や棘を下に斬ると、跳ね返ってもう一度高く上がる。'],
  ['heal', '癒光', '{light} を長く押す', '溜めた光をひと目盛り使い、傷をひとつふさぐ。立ち止まっているあいだだけ。'],
];
const X = (k, v) => [k, v];

/** 設定の項目: [鍵, 名, 選択肢 (無ければ 0〜1 の目盛り), 説明] */
export const OPTIONS = [
  [
    '音',
    [
      ['music', '音楽', null, '土地ごとの音楽の大きさ。'],
      ['sfx', '効果音', null, '斬る音、敵の声、メニューの音の大きさ。'],
    ],
  ],
  [
    '見え方',
    [
      [
        'size',
        '文字の大きさ',
        [X(1, '標準'), X(1.15, '大きい'), X(1.3, '特大')],
        '会話と画面の文字をまとめて大きくする。',
      ],
      [
        'hud',
        '体力の表示',
        [X('on', 'いつも'), X('auto', '変わった時')],
        '「変わった時」にすると、傷がないあいだは隠れる。',
      ],
      ['shake', '画面の揺れ', [X(0, 'なし'), X(0.5, '弱い'), X(1, '標準')], '斬撃や着地で画面が揺れる強さ。'],
      ['flash', '閃光', [X(0, '弱い'), X(1, '標準')], '画面全体が光る演出を抑える。'],
      [
        'calm',
        'メニューの動き',
        [X(1, '控えめ'), X(0, '標準')],
        '「控えめ」にすると、出入りの動きを短い明滅だけにする。',
      ],
      [
        'quality',
        '画質',
        [X('low', '軽い'), X('auto', '自動'), X('high', '高い')],
        '「自動」は、動きが重い時だけ描き込みを減らす。',
      ],
    ],
  ],
  [
    '会話と案内',
    [
      ['text', '文字の速さ', [X(0.6, 'ゆっくり'), X(1, '標準'), X(2, '速い'), X(0, 'すぐ')], '会話の文字が出る速さ。'],
      [
        'guide',
        '操作の案内',
        [X(0, '出さない'), X(1, '出す')],
        '初めての操作を教える表示。一度やって見せた案内は、もう出ない。',
      ],
    ],
  ],
  [
    '操作',
    [
      [
        'auto',
        '斬りの連続',
        [X(0, '一回ずつ'), X(1, '押し続ける')],
        '「押し続ける」にすると、押しているあいだ斬り続ける。',
      ],
      [
        'buzz',
        '振動',
        [X(0, 'なし'), X(0.5, '弱い'), X(1, '標準')],
        '当たりや傷を手に伝える。対応する端末とパッドだけ。',
      ],
      [
        'btn',
        'ボタンの大きさ',
        [X(0.86, '小さい'), X(1, '標準'), X(1.16, '大きい')],
        '画面に出るボタンの大きさ。',
        'touch',
      ],
      ['dim', 'ボタンの濃さ', [X(0.4, '薄い'), X(0.7, '標準'), X(1, '濃い')], '画面に出るボタンの濃さ。', 'touch'],
    ],
  ],
];
const EASY = [
  '難しさ',
  [['easy', '敵の強さ', [X(1, 'やさしい'), X(0, '標準')], '「やさしい」は体力が 2 多く、敵の動きと刃が少しゆるやか。']],
];

/** 地図・わざ・持ち物・設定 */
export const pause = {
  openPause(tab) {
    const g = this.app.game;
    if (g.mode !== 'play' && g.mode !== 'trans') return;
    this.sfx('open');
    const n = el(
        `<section class="screen pause"><header><span class="side l"></span><nav role="tablist">${TABS.map(([k, t]) => `<button role="tab" data-do="${k}"><b data-ray>${t}</b></button>`).join('')}</nav><span class="side r"></span><button class="close" data-do="x" aria-label="閉じる"><svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5 5 19"/></svg></button></header><div class="page"></div></section>`,
      ),
      page = n.querySelector('.page');
    let live = null, // 毎フレーム動かすもの (地図・舞台)
      now = null;
    const show = (d, dir = 0) => {
      now = this.tabNow = d;
      live = null;
      s.turn = null;
      for (const b of n.querySelectorAll('nav button')) b.setAttribute('aria-selected', b.dataset.do === d);
      page.className = 'page ' + d;
      page.style.setProperty('--dir', dir);
      page.scrollTop = 0;
      page.innerHTML = '';
      live = this['page_' + d](g, page, s) || null;
      s.map = d === 'map';
      s.noRay = d === 'map';
      s.retext();
    };
    let s = null;
    s = this.push(n, {
      back: () => this.pop(),
      tab: (k) => {
        const i = (TABS.findIndex((t) => t[0] === now) + k + TABS.length) % TABS.length;
        this.sfx('tab');
        show(TABS[i][0], k);
        this.focusPage(s, page);
      },
      act: (d, b) => {
        if (d === 'x') this.pop();
        else if (TABS.some((t) => t[0] === d)) {
          if (d !== now) show(d, TABS.findIndex((t) => t[0] === d) - TABS.findIndex((t) => t[0] === now));
          this.focusPage(s, page);
        } else s.pageAct?.(d, b);
      },
      key: (a, e, raw) => live?.key?.(a, e, raw),
      closed: () => this.sfx('back'),
      retext: () => {
        n.querySelector('.side.l').innerHTML = this.input.device === 'pad' ? this.glyph('tabL') : '';
        n.querySelector('.side.r').innerHTML = this.input.device === 'touch' ? '' : this.glyph('tabR');
        s?.pageText?.();
      },
    });
    s.frame = (dt) => live?.frame?.(dt);
    show(tab || this.tabNow || 'map');
    this.focusPage(s, page);
  },
  focusPage(s, page) {
    const f = page.querySelector('[data-first]') || page.querySelector('button:not(:disabled),[tabindex="0"]');
    if (f) f.focus({ preventScroll: true });
    else s.el.querySelector('nav [aria-selected="true"]').focus({ preventScroll: true });
  },

  // ---- 地図 ----
  page_map(g, page, s) {
    const where = (r) =>
      r ? `<b>${esc(r.name)}</b><span>${esc(BIOMES[r.biome].name)}</span>` : '<b class="quiet">まだ見ぬ場所</b>';
    page.innerHTML = `<canvas aria-label="地図"></canvas><i class="cross"></i><div class="where"></div><div class="clue"><span>手がかり</span><p>${esc(clue(g.save))}</p></div><div class="done"><b>${g.completion()}</b>% 踏破</div><div class="tools"><button data-do="in" aria-label="拡大">＋</button><button data-do="out" aria-label="縮小">－</button><button data-do="me" aria-label="いまいる所へ"><svg viewBox="0 0 24 24"><path d="M12 3 18 12 12 21 6 12Z"/></svg></button><button data-do="pin" aria-label="真ん中に目印を置く"><svg viewBox="0 0 24 24"><path d="M7 21V4h11l-3 4 3 4H7"/></svg></button></div><div class="keys"></div>`;
    const w = page.querySelector('.where'),
      map = new MapView(page.querySelector('canvas'), {
        onRoom: (r) => (w.innerHTML = where(r)),
        onPin: (what) => {
          this.sfx(what === 'off' ? 'back' : 'equip');
          g.persist();
        },
      });
    s.pageAct = (d) => {
      if (d === 'in') map.zoom(1.5);
      if (d === 'out') map.zoom(1 / 1.5);
      if (d === 'me') map.home();
      if (d === 'pin') map.pin();
    };
    s.pageText = () => {
      page.querySelector('.keys').innerHTML =
        this.input.device === 'touch'
          ? '長く押すと目印を置ける'
          : this.keys('{ok} 目印　{attack} 拡大・縮小　') +
            (this.input.device === 'pad'
              ? this.keys('{light} いまいる所')
              : this.keys('{light} いまいる所　{map} 閉じる'));
    };
    requestAnimationFrame(() => page.isConnected && map.open(g));
    const V = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
    return {
      frame: (dt) => map.frame(dt, V, this.input),
      key: (a, e, raw) => {
        if (V[a]) {
          map.nudge(V[a], e?.repeat);
          return true;
        }
        if (raw === 'b1') return false;
        if (a === 'jump' || a === 'use') map.pin();
        else if (a === 'attack') map.cycle();
        else if (a === 'light') map.home();
        else return false;
        return true;
      },
    };
  },

  // ---- わざ: 旅人が実演する ----
  page_arts(g, page, s) {
    const a = g.save.abil,
      list = [
        ...ARTS.map(([k, name, how, text]) => ({ k, name, how, text })),
        ...Object.keys(ABIL_INFO).map((k) =>
          a[k] ? { k, name: ABIL_INFO[k].name, how: ABIL_INFO[k].how, text: ABIL_INFO[k].text, ab: 1 } : { k: null },
        ),
      ];
    page.innerHTML = `<div class="split"><figure class="stage"><canvas></canvas><figcaption><h3></h3><p class="how"></p><p class="text"></p></figcaption></figure><div class="lines arts">${list
      .map((o, i) =>
        o.k
          ? `<button data-do="${i}" ${i === 0 ? 'data-first' : ''} class="${o.ab ? 'ab' : ''}">${o.ab ? icon(o.k) : ''}<b data-ray>${o.name}</b></button>`
          : '<p class="none">まだ得ていない力</p>',
      )
      .join('')}</div></div>`;
    const st = new Stage(page.querySelector('canvas')),
      H = page.querySelector('h3'),
      W = page.querySelector('.how'),
      D = page.querySelector('.text');
    let cur = list[0];
    const show = (o) => {
      cur = o;
      st.show(o.k);
      H.textContent = o.name;
      W.innerHTML = this.keys(o.how);
      D.innerHTML = this.keys(o.text);
    };
    s.sel = (d) => list[d]?.k && show(list[d]);
    s.pageAct = (d) => list[d] && (show(list[d]), st.reset());
    s.pageText = () => show(cur);
    return { frame: (dt) => st.frame(dt) };
  },

  // ---- 持ち物 ----
  page_bag(g, page, s) {
    const v = g.save,
      goods = [
        ...Object.keys(FRAGMENTS).map((k) => {
          const on = v.got['item:frag:' + k];
          return {
            ic: 'frag-' + k,
            on,
            name: on ? FRAGMENTS[k].name : '失われた虹片',
            text: on ? `${FRAGMENTS[k].from}が抱えていた色。虹門に捧げる。` : '三つ揃えると、虹門が開く。',
          };
        }),
        { ic: 'heart', on: v.hearts, num: v.hearts, name: '命晶', text: '見つけるたびに、体力の上限が 1 増える。' },
        {
          ic: 'vessel',
          on: v.vessels,
          num: v.vessels,
          name: '光の器',
          text: '見つけるたびに、溜めておける光が増える。',
        },
        { ic: 'blade', on: v.blade, num: v.blade, name: '虹砥石', text: '見つけるたびに、晶刃が鋭くなる。' },
      ],
      charms = Object.keys(CHARMS).map((k) => ({
        ic: k,
        on: v.charms.includes(k),
        eq: v.equipped.includes(k),
        name: v.charms.includes(k) ? CHARMS[k].name : 'まだ見ぬ印',
        text: v.charms.includes(k)
          ? CHARMS[k].text + (v.equipped.includes(k) ? '　(刻んでいる)' : '')
          : '迷宮のどこかに眠っている。',
      })),
      all = [...goods, ...charms],
      cellOf = (o, i) =>
        `<button data-do="${i}" ${i === 0 ? 'data-first' : ''} class="cell ${o.on ? '' : 'none'} ${o.eq ? 'eq' : ''}" aria-label="${o.name}">${icon(o.ic)}${o.num > 0 ? `<small>${o.num}</small>` : ''}</button>`;
    page.innerHTML = `<div class="split"><figure class="stage idle"><canvas></canvas><dl><dt>晶屑</dt><dd>${v.shards}</dd><dt>踏破</dt><dd>${g.completion()}%</dd><dt>旅の時</dt><dd>${hms(v.time)}</dd></dl></figure><div class="goods"><h3>集めたもの</h3><div class="cells">${goods.map(cellOf).join('')}</div><h3>印<small>${v.equipped.length} / ${v.slots} 刻んでいる　入れ替えは祠で</small></h3><div class="cells">${charms.map((o, i) => cellOf(o, i + goods.length)).join('')}</div><p class="desc" aria-live="polite"></p></div></div>`;
    const st = new Stage(page.querySelector('canvas')),
      D = page.querySelector('.desc');
    s.sel = (d) => {
      const o = all[d];
      if (o) D.innerHTML = `<b>${o.name}</b>${o.text}`;
    };
    s.pageAct = s.pageText = null;
    return { frame: (dt) => st.frame(dt) };
  },

  // ---- 設定 ----
  page_set(g, page, s) {
    page.innerHTML = this.setHtml(true);
    this.setWire(page, s);
    s.pageText = null;
  },
  settings() {
    const n = el(
        `<section class="screen"><div class="sheet wide"><h2>設定</h2><div class="page set">${this.setHtml(false)}</div><div class="lines"><button data-do="x">もどる</button></div></div></section>`,
      ),
      s = this.push(n, {
        back: () => this.pop(),
        act: (d, b, e) => {
          if (d === 'x') this.pop();
          else s.pageAct?.(d, b, e);
        },
      });
    this.setWire(n.querySelector('.page'), s);
    this.focusPage(s, n.querySelector('.page'));
  },
  setHtml(game) {
    const v = this.app.settings,
      touch = this.input.device === 'touch' || matchMedia('(pointer: coarse)').matches;
    if (game) v.easy = this.app.game.save.easy ? 1 : 0;
    const row = ([k, name, o, , only]) => {
      if (only === 'touch' && !touch) return '';
      const at = o ? o.findIndex(([x]) => String(x) === String(v[k])) : 0;
      return `<div class="opt" role="group" tabindex="0" data-k="${k}"><b data-ray>${name}</b>${
        o
          ? `<span class="seg" style="--n:${o.length};--at:${at}">${o.map(([x, t]) => `<i data-v="${x}" class="${String(v[k]) === String(x) ? 'eq' : ''}">${t}</i>`).join('')}</span>`
          : `<span class="bar" style="--v:${v[k]}">${Array.from({ length: 10 }, (_, i) => `<i data-v="${(i + 1) / 10}" class="${v[k] >= (i + 1) / 10 - 0.01 ? 'eq' : ''}"></i>`).join('')}</span>`
      }</div>`;
    };
    const groups = game ? [EASY, ...OPTIONS] : OPTIONS;
    return `<div class="groups">${groups
      .map(
        ([t, rows]) =>
          `<section><h3>${t}</h3><div>${rows.map(row).join('')}${t === '操作' && touch ? '<button class="opt" data-do="layout"><b data-ray>ボタンの配置</b><span class="go">指で動かす</span></button>' : ''}</div></section>`,
      )
      .join(
        '',
      )}<section><h3>そのほか</h3><div><button class="opt" data-do="reset"><b data-ray>設定を元に戻す</b></button>${
      game
        ? '<button class="opt" data-do="quit"><b data-ray>題字へもどる</b><span class="go">最後の祠から再開</span></button>'
        : ''
    }<p class="quiet">描画 ${esc(this.app.gfx.info)}${this.app.plain ? '<br>' + esc(String(this.app.plain).slice(0, 300)) : ''}</p></div></section></div><p class="tip" aria-live="polite"></p>`;
  },
  setWire(page, s) {
    const v = this.app.settings,
      find = (k) => [EASY, ...OPTIONS].flatMap((t) => t[1]).find((r) => r[0] === k),
      tip = page.querySelector('.tip');
    const put = (k, x) => {
      if (String(v[k]) === String(x)) return;
      v[k] = x;
      this.app.applySettings();
      const row = page.querySelector(`.opt[data-k="${k}"]`),
        o = find(k)[2];
      if (o) {
        row.querySelector('.seg').style.setProperty(
          '--at',
          o.findIndex(([q]) => String(q) === String(x)),
        );
        for (const i of row.querySelectorAll('i')) i.classList.toggle('eq', i.dataset.v === String(x));
      } else for (const i of row.querySelectorAll('i')) i.classList.toggle('eq', x >= +i.dataset.v - 0.01);
      this.sfx('tick', o ? 1 : 0.7 + x * 0.6);
    };
    s.turn = (f, d) => {
      const k = f.dataset.k,
        o = find(k)[2];
      if (!o) return put(k, Math.min(1, Math.max(0, Math.round(v[k] * 10 + d) / 10)));
      const i = o.findIndex(([x]) => String(x) === String(v[k])) + d;
      if (o[i]) put(k, o[i][0]);
    };
    s.sel = (d) => {
      const r = find(d);
      tip.textContent = r
        ? r[3]
        : {
            layout: 'ボタンを好きな所へ動かす。縦持ちと横持ちは別々に覚える。',
            reset: '音量も配置も、はじめの状態に戻す。',
            quit: '進み具合は記録されている。',
          }[d] || '';
    };
    page.onclick = (e) => {
      const row = e.target.closest('.opt[data-k]');
      if (!row) return;
      const k = row.dataset.k,
        i = e.target.closest('[data-v]'),
        o = find(k)[2];
      if (i && e.detail) {
        const x = isNaN(+i.dataset.v) ? i.dataset.v : +i.dataset.v;
        put(k, !o && x === 0.1 && v[k] === 0.1 ? 0 : x); // いちばん小さい目盛りをもう一度押すと消える
      } else if (!e.detail && o) {
        const q = o.findIndex(([x]) => String(x) === String(v[k]));
        put(k, o[(q + 1) % o.length][0]);
      }
    };
    s.pageAct = (d) => {
      if (d === 'quit') this.app.toTitle();
      if (d === 'layout') this.layout();
      if (d === 'reset')
        this.ask(
          { title: '設定を元に戻しますか', text: '進み具合は消えません。', yes: '元に戻す', no: 'やめる' },
          () => {
            this.app.resetSettings();
            page.innerHTML = this.setHtml(!!page.closest('.pause'));
            this.setWire(page, s);
            this.focusPage(s, page);
          },
        );
    };
  },
};
