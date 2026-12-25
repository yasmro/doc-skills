import express from 'express';
import { productsRouter } from './api/products';
import { ordersRouter } from './api/orders';

const app = express();
app.use(express.json({ limit: '100kb' }));
app.use('/api/products', productsRouter);
app.use('/api/orders', ordersRouter);

app.listen(3000);
