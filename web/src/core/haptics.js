// 手に返る震え。スマートフォンは navigator.vibrate、パッドは二つのモーターを使う。
// 使えない端末 (iPhone の Safari など) では何もしない。
const FEEL = {
  // 音の名: [端末の震え方 ms, 強いモーター, 弱いモーター, 長さ ms]
  hit: [9, 0.1, 0.35, 70],
  hitBoss: [13, 0.2, 0.45, 90],
  kill: [18, 0.35, 0.5, 120],
  pogo: [10, 0.1, 0.4, 70],
  clink: [12, 0.15, 0.5, 60],
  hurt: [[34, 30, 46], 0.8, 0.6, 240],
  death: [[60, 40, 120], 1, 0.8, 520],
  dash: [8, 0, 0.25, 70],
  slam: [22, 0.6, 0.2, 180],
  roar: [[30, 30, 60], 0.7, 0.3, 420],
  crack: [16, 0.3, 0.3, 90],
  heal: [14, 0, 0.3, 140],
  bloom: [12, 0, 0.35, 90],
  ability: [[20, 60, 40], 0.5, 0.5, 420],
  bossDown: [[40, 60, 90], 1, 0.7, 600],
  equip: [12, 0, 0.35, 60],
  deny: [[8, 30, 8], 0, 0.3, 80],
};
export class Haptics {
  constructor(input) {
    this.input = input;
    this.level = 1;
  }
  play(name) {
    const f = FEEL[name];
    if (!f || !this.level) return;
    try {
      if (this.input.device === 'touch') navigator.vibrate?.(f[0]);
      else if (this.input.device === 'pad') {
        const k = this.level;
        for (const gp of navigator.getGamepads?.() ?? [])
          if (gp?.connected)
            gp.vibrationActuator
              ?.playEffect?.('dual-rumble', { duration: f[3], strongMagnitude: f[1] * k, weakMagnitude: f[2] * k })
              ?.catch?.(() => {});
      }
    } catch {
      /* 埋め込み表示では禁じられていることがある */
    }
  }
  /** ボタンに指が触れた合図 */
  tap() {
    if (this.level >= 1)
      try {
        navigator.vibrate?.(5);
      } catch {
        /* 同上 */
      }
  }
}
