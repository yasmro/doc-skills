import { useEffect, useState } from 'react';

type Product = { id: number; sku: string; name: string; price: number; stock: number };

// 商品の一覧の画面。右上のボタンから、商品を 1件ずつ登録する画面へ移る
export function ProductList() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ rows: Product[]; total: number; pageSize: number } | null>(null);

  useEffect(() => {
    fetch(`/api/products?page=${page}`).then((r) => r.json()).then(setData);
  }, [page]);

  if (!data) return <p>読み込み中</p>;
  const pages = Math.ceil(data.total / data.pageSize);
  return (
    <main>
      <header>
        <h1>商品</h1>
        <a href="/products/new">商品を追加</a>
      </header>
      <table>
        <thead>
          <tr><th>SKU</th><th>名前</th><th>価格</th><th>在庫</th></tr>
        </thead>
        <tbody>
          {data.rows.map((p) => (
            <tr key={p.id}><td>{p.sku}</td><td>{p.name}</td><td>{p.price}</td><td>{p.stock}</td></tr>
          ))}
        </tbody>
      </table>
      <nav>
        <button disabled={page <= 1} onClick={() => setPage(page - 1)}>前へ</button>
        <span>{page} / {pages}</span>
        <button disabled={page >= pages} onClick={() => setPage(page + 1)}>次へ</button>
      </nav>
    </main>
  );
}
