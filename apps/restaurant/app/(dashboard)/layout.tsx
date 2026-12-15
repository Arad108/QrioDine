import { RestaurantApp } from '@/components/RestaurantApp';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <RestaurantApp>{children}</RestaurantApp>;
}
