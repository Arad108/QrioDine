import type { Metadata } from 'next';
import './globals.css';
import { PortalApp } from '@/components/PortalApp';

export const metadata: Metadata = {
  title: 'Restaurant Login — QrioDine',
  description: 'Sign in to the QrioDine restaurant operations panel.',
};

export default function RestaurantLoginPage() {
  return (
    <PortalApp
      title="Restaurant panel"
      subtitle="Manage menus, orders, and floor operations."
    />
  );
}
