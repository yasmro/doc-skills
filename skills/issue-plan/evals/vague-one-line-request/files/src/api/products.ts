import { Router } from 'express';
import { db } from '../db';

export const productsRouter = Router();

const PAGE_SIZE = 20;

export type ProductInput = { sku: string; name: string; price: number; stock: number };

// 商品 1件の入力を調べる。誤りがあれば、項目ごとの文を返す
export function validateProduct(input: Partial<ProductInput>): string[] {
  const errors: string[] = [];
  if (!input.sku || !/^[A-Z0-9-]{3,20}$/.test(input.sku)) errors.push('sku は英大文字・数字・ハイフンの 3〜20字');
  if (!input.name || input.name.length > 100) errors.push('name は 1〜100字');
  if (!Number.isInteger(input.price) || (input.price as number) < 0) errors.push('price は 0 以上の整数');
  if (!Number.isInteger(input.stock) || (input.stock as number) < 0) errors.push('stock は 0 以上の整数');
  return errors;
}

// 商品の一覧。1ページ 20件
productsRouter.get('/', (req, res) => {
  const page = Math.max(1, Number(req.query.page ?? 1));
  const rows = db
    .prepare('SELECT * FROM products ORDER BY id DESC LIMIT ? OFFSET ?')
    .all(PAGE_SIZE, (page - 1) * PAGE_SIZE);
  const total = (db.prepare('SELECT COUNT(*) AS n FROM products').get() as { n: number }).n;
  res.json({ rows, total, pageSize: PAGE_SIZE });
});

// 商品を 1件登録する。sku が重なると 409 を返す
productsRouter.post('/', (req, res) => {
  const errors = validateProduct(req.body);
  if (errors.length) return res.status(400).json({ errors });
  const exists = db.prepare('SELECT id FROM products WHERE sku = ?').get(req.body.sku);
  if (exists) return res.status(409).json({ errors: ['同じ sku の商品がある'] });
  const info = db
    .prepare('INSERT INTO products (sku, name, price, stock) VALUES (?, ?, ?, ?)')
    .run(req.body.sku, req.body.name, req.body.price, req.body.stock);
  res.status(201).json({ id: info.lastInsertRowid });
});
