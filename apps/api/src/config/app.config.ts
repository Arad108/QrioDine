import { registerAs } from '@nestjs/config';

export default registerAs('app', () => ({
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: parseInt(process.env.PORT ?? '3103', 10),
  customerAppUrl: process.env.CUSTOMER_APP_URL ?? 'http://localhost:3100',
  restaurantAppUrl: process.env.RESTAURANT_APP_URL ?? 'http://localhost:3101',
  adminAppUrl: process.env.ADMIN_APP_URL ?? 'http://localhost:3102',
  /** Protects restaurants' Razorpay secrets in the database. Online payment needs it. */
  encryptionKey: process.env.ENCRYPTION_KEY,
  /** Real email is sent only when both are set. */
  resendApiKey: process.env.RESEND_API_KEY,
  emailFrom: process.env.EMAIL_FROM,
}));
