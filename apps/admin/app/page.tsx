import type { Metadata } from 'next';
import './globals.css';
import { PortalApp } from '@/components/PortalApp';

export const metadata: Metadata = {
  title: 'Admin Login — QrioDine',
  description: 'Sign in to the QrioDine platform admin panel.',
};

export default function AdminLoginPage() {
  return (
    <PortalApp
      title="Admin panel"
      subtitle="Platform administration and restaurant oversight."
    />
  );
}
