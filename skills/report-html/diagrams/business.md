# 図の描き方: 業務の図 3 種

report-html の `svg-guidelines.md` から分けた、業務の図 3 種の決まり。`svg-guidelines.md` の「どれで描くか」でこの図を選んだときに読む。色は `svg-guidelines.md` の「色の意味」の表のトークンで書き、描いたあとは `svg-guidelines.md` の「描いたあとに確かめる」で確かめる。

## 業務の図 3 種（classes.mjs・swimlane.mjs・states.mjs）

業務を説明する資料で、業務で扱うものの関係・担い手ごとの流れ・画面の移り変わりを描く。3 つとも、JSON で書いたものを置き場所のマス（行と列）に並べ、線は直角に折って、ノードの上を通らない道を選ぶ。

1. JSON を書く（見本は `examples/business-classes.json`・`business-swimlane.json`・`business-states.json`。3 つを並べた見本のページは `examples/business-sample.html`）。
2. `node scripts/classes.mjs <図.json> "<代替テキスト>"`（`swimlane.mjs`・`states.mjs` も同じ）を実行する。`--lang en` で英語の図になる。
3. 出てきた `<div class="figure-scroll">…</div>` を `<figure class="figure">` の中に貼り、下に `<figcaption>` を付ける。

3 つに共通の決まり:

- **線は重ねない**。置き場所のマスは、ふつうは自動で決まる。線が同じ道に重なる・ほかのノードの上を通る・名前が収まらないときは、標準エラーに出る。出たら、`at`（クラス図・状態遷移図は `[行, 列]`、スイムレーンは `step`）で置き場所を決め直す。線の交わりも出るので、交わりが出たら置き場所を入れ替える。
- **未決は色と文字で見せる**。`"state": "tbd"` を付けると、黄色の破線の枠になり、「未決」の文字も付く（線は `"tbd": true`）。別の図に定義があるクラスは `"state": "ref"`（灰色の破線で「参照」の文字）。
- **色は意味で決める**。人は青（`key`）、Claude など AI は紫（`purple`）、システムは灰色（`gray`）、完了は緑、注意は黄。`svg-guidelines.md` の「色の意味」の表と同じトークンで付くので、ダークモードで暗くなる。
- 名前は、日英を切り替える資料では `{"ja": "…", "en": "…"}` で書ける。「\n」で折り返す所を決められる。
- 図が幅 750px を超えたら、図の枠は横に送る形になる。`figcaption` の最後に「（横に送って見られます）」と書く。

### クラス図（classes.mjs）

```json
{
  "groups": [{ "id": "place", "label": "場所", "members": ["room", "equipment"] }],
  "classes": [
    { "id": "room", "name": "会議室", "attrs": ["名前", "定員"], "at": [1, 1] },
    { "id": "equipment", "name": "設備", "at": [2, 1] }
  ],
  "relations": [
    { "from": "room", "to": "equipment", "kind": "aggregation", "fromMult": "1", "toMult": "0..*" }
  ]
}
```

- **クラス（`classes`）**: `id`・`name`・`attrs`（属性の行）・`sub`（名前の上の小さな行。`«abstract»` など）・`abstract`（true で名前が斜体）・`tone`・`state`（`tbd` 未決・`ref` 参照）・`at`（`[行, 列]`）。
- **関係（`relations`）**: `from`・`to`・`kind`・`label`・`fromMult`・`toMult`（線の両端の多重度）・`tbd`。`kind` は、`association`（ただの線）・`arrow`（先へ向かう矢印）・`aggregation`（集約。ひし形が `from`＝全体の側）・`composition`（コンポジション。塗ったひし形が全体の側）・`inheritance`（継承。`from` が子、`to` が親で、三角が親の側）・`dependency`（依存。破線の矢印）。
- **まとまり（`groups`）**: `members` のクラスを、名前の付いた破線の枠で囲む。枠の中には、そのまとまりのクラスだけを置く。まとまりを使うときは、すべてのクラスに `at` を書く。自動の置き場所は、まとまりをまとめて並べないので、枠にほかのクラスが入ったり、枠どうしが重なったりする。

決まり:

- 継承の親・集約の全体が上の段になる。継承の線は、同じ親へ向かうものが 1 本にまとまり、親の下の辺に付く。
- 1 つのクラスの属性は 8 行までにする。それより多いときは、クラスを分ける。
- クラスは 12 個まで。それより多いときは図を分ける。

### スイムレーン（swimlane.mjs）

```json
{
  "lanes": [
    { "id": "emp", "label": "社員", "kind": "human" },
    { "id": "sys", "label": "予約システム", "kind": "system" }
  ],
  "nodes": [
    { "id": "s", "lane": "emp", "kind": "start", "label": "会議室が要る" },
    { "id": "ask", "lane": "emp", "n": "①", "label": "予約する" },
    { "id": "dup", "lane": "sys", "kind": "decision", "label": "重なる予約があるか" },
    { "id": "e", "lane": "sys", "kind": "end", "label": "予約が済んだ" }
  ],
  "edges": [
    { "from": "s", "to": "ask" }, { "from": "ask", "to": "dup" },
    { "from": "dup", "to": "e", "label": "いいえ" },
    { "from": "dup", "to": "ask", "label": "はい", "kind": "return" }
  ]
}
```

- **向き（`direction`）**: `horizontal`（担い手が行で、左から右へ進む。標準。BPMN と同じ形）か `vertical`（担い手が列で、上から下へ進む。幅を抑えたいとき）。
- **担い手（`lanes`）**: `id`・`label`・`kind`（`human` 人は青・`ai` AI は紫・`system` システムは灰色）。担い手の名前の下に、種類の文字（人・AI・システム）も付く。色を替えるときは `tone`。
- **ノード（`nodes`）**: `id`・`lane`・`kind`（`start` 始点・`task` 作業・`decision` 分岐・`end` 終点。省くと `task`）・`label`・`tool`（作業の上の小さな行。使う道具など）・`n`（作業の頭の番号）・`state`（`tbd` 未決）・`tone`（終点の色。省くと緑）・`step`（進む向きの何番目か）。
- **線（`edges`）**: `from`・`to`・`label`・`kind`（`return` で差し戻しの点線）・`tone`。

決まり:

- 担い手は、流れに出てくる順に並べる。進む向きの位置（段）は、線をたどって自動で決まる（戻る線は数えない）。同じ担い手の同じ段に 2 つ置かれるときは、あとのものが 1 段ずれる。
- 分岐は「〜か」で終わる短い文にし、出る線に「はい」「いいえ」を書く。差し戻しの線にも、何をするかを書く。
- 担い手は 5 つまで、作業は 10 個までにする。それより多いときは図を分ける。

### 状態遷移図（states.mjs）

```json
{
  "direction": "LR",
  "states": [
    { "id": "i", "kind": "start" },
    { "id": "list", "label": "予約の一覧", "actions": ["日付で絞る / 絞った一覧を表示"] },
    { "id": "form", "label": "予約の入力" }
  ],
  "transitions": [
    { "from": "i", "to": "list" },
    { "from": "list", "to": "form", "label": "「予約する」を押す", "result": "入力の画面を表示" }
  ]
}
```

- **状態（`states`）**: `id`・`kind`（`state`・`start` 始点・`end` 終点。省くと `state`）・`label`・`sub`・`actions`・`tone`・`state`（`tbd` 未決）・`at`。
- **箱の中の行（`actions`）**: 状態を変えない操作と、その結果。`"操作 / 結果"` の文字列か、`{ "op": "操作", "result": "結果" }` で書く。状態が変わる操作は、遷移の線に書く。
- **遷移（`transitions`）**: `from`・`to`・`label`（きっかけの操作）・`result`（結果。名前の下に「/ 結果」と出る）・`kind`（`return` で戻る遷移の点線）・`tone`。
- **向き（`direction`）**: `LR`（左から右。標準）か `TB`（上から下）。自動の置き場所は、始点から遷移をたどった順に段へ分ける。

決まり:

- 元と先が同じ遷移（自己遷移）は書けない。状態を変えない操作は `actions` に書く。
- 行き来する 2 つの遷移は、2 本の線に分かれ、名前が線の左右に付く。
- 状態は 10 個までにする。1 つの状態の行は 5 つまでにする。
