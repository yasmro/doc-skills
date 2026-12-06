# 図のコンポーネント

関係や流れを見せる図のコンポーネントと、その書き方。数を描くグラフ（縦棒・横棒・折れ線・積み上げ・ウォーターフォール・散布図）は `numbers.md` にある。どの型でどのコンポーネントを使うかは `types.md` にある。見本は `examples/types-handout.html` にある。

図のコンポーネントは2つに分かれる。

| 分け方 | コンポーネント | 書き方 |
|---|---|---|
| chart.mjs で描く図 | 関係図・循環・ベン図・同心円・スイムレーン・ガントチャート・ビジネスモデル | スライドにデータを JSON で書き、`node scripts/chart.mjs <HTML>` で SVG にする |
| CSS で組む図 | マトリクス・ピラミッド・組織図・レイヤー・数式・積んだ箱 | HTML に直接書く（文を書き換えるだけで直せる） |
| 表の濃淡 | ヒートマップ | `table.data.heatmap` に数を書き、chart.mjs が濃さを付ける |

形が決まっていて、線や円の位置を計算する図は chart.mjs で描く。箱を並べるだけの図は CSS で組む。

## どの図にも当てはまる決まり

- 見てほしい1か所だけを、キーカラーにする（chart.mjs では `emph`、CSS では `.is-key`）。ほかは白い背景と灰色の枠にする
- 線は、何と何がつながるかを示すときだけ引く。矢印は流れと手順にだけ使う
- 図の中の文字は 28px より小さくしない。chart.mjs は文字を 28px で描き、箱に入りきらないときは描かずに知らせる。そのときは文を短くするか、`\n` で折るか、`width`・`height` を広げる
- 色だけで区別しない。名前と数を図の中に書く
- 数を描くグラフと、線のラベルに金額などの数を書いたビジネスモデルには、`.source` に出所を書く（check-slides.mjs が確かめる）。ほかの関係や流れの図には、出典は要らない

## chart.mjs で描く図

書き方はグラフと同じ（`numbers.md` の「chart.mjs の書き方」）。`<figure class="figure chart">` の中に `<script type="application/json">` でデータを書き、`node scripts/chart.mjs <出力した HTML>` を実行する。どの図にも `type`・`alt`・`width`・`height` を書き、`emph` で見てほしい所を決める。

### 関係図（hub）

中央の要素と、まわりの要素（2〜6）を線でつなぐ。まわりは左右に分けて並べる。

```json
{"type": "hub", "alt": "…", "width": 1664, "height": 520,
 "center": {"name": "予約の仕組み"},
 "nodes": [{"name": "社員", "desc": "予約と取り消し"}, {"name": "入口の端末", "desc": "使い始めを知らせる"}],
 "emph": "入口の端末"}
```

- `center` と `nodes` の各要素は `name`（名前）と `desc`（説明。省いてよい）と `icon`（アイコンの名前。省いてよい。下の「ノードのアイコン」）
- 中央はキーカラーの円。`emph` の相手は太いキーカラーの線と枠になる

### 循環・サイクル（cycle）

手順（3〜6）を輪に並べ、時計回りの矢印でつなぐ。番号は箱の上の丸に入る。

```json
{"type": "cycle", "alt": "…", "width": 1060, "height": 600,
 "steps": [{"name": "決まりを決める", "desc": "空けるまでの時間"}, {"name": "予約を空ける"}, {"name": "使われ方を見る"}, {"name": "決まりを直す"}],
 "emph": "使われ方を見る"}
```

- `steps` の各要素は `name`・`desc`（省いてよい）・`icon`（省いてよい。下の「ノードのアイコン」）

### ベン図（venn）

2つか3つの円の重なりで、共通の所と、それぞれだけの所を見せる。

```json
{"type": "venn", "alt": "…", "width": 1060, "height": 600,
 "sets": [{"name": "費用が\n低い"}, {"name": "早く\n使える"}, {"name": "空予約を\n防げる"}],
 "overlap": {"name": "A案"}}
```

- `overlap` は、すべての円が重なる所に書く名前
- 円の中は狭いので、名前は短くし、`\n` で折る。説明は `.split-side` に書く

### 同心円（rings）

内から外への包み方で、範囲や優先の順を見せる。

```json
{"type": "rings", "alt": "…", "width": 1664, "height": 560,
 "rings": [{"name": "試す2部署", "desc": "総務部と営業部。4〜6月"}, {"name": "本社の48室", "desc": "7月から全社で使う"}, {"name": "支社"}],
 "emph": 0}
```

- `rings` は内側から書く（2〜4）。`emph` を省くと、いちばん内側を強調する
- どれかに `desc` があると、円を左に寄せ、右に説明を並べて水平な線でつなぐ

### スイムレーン（swimlane）

行が担当、列が手順。部門をまたぐ仕事と、引き継ぎを見せる。

```json
{"type": "swimlane", "alt": "…", "width": 1664, "height": 560,
 "lanes": ["予約した社員", "予約の仕組み", "部屋を探す社員"],
 "steps": ["予約", "開始の時刻", "15分たつ", "知らせ", "取り直し"],
 "tasks": [{"lane": 0, "step": 0, "name": "部屋を予約する"}, {"lane": 1, "step": 1, "name": "確かめを待つ"}],
 "emph": "確かめを待つ"}
```

- `tasks` の `lane` は `lanes` の番号か名前、`step` は列の番号（0 から）
- 矢印は `links`（`[[id, id], …]`。`id` は tasks に書いた `id`、なければ tasks の番号）でつなぐ。省くと、tasks を書いた順につなぐ
- 前の列へ戻る線は描けない。戻るときは手順を分けて書く
- 同じ担当・同じ列に、箱を2つ置かない
- 違う担当への線は、元の箱の列のすぐ右で曲がり、つなぐ先の担当の行を横に通る。その行の間の列に箱があると重なるので、描かずに知らせる。同じ担当の中で列を飛ばす線も同じ

### ガントチャート（gantt）

列が期間（月や週）、行が作業。作業ごとの期間と、節目を見せる。

```json
{"type": "gantt", "alt": "…", "width": 1664, "height": 600,
 "periods": ["2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月"],
 "tasks": [{"name": "準備", "group": true, "start": 0, "end": 2},
           {"name": "選んで契約する", "start": 0, "end": 1},
           {"name": "2部署で試す", "start": 2, "end": 5, "milestone": 5},
           {"name": "追加の賃借をやめる", "milestone": 8}],
 "emph": "2部署で試す"}
```

- `start`・`end`・`milestone`・`today` は、0 から期間の数までにする。外れると、描かずに知らせる
- `start`・`end` は期間の番号（0 から）。`end` の期間は含まない（2月だけなら `start` 0・`end` 1）。半月なら 0.5 のように小数で書く
- `"group": true` の行は大きな区分の見出しになる（薄い背景と、細い棒）
- `milestone` は、その行に置く節目のひし形の位置（期間の番号）
- `today` に期間の番号を書くと、キーカラーの点線で今日を示す（`todayLabel` で名前を変える）
- 期間の区切りに、薄い縦の線を引く。グラフの縦の目盛り線とは違い、どの月の作業かを読むための線

### ビジネスモデル（bizmodel）

誰が・何を・どこへ渡し、お金がどう動くかを1枚で見せる。ir-onetone-deck の仲介の形で、自社を中央に、相手を左右と上に置く。

```json
{"type": "bizmodel", "alt": "…", "width": 1664, "height": 620,
 "own": {"name": "当社（総務部）", "desc": "会議室の予約を受け持つ", "functions": ["予約の決まりを決める", "使われ方を毎月見る"]},
 "left": [{"name": "予約の仕組みの会社", "desc": "仕組みと端末を貸す"}],
 "right": [{"name": "社員", "desc": "1,200人"}],
 "top": {"name": "ビルの会社", "desc": "追加の会議室を貸す"},
 "flows": [{"with": "L0", "dir": "in", "kind": "thing", "label": "仕組みと端末"},
           {"with": "L0", "dir": "out", "kind": "money", "label": "月 50万円"},
           {"with": "T", "dir": "out", "kind": "money", "label": "月 60万円\n（9月末まで）"}],
 "emph": "月 60万円\n（9月末まで）"}
```

- `left`・`right` は2つまで、`top` は1つまで。`functions` は、自社の枠の中に並べる機能
- `own` と相手（`left`・`right`・`top`）には、`icon` を書ける（下の「ノードのアイコン」）。`functions` には書けない
- `flows` の `with` は相手で、`L0`・`L1`・`R0`・`R1`・`T` のどれかをそのまま書く（`L` のような書き方は受け付けない）。`dir` は向き（`in` は自社へ、`out` は自社から）、`kind` は種類（`money` お金・`info` 情報と依頼・`thing` モノとサービス）
- 線は水平と垂直だけ。お金はキーカラーの太線、情報と依頼は灰色の細線、モノとサービスは薄い灰色の線になる。図の右下に、使った種類の線の見本が出る
- 1つの相手との線は2本まで（上の相手も同じ）。往復は1本の両矢印にせず、向きと種類で2本に分ける
- `emph` は、線のラベルか、箱の名前と同じ文字にする
- 素材に書かれていない流れや金額を足さない（`numbers.md` の「素材にない数値を作らない」）
- 連携ハブ・工程チェーン・両面プラットフォームの形は、まだない。工程の順を見せたいなら `ol.flow` と表、1つの仕組みが多くの人をつなぐなら関係図（hub）で見せる

### ノードのアイコン

関係図（hub）・循環（cycle）・ビジネスモデル（bizmodel）の点には、`"icon": "名前"` で、名前の左にアイコン（48px）を置ける。名前は Material Symbols の名前で、`node scripts/icons.mjs --list` か `examples/icons.html` で探す。一覧にない名前を書くと、chart.mjs は描かずに知らせる。

```json
{"type": "hub", "alt": "…", "width": 1664, "height": 520,
 "center": {"name": "予約の仕組み", "icon": "calendar_month"},
 "nodes": [{"name": "社員", "desc": "予約と取り消し", "icon": "groups"}, {"name": "入口の端末", "desc": "使い始めを知らせる", "icon": "tablet_mac"}]}
```

- 1つの図の中では、すべてのノードに付けるか、どれにも付けない
- アイコンの色は、そのノードの名前の文字と同じになる（中央の円では白、`emph` ではキーカラー）
- 箱はアイコンの分だけ広くなる。入りきらないと知らせが出るので、文を短くするか、`width` を広げる
- 使う場面と決まりは、`icons.md`

## 表の濃淡（ヒートマップ）

行と列の交点の値を、キーカラーの濃さで見せる。

```html
<table class="data heatmap">
  <thead><tr><th>曜日</th><th>9〜11時</th><th>11〜13時</th></tr></thead>
  <tbody>
    <tr><th>月曜</th><td>29</td><td>37</td></tr>
    <tr><th>火曜</th><td>22</td><td>25</td></tr>
  </tbody>
</table>
```

- `node scripts/chart.mjs <出力した HTML>` が、数の `<td>` に濃さ（`data-heat="0"`〜`"4"`）を付ける。表の中の最小から最大までを5つに等しく分け、大きいほど濃くする。行の見出し（`<th>`）は塗らない
- 「1,234」「12%」「+5」「−5」「△5」を数として読む
- 合計の行（`<tr class="is-total">`）と合計のセル（`<td class="is-total">`）は塗らず、最小と最大の計算にも入れない。入れると、合計が最大になり、ほかのセルが薄い段に寄るため
- 数を直したら、もう一度実行する。付け直していない表は、check-slides.mjs が問題として出す
- 数はセルに書いたまま残る。色だけで読ませない
- 薄い2段の文字は黒にする。濃い2段はキーカラーとそのダークで塗り、文字を塗りの上の文字の色（`--on-primary`）にする
- キーカラーの塗りの上の文字は、テーマを作るときに 4.5:1 以上を確かめてある。ダークの塗りの上は確かめていないので、新しいテーマでは画像で見る

## CSS で組む図

HTML に直接書く。色はテーマの変数で付くので、テーマを替えても書き換えなくてよい。

### マトリクス（.matrix）

2つの軸で4つの区画に分ける。区画は上・左、上・右、下・左、下・右の順に書く。

```html
<div class="matrix">
  <div class="matrix-grid">
    <div class="matrix-cell is-key"><h3>すぐに取り組む</h3><ul><li>15分で自動で空ける</li></ul></div>
    <div class="matrix-cell"><h3>計画して取り組む</h3><ul><li>会議室を増やす</li></ul></div>
    <div class="matrix-cell"><h3>合間にする</h3><ul><li>取り消しを呼びかける</li></ul></div>
    <div class="matrix-cell"><h3>しない</h3><ul><li>予約に上司の承認を入れる</li></ul></div>
  </div>
  <p class="matrix-y"><span>大きい</span><b>効き目</b><span>小さい</span></p>
  <p class="matrix-x"><span>少ない</span><b>手間</b><span>多い</span></p>
</div>
```

- `.matrix-y` は縦の軸（上の端・名前・下の端）、`.matrix-x` は横の軸（左の端・名前・右の端）
- 区画の名前は軸の言い換え（「効き目が大きく手間が少ない」）にせず、すること（取り組む・しない）にする
- 取り組む順を見せるなら、項目に `.step`（番号の丸）を付ける

### ピラミッド・階層（ol.pyramid）

段は上から順に書く。上の段ほど優先が高く、下の段ほど広い範囲にかかる。いちばん上の段をキーカラーで塗る。段は5つまで。

```html
<ol class="pyramid">
  <li><div class="pyramid-level"><b>目指す状態</b>会議したいときに部屋がある</div><p>空予約の割合で確かめる</p></li>
  <li><div class="pyramid-level"><b>方針</b>使わない予約は残さない</div><p>15分で空ける</p></li>
</ol>
```

### 組織図・体制図（.org）

責任者の下に部門を横に並べ、部門の下に担当を積む。線は CSS が引く。

```html
<div class="org">
  <div class="org-top">
    <div class="org-node is-root"><b>責任者</b>総務部長</div>
    <div class="org-side"><div class="org-node is-side"><b>事務局</b>施設グループ</div></div>
  </div>
  <ul class="org-children">
    <li><div class="org-node is-key"><b>総務部</b>選定・契約</div><ul class="org-members"><li>施設グループ 3人</li></ul></li>
    <li><div class="org-node"><b>情報システム部</b>設定と保守</div></li>
  </ul>
</div>
```

- 横に付く事務局は `.org-side` で包む。責任者と点線でつながる。なければ書かない
- 部門は 2〜4つにする。それより多いと、部門の箱が狭くなる

### レイヤー・基盤構造（ol.layers）

上の層から順に積み、下の層が上を支える関係を見せる。番号は CSS が上から振る。

```html
<ol class="layers">
  <li><b>使う人の画面</b><span>カレンダーとチャットから予約する</span></li>
  <li class="is-key"><b>予約のデータ</b><span>48室の予約と、使い始めの記録</span></li>
</ol>
```

### 数式分解（.formula）

結果の数を左に置き、「＝」「×」「＋」でつないで、どの数を動かすかを見せる。項は `.kpi` で書き、比べる相手（`.kpi-compare`）も書く。

```html
<div class="formula">
  <div class="kpi is-key"><span class="kpi-label">空予約（月平均）</span><span class="kpi-value">1,984<small>件</small></span><span class="kpi-compare">前年度は 1,740件</span></div>
  <span class="formula-op">＝</span>
  <div class="kpi"><span class="kpi-label">予約（月平均）</span><span class="kpi-value">6,400<small>件</small></span><span class="kpi-compare">前年度は約 6,440件</span></div>
</div>
```

式の値は計算で合うことを確かめる（`numbers.md`）。

### 積んだ箱（ul.stack）

3列の流れ（入力→処理→出力、声→論点→施策、候補→一次の評価→最後の案）の中身。`.cols.cols-3.is-change.is-plain` の各段に置くと、段の間に矢印が入る。

```html
<div class="cols cols-3 is-change is-plain">
  <div class="col"><h3>入力</h3><ul class="stack"><li><b>社員のカレンダー</b><small>予約と取り消し</small></li></ul></div>
  <div class="col is-recommended"><h3>処理</h3><ul class="stack"><li class="is-key"><b>15分で空ける</b></li></ul></div>
  <div class="col"><h3>出力</h3><ul class="stack"><li><b>チャットの知らせ</b></li></ul></div>
</div>
```

- どの段も同じ数の箱を積む。同じ順の箱どうしが対応し、高さもそろう
- 箱の中は `<b>` に名前、`<small>` に説明を書く
