import { Router } from 'express';
import { db } from '../db';
import { sendOrderConfirmed } from '../lib/mailer';

export const ordersRouter = Router();

// 注文を登録し、在庫を減らす。在庫が足りないと 409 を返す
ordersRouter.post('/', async (req, res) => {
  const { productId, quantity, customerEmail } = req.body;
  const place = db.transaction(() => {
    const product = db.prepare('SELECT id, name, stock FROM products WHERE id = ?').get(productId) as
      | { id: number; name: string; stock: number }
      | undefined;
    if (!product) return { status: 404 as const };
    if (product.stock < quantity) return { status: 409 as const };
    db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?').run(quantity, productId);
    const info = db
      .prepare('INSERT INTO orders (product_id, quantity, customer_email) VALUES (?, ?, ?)')
      .run(productId, quantity, customerEmail);
    return { status: 201 as const, id: info.lastInsertRowid, name: product.name };
  });
  const result = place();
  if (result.status !== 201) return res.status(result.status).end();
  await sendOrderConfirmed(customerEmail, result.name, quantity);
  res.status(201).json({ id: result.id });
});
