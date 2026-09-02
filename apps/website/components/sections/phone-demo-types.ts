export type Screen = 'qr' | 'menu' | 'item' | 'cart' | 'order' | 'payment';

export const SCREENS: Record<Screen, { title: string; body: string }> = {
  qr: { title: 'Scan QR', body: 'Guest scans the table QR code to open the digital menu.' },
  menu: { title: 'Browse Menu', body: 'Categories, items, and live availability.' },
  item: { title: 'Customize Item', body: 'Modifiers and options before adding to cart.' },
  cart: { title: 'Cart', body: 'Review items, apply offers, and confirm order.' },
  order: { title: 'Order Placed', body: 'Order sent to kitchen. Real-time status for staff.' },
  payment: { title: 'Payment', body: 'Razorpay checkout or pay-at-restaurant — marketing simulation only.' },
};

export const FLOW: Screen[] = ['qr', 'menu', 'item', 'cart', 'order', 'payment'];
