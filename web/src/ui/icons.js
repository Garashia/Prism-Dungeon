// 画面に出す図像。すべて 64×64 の線画 SVG。
const wrap = (inner, cls = '') => `<svg class="icon ${cls}" viewBox="0 0 64 64" aria-hidden="true">${inner}</svg>`;
const gem = '<path d="M32 5 49 26 32 59 15 26Z"/><path d="M15 26h34M32 5l-7 21 7 33 7-33Z" class="thin"/>';

const ART = {
  dash: '<path d="M10 22h22M6 32h26M14 42h18" class="thin"/><path d="M34 14 56 32 34 50 41 32Z"/>',
  claw: '<path d="M18 8c-1 18-3 32-10 46M35 7c0 19-3 34-11 49M52 9c0 18-3 32-11 46" /><path d="M8 58h40" class="thin"/>',
  shot: '<path d="M8 56 46 18"/><path d="M58 6 50 26 38 14Z"/><path d="M14 38 26 26M26 50 38 38" class="thin"/>',
  refract:
    '<path d="M32 10 54 48H10Z"/><path d="M2 36 24 30" class="thin"/><path d="M40 28 62 26M42 33 62 36M44 38 60 46" class="thin"/>',
  wing: '<path d="M32 50C30 28 18 14 4 12c2 18 10 32 28 38Z"/><path d="M32 50c2-22 14-36 28-38-2 18-10 32-28 38Z"/><path d="M12 19c8 6 14 14 17 24M52 19c-8 6-14 14-17 24" class="thin"/>',
  heart: gem,
  vessel:
    '<path d="M25 6h14M27 6v11C15 21 11 30 11 38a21 20 0 0 0 42 0c0-8-4-17-16-21V6"/><path d="M13 37c8-5 12 4 19 0s11-4 19 0" class="thin"/>',
  blade: '<path d="M12 52 50 6l4 4L18 56Z"/><path d="M8 44 22 58" /><path d="M22 44 46 15" class="thin"/>',
  slot: '<circle cx="32" cy="32" r="22"/><circle cx="32" cy="32" r="12" class="thin"/><path d="M32 4v8M32 52v8M4 32h8M52 32h8" class="thin"/>',
  charm: '<circle cx="32" cy="32" r="24"/><path d="M32 14 44 32 32 50 20 32Z"/>',
  long: '<circle cx="32" cy="32" r="26" class="thin"/><path d="M14 50 50 14M50 14l-10 2M50 14l-2 10"/>',
  swift:
    '<circle cx="32" cy="32" r="26" class="thin"/><path d="M16 26h20a6 6 0 1 0-6-6M14 34h30a6 6 0 1 1-6 6M20 42h12"/>',
  gleam:
    '<circle cx="32" cy="32" r="26" class="thin"/><path d="M32 14c2 12 6 16 18 18-12 2-16 6-18 18-2-12-6-16-18-18 12-2 16-6 18-18Z"/>',
  calm: '<circle cx="32" cy="32" r="26" class="thin"/><path d="M32 46C18 38 16 28 22 23c4-3 8-1 10 3 2-4 6-6 10-3 6 5 4 15-10 23Z"/>',
  thorn:
    '<circle cx="32" cy="32" r="26" class="thin"/><path d="M32 12l4 14 14-4-10 10 10 10-14-4-4 14-4-14-14 4 10-10-10-10 14 4Z"/>',
  star: '<circle cx="32" cy="32" r="26" class="thin"/><path d="M32 14v26M22 32l10 12 10-12M20 50h24"/>',
  glass:
    '<circle cx="32" cy="32" r="26" class="thin"/><path d="M32 12 46 28 32 52 18 28Z"/><path d="M32 12l-4 16 8 6-4 18" class="thin"/>',
  prism: '<circle cx="32" cy="32" r="26" class="thin"/><path d="M16 32h12M28 32 48 18M28 32h20M28 32l20 14"/>',
};
export const icon = (k, cls = '') =>
  wrap(
    k.startsWith('frag')
      ? '<path d="M38 4 52 24 34 60 12 38Z"/><path d="M38 4 30 32 34 60M12 38l18-6 22-8" class="thin"/>'
      : ART[k] || ART.charm,
    `${cls} i-${k}`,
  );
