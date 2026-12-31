import { ABIL_INFO, CHARMS } from '../game/tuning.js';
import { ABIL_COL, FRAG_COL } from '../game/colors.js';
import { icon } from './icons.js';
import { beam } from './ray.js';
import { Stage, DEMOS } from './stage.js';
import { el, rgb } from './screens.js';
import { esc } from './keys.js';

/** 読点や句点で息をつく。字ごとの間 (ms) */
const REST = { '、': 150, '。': 300, '…': 95, '—': 70, '?': 240, '？': 240, '!': 220, '」': 60 };
const PACE = 34;

/** 会話と、手に入れたときの演出 */
export const talk = {
  dialog(lines, cb, name = '', who = '') {
    const g = this.app.game,
      n = el(
        `<section class="screen talk ${who}" data-do="next"><div class="say">${name ? `<h3><b>${esc(name)}</b>${beam()}</h3>` : ''}<p aria-live="polite"></p><i class="more"></i></div></section>`,
      ),
      p = n.querySelector('p');
    let i = -1,
      run = 0;
    const end = () => {
      cancelAnimationFrame(run);
      run = 0;
      g.voice = false;
      for (const c of p.querySelectorAll('span')) c.classList.add('on');
      n.classList.add('wait');
    };
    const close = () => {
      end();
      g.speaking = null;
      this.pop(s);
      cb?.();
    };
    const next = () => {
      if (run) return end();
      if (++i >= lines.length) return close();
      if (i) this.sfx('page');
      n.classList.remove('wait');
      p.innerHTML = this.keys(lines[i]).replace(/(<kbd.*?<\/kbd>|<br>)|([^<])/g, (m, tag, ch) =>
        tag === '<br>' ? tag : `<span>${tag || ch}</span>`,
      );
      const c = [...p.querySelectorAll('span')],
        speed = this.app.settings.text;
      if (!speed) return end();
      let k = 0,
        at = performance.now() + 60,
        said = 0;
      const step = (t) => {
        run = requestAnimationFrame(step);
        while (k < c.length && t >= at) {
          const ch = c[k].textContent,
            rest = REST[ch];
          c[k++].classList.add('on');
          at += (PACE + (rest || 0)) / speed;
          g.voice = !rest;
          if (!rest && who && who !== 'stele' && t - said > 74) {
            said = t;
            this.app.audio.play('voice', who === 'lira' ? 1 : 0.62);
          }
        }
        if (k >= c.length) end();
      };
      run = requestAnimationFrame(step);
    };
    const s = this.push(n, {
      talk: true,
      veil: 'clear',
      noRay: true,
      quiet: true,
      act: next,
      key: (a) => {
        if (a === 'pause') close();
        else if (['jump', 'use', 'attack'].includes(a)) next();
        return true;
      },
      retext: () => {
        if (n.classList.contains('wait') && /\{/.test(lines[i] || '')) p.innerHTML = this.keys(lines[i]);
      },
    });
    g.speaking = who || null;
    next();
  },

  /**
   * 手に入れたとき。力と虹片は、光が差して図像を描き、五色に分かれるまでを見せる。
   * 小さな品は、帯ひとつで手短に済ませる。
   */
  reveal({ kind, title, en = '', text, how = '', big, col }) {
    const n = el(
      `<section class="screen reveal ${big ? 'big' : 'band'}" data-do="x" style="--c:${col || 'var(--bone)'}"><div class="stagebox">${big ? beam('wide') : ''}<div class="fig">${icon(kind)}</div><div class="txt"><h2 aria-label="${esc(title)}">${[...title].map((c, i) => `<span style="--i:${i}">${esc(c)}</span>`).join('')}</h2>${en ? `<p class="en">${esc(en)}</p>` : ''}<p class="body">${esc(text).replace(/\n/g, '<br>')}</p><p class="how"></p>${DEMOS[kind] ? '<canvas class="demo"></canvas>' : ''}</div><i class="more"></i></div></section>`,
    );
    n.querySelectorAll('.icon path, .icon circle').forEach((q, i) => {
      q.setAttribute('pathLength', 1);
      q.style.setProperty('--i', i);
    });
    const wait = this.calm ? 400 : big ? 1500 : 520,
      born = performance.now(),
      close = () => {
        if (performance.now() - born < wait) return;
        this.pop(s);
        if (big) setTimeout(() => !this.busy() && this.toast('地図に、次の手がかりを書き留めた　{map}'), 700);
      };
    const s = this.push(n, {
      hold: wait,
      veil: big ? 'deep' : 'clear',
      noRay: true,
      quiet: true,
      act: close,
      back: close,
      key: (a) => {
        if (['jump', 'use'].includes(a)) close();
        return ['up', 'down', 'left', 'right', 'jump', 'use'].includes(a);
      },
      retext: () => {
        n.querySelector('.how').innerHTML = this.keys(how);
      },
    });
    setTimeout(() => n.classList.add('wait'), wait);
    // 使い方は、旅人がその場でやって見せる
    const c = n.querySelector('.demo');
    if (c) {
      const st = new Stage(c);
      st.show(kind);
      s.frame = (dt) => performance.now() - born > wait && st.frame(dt);
    }
  },
  getAbility(k) {
    const a = ABIL_INFO[k];
    this.reveal({ kind: k, title: a.name, en: a.en, text: a.text, how: a.how, big: true, col: rgb(ABIL_COL[k]) });
    this.abil();
  },
  getItem(name, text, ic) {
    const frag = ic.startsWith('frag');
    this.reveal({
      kind: ic === 'charm' ? Object.keys(CHARMS).find((c) => CHARMS[c].name === name) || ic : ic,
      title: name,
      text,
      big: frag,
      col: frag ? rgb(FRAG_COL[ic.slice(5)]) : 'var(--gold)',
    });
  },

  caption(t) {
    let c = this.capEl;
    if (!c) {
      c = this.capEl = el('<p class="caption"></p>');
      this.screens.append(c);
    }
    c.classList.remove('on');
    clearTimeout(this.timers.cap);
    if (t)
      this.timers.cap = setTimeout(() => {
        c.innerHTML = esc(t).replace(/\n/g, '<br>');
        c.classList.add('on');
      }, 700);
  },
};
