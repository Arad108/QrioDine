import { BadGatewayException, Injectable, Logger } from '@nestjs/common';
import { ErrorCode } from '../../common/constants/error-codes';

export interface RazorpayCredentials {
  keyId: string;
  keySecret: string;
}

export interface RazorpayPayment {
  id: string;
  status: 'created' | 'authorized' | 'captured' | 'refunded' | 'failed';
  /** In paise. */
  amount: number;
  method?: string;
}

const API = 'https://api.razorpay.com/v1';
const TIMEOUT_MS = 10_000;

/** The few Razorpay calls we need, made with the restaurant's own account. */
@Injectable()
export class RazorpayClient {
  private readonly logger = new Logger(RazorpayClient.name);

  createOrder(
    credentials: RazorpayCredentials,
    order: { amount: number; currency: string; receipt: string },
  ): Promise<{ id: string }> {
    return this.call(credentials, 'POST', '/orders', { ...order, payment_capture: 1 });
  }

  async orderPayments(credentials: RazorpayCredentials, orderId: string): Promise<RazorpayPayment[]> {
    const path = `/orders/${encodeURIComponent(orderId)}/payments`;
    return (await this.call<{ items: RazorpayPayment[] }>(credentials, 'GET', path)).items;
  }

  capture(
    credentials: RazorpayCredentials,
    paymentId: string,
    body: { amount: number; currency: string },
  ): Promise<RazorpayPayment> {
    return this.call(credentials, 'POST', `/payments/${encodeURIComponent(paymentId)}/capture`, body);
  }

  refund(
    credentials: RazorpayCredentials,
    paymentId: string,
    amount: number,
  ): Promise<{ id: string }> {
    const path = `/payments/${encodeURIComponent(paymentId)}/refund`;
    return this.call(credentials, 'POST', path, { amount });
  }

  private async call<T>(
    { keyId, keySecret }: RazorpayCredentials,
    method: 'GET' | 'POST',
    path: string,
    body?: unknown,
  ): Promise<T> {
    let response: Response;
    try {
      response = await fetch(`${API}${path}`, {
        method,
        headers: {
          Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`,
          'Content-Type': 'application/json',
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      this.logger.warn(`Razorpay unreachable: ${(error as Error).message}`);
      throw this.unavailable();
    }
    if (!response.ok) {
      const failure = (await response.json().catch(() => null)) as {
        error?: { description?: string };
      } | null;
      this.logger.warn(`Razorpay ${response.status}: ${failure?.error?.description ?? 'no details'}`);
      throw this.unavailable();
    }
    return (await response.json()) as T;
  }

  private unavailable() {
    return new BadGatewayException({
      code: ErrorCode.EXTERNAL_SERVICE_ERROR,
      message: 'Online payment is not responding. Try again, or pay at the counter.',
    });
  }
}
