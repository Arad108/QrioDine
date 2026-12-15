import { ApiError, checkPayment, startPayment } from './api';

interface RazorpayOptions {
  key: string;
  order_id: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  theme: { color: string };
  handler: () => void;
  modal: { ondismiss: () => void };
}
declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => { open: () => void };
  }
}

const SCRIPT = 'https://checkout.razorpay.com/v1/checkout.js';

function loadRazorpay(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove(); // so that trying again loads it again
      reject(new ApiError('NETWORK', 'Online payment did not open. Please try again or pay at the restaurant.'));
    };
    document.head.append(script);
  });
}

/**
 * Opens Razorpay and waits until the guest is finished. Whether the order is paid is decided
 * by our server, which asks Razorpay itself; what this page was told does not count.
 */
export async function payOnline(orderId: string, restaurantName: string): Promise<void> {
  const [payment] = await Promise.all([startPayment(orderId), loadRazorpay()]);
  const Razorpay = window.Razorpay!;
  await new Promise<void>((resolve) => {
    new Razorpay({
      key: payment.keyId,
      order_id: payment.gatewayOrderId,
      amount: payment.amount,
      currency: payment.currency,
      name: restaurantName,
      description: payment.orderNumber,
      theme: { color: '#00c2b8' },
      handler: resolve,
      modal: { ondismiss: resolve },
    }).open();
  });
  // Also after closing: the guest may have paid in their UPI app and then closed the window.
  await checkPayment(orderId);
}
