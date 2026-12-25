import { useState } from 'react';

// 商品を 1件登録する画面。API が返した誤りを、入力欄の上に並べる
export function ProductForm() {
  const [form, setForm] = useState({ sku: '', name: '', price: 0, stock: 0 });
  const [errors, setErrors] = useState<string[]>([]);

  async function submit() {
    const res = await fetch('/api/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    if (res.ok) location.href = '/products';
    else setErrors((await res.json()).errors);
  }

  return (
    <main>
      <h1>商品を追加</h1>
      {errors.length > 0 && <ul>{errors.map((e) => <li key={e}>{e}</li>)}</ul>}
      <label>SKU <input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} /></label>
      <label>名前 <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
      <label>価格 <input type="number" value={form.price} onChange={(e) => setForm({ ...form, price: Number(e.target.value) })} /></label>
      <label>在庫 <input type="number" value={form.stock} onChange={(e) => setForm({ ...form, stock: Number(e.target.value) })} /></label>
      <button onClick={submit}>登録する</button>
    </main>
  );
}
