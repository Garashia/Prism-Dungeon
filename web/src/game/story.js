import { SHOP } from './world.js';

/** 次に向かう場所。地図と「つづきから」で短く示す。リラの話と同じ順で進む。 */
export function clue(s) {
  const a = s.abil,
    got = (f) => s.got['item:frag:' + f];
  if (s.bosses.crown) return '迷宮に色が還った。まだ見ぬ部屋が、残っているかもしれない。';
  if (!s.flags.metLira) return '灯のある広間を探す。';
  if (!a.dash) return '東の橋の先、珊瑚の庭のいちばん高い所へ。';
  if (!a.claw) return '広間の西の端、古い井戸の底へ。疾光で棘を渡る。';
  if (!got('blue')) return '鍾乳の森の底、滴りの音が大きいほうへ。';
  if (!a.refract) return '広間の左、二枚の壁に挟まれた煙突を登る。';
  if (!got('violet')) return a.wing ? '根の底の、棘の昇路の奥へ。' : '蒼雫の湖畔の西、紫の帳の向こうへ。';
  return '広間の真上、虹門で三つの色を捧げる。';
}

/** 灯守のリラ: 進み具合に応じて、次に向かう場所をそれとなく教える */
export function talkLira(g) {
  const s = g.save,
    a = s.abil,
    b = s.bosses,
    got = (f) => s.got['item:frag:' + f];
  let l;
  if (g.room.id === 'S4')
    l = [
      '……来たんだね、ここまで。',
      '王は、色を憎んでいるんじゃない。\n失くすのが怖くて、抱えこんでしまっただけ。',
      '返してあげて。迷宮に。',
    ];
  else if (!s.flags.metLira) {
    s.flags.metLira = 1;
    l = [
      '起きたの。珍しいね、旅人なんて。',
      'わたしはリラ。灯を守っている。\n……守る灯は、もうほとんど残っていないけど。',
      '冠の王が、迷宮じゅうの色を集めてしまった。\n取り戻すなら、まず東。珊瑚の庭へ。',
    ];
  } else if (!a.dash)
    l = [
      '東の橋を渡ると、珊瑚の庭に出る。\nそのいちばん高い所に、番人がいるよ。',
      '傷を負ったら、{light} を長く押して。\n斬って集めた光が、傷をふさいでくれる。',
    ];
  else if (!a.claw)
    l = [
      'それ、疾光だね。きれい。',
      'ここの西の端に、古い井戸がある。橋から下へ降りてごらん。\nいまの足なら、棘の向こうへ渡れるはず。',
    ];
  else if (!got('blue'))
    l = ['壁を登れるようになったの?', '鍾乳の森の底、滴りの音が大きいほうへ。\n蒼い番人が、雨を降らせて待っている。'];
  else if (!a.refract)
    l = [
      'この広間の左に、二枚の壁に挟まれた煙突があるでしょう。',
      '登った先は、鏡の回廊。\nそこの騎士は、手強いよ。構えをよく見て。',
    ];
  else if (!got('violet'))
    l = a.wing
      ? ['蒼い翼……もう、わたしより高く飛べるね。', '根の底の、棘の昇路。その奥に最後の番人がいる。']
      : [
          '光に、溶けられるんだ。',
          '蒼雫の湖畔の西に、紫の帳があったでしょう。\nあの先は、根の底。……暗いよ。気をつけて。',
        ];
  else if (!b.crown)
    l =
      g.frags() >= 3 ? ['三つ、揃ったんだね。', '虹門はこの真上。門の前で、捧げて。'] : ['まだ、色が足りないみたい。'];
  else l = ['見て。迷宮が、こんなに明るい。'];
  g.ui.dialog(l, null, 'リラ', 'lira');
}

export function talkOpa(g) {
  const s = g.save,
    open = () => g.ui.shop(g, SHOP);
  if (!s.flags.metOpa) {
    s.flags.metOpa = 1;
    g.ui.dialog(
      ['おや、生きた客だ。オパと申します。', '晶屑はお持ちで? 迷宮の欠片は、わたしには何よりのごちそうでしてね。'],
      open,
      'オパ',
      'opa',
    );
  } else open();
}
