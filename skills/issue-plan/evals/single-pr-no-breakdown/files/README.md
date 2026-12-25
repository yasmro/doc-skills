# shop-admin

社内の商品管理の画面と API。商品の登録・一覧と、注文の登録を扱う。使うのは、商品部の担当者（10人ほど）。

## 構成

- `src/api/` … API（Express）
- `src/pages/` … 管理画面（React）
- `src/db/schema.sql` … テーブルの定義（SQLite）
- `src/lib/mailer.ts` … メールの送信

## セットアップ

```bash
npm install
npm run db:init
npm run dev
```

## テスト

```bash
npm test
```
