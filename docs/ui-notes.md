# 画面と動きの覚え書き

UI とアニメーションを作り直すときに決めたことと、その拠りどころです。
検索 64 回、結果 1,021 件(重複を除くと 929 件)を検索の要約で読み比べ、使える考えだけを拾いました。全ページを開いて読んだわけではありません。

## 芯にした考え

**一本の光が、選んでいるものを照らす。** 題名の「プリズム」を操作の手ざわりにしました。選んでいる項目の下を白い光がばねで滑り、右端で五色に分かれます。題字、会話の罫線、土地の名、ボスの名、力を得た場面も、すべて同じ光の形です。枠と影で飾る代わりに、これひとつで見分けがつくようにしています。

## 画面

| 決めたこと | 理由 | 参考 |
| --- | --- | --- |
| 押した瞬間に反応し、動きはあとから追いつく。出入りは 0.2〜0.4 秒 | 演出が操作を待たせないように | [Atlassian Motion](https://atlassian.design/foundations/motion)、[Platinum Games](https://www.platinumgames.com/official-blog/article/9624) |
| 強い見た目は、選択を示す光に集中させる | 全部が派手だと読めない | [Persona 5 の UI](https://www.siliconera.com/atlus-reveals-design-secrets-behind-persona-5s-distinctive-ui/)、[Metaphor](https://www.gamesradar.com/games/jrpg/persona-director-and-jrpg-veteran-says-the-amazing-menus-in-metaphor-refantazio-were-really-annoying-to-make-just-as-persona-5s-were-impossible-to-read-at-first) |
| 力の説明は、旅人本人がその場で実演する | 文より一目で伝わる。録画ではなくゲーム本体を動かすので、実際の操作とずれない | [Metroid Dread](https://metroid.nintendo.com/dread/news/metroid-dread-report-vol-3) |
| 案内は、やって見せたら二度と出さない | できる人の邪魔をしない | [Xbox アクセシビリティ指針](https://learn.microsoft.com/en-us/gaming/accessibility/guidelines) |
| 地図に目印を置ける。行っていない出口が脈打つ。手がかりを一行だけ添える | 「どこへ戻るか」を覚えておく負担を減らし、答えは言わない | [記憶の欠片 (Prince of Persia)](https://gamedeveloper.com/design/how-memory-shards-help-players-find-secrets-in-prince-of-persia-the-lost-crown)、[Hollow Knight](https://www.superjumpmagazine.com/getting-lost-by-design-in-hollow-knight/) |
| 体力の減りは、欠片が割れる形と残りの数で見せる | 色だけに頼らない | [Xbox 指針 101](https://devdocs.xbox.com/gaming/accessibility/xbox-accessibility-guidelines/101) |
| 瀕死の赤みは縁だけに薄く | 画面を隠すと、いちばん見たい時に見えない | [Kotaku](https://kotaku.com/enough-with-the-red-screen-of-almost-death-1846752628) |
| 店と祠では、相手の姿を画面に残す | 世界から切り離さない | [題字もゲームのうち](https://gamedeveloper.com/design/setting-the-tone-main-menus-are-the-game) |

## 指で遊ぶ

| 決めたこと | 理由 | 参考 |
| --- | --- | --- |
| ボタンの縁を 34px 外しても受け取る。押したまま滑らせて隣へ移れる | 画面を見ずに押すと、指は必ずずれる | [Mikey Shorts](https://gamedeveloper.com/design/mikey-shorts-a-case-study-of-optimizing-controls-for-mobile-platformers) |
| 位置・大きさ・濃さを変えられる。縦持ちと横持ちは別に覚える | 手の大きさも持ち方も人それぞれ | [Dead Cells モバイル版](https://toucharcade.com/2019/05/07/dead-cells-mobile-blog-post/)、[Apple HIG](https://developer.apple.com/design/human-interface-guidelines/game-controls.md) |
| 振動は、当たりや傷など手応えのある時に、短く | 鳴りっぱなしの振動は意味を失う | [Android の振動の原則](https://developer.android.com/develop/ui/views/haptics/haptics-principles) |
| 「動きを減らす」「揺れ」「閃光」「文字の大きさ」を選べる | 酔いや発作を避け、読める人を増やす | [web.dev](https://web.dev/learn/accessibility/motion)、[MDN](https://developer.mozilla.org/en-US/docs/Web/Accessibility/Guides/Seizure_disorders) |

## 動き

当たり判定、移動の速さ、技の長さは**一切変えていません**。見た目だけを、その動きに合わせて作り直しました。

| 決めたこと | 理由 | 参考 |
| --- | --- | --- |
| 旅人は骨組みで動く。足の接地は逆運動学で地面に合わせる | 足が滑ると、重さがなくなる | [2 本の骨の解き方](https://www.ryanjuckett.com/analytic-two-bone-ik-in-2d/) |
| 姿勢のつなぎは、ばねで揺り戻す | どこで割り込まれても、動きが途切れない | [ばねの手ざわり](https://gamedeveloper.com/game-platforms/instant-game-feel---springs-explained)、[少ない姿勢から作る動き](https://gamedeveloper.com/design/video-an-indie-approach-to-procedural-animation) |
| 入力の効きは一瞬も遅らせない。溜めは見た目だけに付ける | 予備動作と操作感は両立しにくい | [入力に寄り添う人物](https://aztez.com/blog/2010/12/19/characters-adhering-to-input/) |
| 敵の構えは長く、打つ瞬間は短く、終わりは余韻を残す | 避けられる攻撃は、読める攻撃 | [Dark Souls 3 の攻撃の分解](https://www.gamedeveloper.com/game-platforms/anatomy-of-an-enemy-attack-in-dark-souls-3)、[予兆の設計](https://gamedeveloper.com/design/enemy-attacks-and-telegraphing) |
| 斬撃は、太さが変わる三日月。刃より先に光が走る | 静止画でも向きと速さが分かる | [斬撃の形](https://jasontomlee.itch.io/slashfx/devlog/629732/tutorial-2-slash-shape-fundamentals) |
| 当たった瞬間だけ止める | 重さは速さではなく、止まりで伝わる | [桜井政博のヒットストップ](https://sourcegaming.info/2015/11/11/thoughts-on-hitstop-sakurais-famitsu-column-vol-490-1/) |
| 倒れた敵は、斬った向きに砕ける | どの一撃で倒したかが残る | [倒れ方の技術](https://www.pcgamer.com/au/the-dark-art-of-creating-gorgeous-death-animations/) |
