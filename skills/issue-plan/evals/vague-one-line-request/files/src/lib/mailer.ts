import nodemailer from 'nodemailer';

const transport = nodemailer.createTransport({ host: process.env.SMTP_HOST ?? 'localhost', port: 1025 });

// 注文の確定メールを、注文した人に送る
export async function sendOrderConfirmed(to: string, productName: string, quantity: number) {
  await transport.sendMail({
    from: 'shop@example.com',
    to,
    subject: 'ご注文を承りました',
    text: `${productName} を ${quantity}点、承りました。`,
  });
}
