import { Screens } from './screens.js';
import { hud } from './hud.js';
import { talk } from './talk.js';
import { title } from './title.js';
import { pause } from './pause.js';
import { places } from './places.js';

/**
 * ゲームの外側をすべて受け持つ。
 * screens.js が画面の積み重ねと選択、ほかのファイルが場面ごとの中身。
 */
export class UI extends Screens {
  constructor(app) {
    super(app);
    this.hudInit();
  }
  /** 毎フレーム: 光条と、開いている画面の動く絵 */
  tick(dt) {
    this.animate(dt);
    this.top()?.frame?.(dt);
  }
}
Object.assign(UI.prototype, hud, talk, title, pause, places);
