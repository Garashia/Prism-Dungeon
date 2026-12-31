import { Spring } from '../gfx/motion.js';
import { damp } from '../core/util.js';

const NS = 'http://www.w3.org/2000/svg';
const HUES = ['#ff8f9f', '#ffd58c', '#a8f0b8', '#7fdcff', '#c9a2ff'];
const line = (c, w) => {
  const l = document.createElementNS(NS, 'line');
  l.setAttribute('stroke', c);
  l.setAttribute('stroke-width', w);
  l.setAttribute('stroke-linecap', 'round');
  return l;
};
const put = (l, x0, y0, x1, y1) => {
  l.setAttribute('x1', x0.toFixed(1));
  l.setAttribute('y1', y0.toFixed(1));
  l.setAttribute('x2', x1.toFixed(1));
  l.setAttribute('y2', y1.toFixed(1));
};

/**
 * 光条。選んでいる項目の下を滑る一本の光で、端で五色に分かれる。
 * どの画面でも、いま何を選んでいるかはこの光だけが示す。
 */
export class Ray {
  constructor(host) {
    this.el = document.createElementNS(NS, 'svg');
    this.el.setAttribute('class', 'ray');
    this.el.setAttribute('aria-hidden', 'true');
    this.body = line('#fffaf0', 2);
    this.tail = HUES.map((c) => line(c, 1.8));
    this.el.append(...this.tail, this.body);
    host.append(this.el);
    this.a = 0;
    // 先に行く端は速く、残る端は遅い。移るあいだ光が伸びる
    this.l = new Spring(420, 34);
    this.r = new Spring(420, 34);
    this.y = new Spring(420, 33);
    this.on = false;
  }
  /** 画面が替わるときは滑らせず、新しい場所で点け直す */
  cut() {
    this.on = false;
    this.a = 0;
    this.el.style.opacity = 0;
  }
  /** target: 光を当てる要素 (無ければ消える) */
  step(dt, target, calm) {
    let r = null;
    if (target?.isConnected) {
      const t = target.querySelector('[data-ray]') || target;
      r = t.getBoundingClientRect();
      if (!r.width) r = null;
    }
    this.a = damp(this.a, r ? 1 : 0, r ? 16 : 22, dt);
    if (this.a < 0.01) {
      if (this.on) this.el.style.opacity = 0;
      this.on = false;
      return;
    }
    if (r) {
      const x0 = r.left,
        x1 = r.right,
        y = r.bottom + 1;
      if (!this.on || calm) {
        this.l.v = x0;
        this.r.v = this.on ? x1 : x0;
        if (calm) this.r.v = x1;
        this.y.v = y;
        this.l.s = this.r.s = this.y.s = 0;
        this.on = true;
      } else {
        const right = x0 > this.l.v;
        this.l.k = right ? 260 : 620;
        this.r.k = right ? 620 : 260;
        this.l.c = right ? 28 : 44;
        this.r.c = right ? 44 : 28;
        this.l.step(dt, x0);
        this.r.step(dt, x1);
        this.y.step(dt, y);
      }
    }
    const w = this.r.v - this.l.v,
      v = Math.min(1, (Math.abs(this.y.s) + Math.abs(this.r.s)) / 2600),
      len = Math.min(46, Math.max(14, w * 0.3)) * (1 + v),
      open = 3.1 * (1 - v * 0.7);
    this.el.style.opacity = this.a;
    put(this.body, this.l.v, this.y.v, this.r.v, this.y.v);
    this.tail.forEach((l, i) => put(l, this.r.v - 1, this.y.v, this.r.v + len, this.y.v + (i - 2) * open));
  }
}
/** 飾りの光条。左から差し、中ほどで分かれる。CSS で描き順を付ける。 */
export const beam = (cls = '') =>
  `<svg class="beam ${cls}" viewBox="0 0 600 40" preserveAspectRatio="none" aria-hidden="true"><path d="M0 20H300" class="w"/>${HUES.map(
    (c, i) => `<path d="M300 20 600 ${20 + (i - 2) * 7}" stroke="${c}"/>`,
  ).join('')}</svg>`;
export { HUES };
