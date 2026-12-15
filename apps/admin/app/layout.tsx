import type { Metadata, Viewport } from 'next';
import { AdminApp } from '@/components/AdminApp';
import './globals.css';

export const metadata: Metadata = {
  title: 'QrioDine admin',
  icons: { icon: '/images/brand/qriodine-mark.png' },
};

export const viewport: Viewport = { themeColor: '#081620' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        <AdminApp>{children}</AdminApp>
      </body>
    </html>
  );
}
