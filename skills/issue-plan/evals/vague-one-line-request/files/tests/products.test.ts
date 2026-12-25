import { describe, expect, it } from 'vitest';
import { validateProduct } from '../src/api/products';

describe('validateProduct', () => {
  it('正しい入力は誤りなし', () => {
    expect(validateProduct({ sku: 'ABC-001', name: 'りんご', price: 120, stock: 10 })).toEqual([]);
  });
  it('sku の形が違うと誤り', () => {
    expect(validateProduct({ sku: 'abc', name: 'りんご', price: 120, stock: 10 })).toHaveLength(1);
  });
  it('価格が負だと誤り', () => {
    expect(validateProduct({ sku: 'ABC-001', name: 'りんご', price: -1, stock: 10 })).toHaveLength(1);
  });
});
