# 図の描き方: 時間の流れの図

report-html の `svg-guidelines.md` から分けた、時間の流れの図の決まり。`svg-guidelines.md` の「どれで描くか」でこの図を選んだときに読む。色は `svg-guidelines.md` の「色の意味」の表のトークンで書き、描いたあとは `svg-guidelines.md` の「描いたあとに確かめる」で確かめる。

## 時間の流れの図（timeline.mjs）

いつ何が起きるかを、横の時間の軸に並べて見せるときに使う（処理の待ち時間・障害の経過・リリースまでの予定など）。行（`lanes`）ごとに、期間を帯で、時点を印で描く。

1. 軸と行を JSON で書く（下の例。見本は `examples/timeline-release.json` と `examples/bilingual-timeline.json`）。
2. `node scripts/timeline.mjs <図.json> "<代替テキスト>"` を実行する。
3. 出てきた `<div class="figure-scroll">…</div>` を `<figure class="figure">` の中に貼り、下に `<figcaption>` を付ける。

```json
{
  "axis": {"min": "2026-12-01", "max": "2026-12-11"},
  "lanes": [
    {"label": "開発", "items": [{"start": "2026-12-01", "end": "2026-12-03", "label": "直す"}]},
    {"label": "リリース", "items": [{"at": "2026-12-10", "label": "本番に出す", "mark": "diamond"}]}
  ]
}
```

JSON に書くものは、次のとおり。

- **行（`lanes`）**: `label` と、出来事の並び `items`。
- **図の幅**: `width`（省くと図の枠の内側の幅 750px）。

### 軸（`axis`）

`min`・`max`・`step`。時刻は `"HH:MM"`（`step` は分。省くと 60。次の日は `"26:00"` のように書く）、日付は `"YYYY-MM-DD"`（1日を 1 ますにする。`step` は日）、数（`unit` で目盛りに単位を付ける）。`"arrow": false` で右端の矢印を消す。

### 期間

`start`・`end`・`label`・`tone`（`ok` 緑・`info` 青・`bad` 赤・`warn` 黄・`muted` 灰。省くと `info`）。日付のときは `end` の日も含める（12/1〜12/3 なら 3日分の帯）。名前は、帯に収まれば帯の中に、収まらなければ帯の上に出る（`"above": true` でいつも上）。

### 時点

`at`・`label`・`mark`（`dot` 丸・`diamond` ひし形。省くと丸）・`tone`（省くと黒）。日付のときは、その日のますの真ん中に置く。

### 決まり

- 行は 6つまで。1つの行に並べる出来事は 5つまで。
- 期間の名前は短くする（帯の中に収まると読みやすい）。
- 同じ行で重なる出来事は、行の中で段が分かれる。時点の名前は、図の右端を越えるときは印の左に出る。
