# design-doc の出典

ほかの資料から取り入れた決まりの出典。スキルを使うときは読まなくてよい。決まりを直すときと、ライセンスを確かめるときに読む。

## DFD の決まり（`dfd.md`）

`dfd.md` は、次の資料をもとにした。

- 資料: 『DFDガイドライン』 https://future-architect.github.io/arch-guidelines/documents/forDiagrams/dfd_guidelines.html
- 著作権表示: Copyright 2026 by Future Corporation
- ライセンス: Creative Commons Attribution 4.0 International（CC BY 4.0） https://creativecommons.org/licenses/by/4.0/
- 参照した日: 2026年12月28日
- 保証: 元の資料は無保証で提供されている

このリポジトリのほかのファイルは MIT License だが、`dfd.md` のうち元の資料にもとづく部分には CC BY 4.0 が適用される。

元の資料から変えた点は次のとおり。

- 全体を要約し、このスキルの言い方で書き直した。元の資料の図は使っていない
- 記号を Mermaid の流れ図の形に置き換えた。ファイルは書類などの形ではなく旗の形、外部システムは矢羽根ではなく六角形、区切りは点線ではなく `subgraph` の枠にした
- 描くかどうかの条件と、要求仕様書と設計書のどの章に載せるかを足した
- 会議室予約システムの例を新しく描いた
- 設計の改善の節は、図に見える形と直し方の表にまとめた
