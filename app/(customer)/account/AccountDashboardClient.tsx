//app/(customer)/account/AccountDashboardClient.tsx
'use client';
export const instant = false;
import { useAuth } from '@/hooks/useAuth';
import Link from 'next/link';
import { Package, Heart, User, MapPin, Truck, Clock, CheckCircle, AlertCircle } from 'lucide-react';
import { formatPrice } from '@/lib/utils/formatting';

export default function AccountDashboardClient() {
  const { profile, user } = useAuth();

  const stats = [
    {
      name: 'Total Orders',
      value: '0',
      icon: Package,
      href: '/account/orders',
      color: 'text-primary',
      bg: 'bg-primary/10',
    },
    {
      name: 'Wishlist Items',
      value: '0',
      icon: Heart,
      href: '/account/wishlist',
      color: 'text-primary',
      bg: 'bg-secondary',
    },
    {
      name: 'Saved Addresses',
      value: '0',
      icon: MapPin,
      href: '/account/addresses',
      color: 'text-accent-foreground',
      bg: 'bg-accent',
    },
    {
      name: 'Pending Orders',
      value: '0',
      icon: Clock,
      href: '/account/orders',
      color: 'text-brand-honey',
      bg: 'bg-brand-honey/10',
    },
  ];

  interface Order {
    id: string;
    date: string;
    status: 'delivered' | 'shipped' | 'confirmed' | 'pending' | 'cancelled';
    total: number;
  }

  const recentOrders: Order[] = [
    // Mock data - replace with real data from API
  ];

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 sm:space-y-8">
      {/* Welcome Section */}
      <div className="border-primary/20 from-primary/10 to-secondary relative isolate overflow-hidden rounded-[28px] border bg-gradient-to-br p-6 shadow-sm sm:p-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-foreground font-serif text-3xl font-medium tracking-tight sm:text-4xl">
              Welcome back, {profile?.displayName || user?.displayName || 'User'}!
            </h1>
            <p className="text-muted-foreground mt-1">
              Here&apos;s what&apos;s happening with your account.
            </p>
          </div>
          <div className="flex gap-3">
            <Link
              href="/account/orders"
              className="bg-primary text-primary-foreground hover:bg-primary/90 inline-flex min-h-11 items-center justify-center rounded-full px-5 text-sm font-semibold transition-colors"
            >
              View Orders
            </Link>
            <Link
              href="/products"
              className="border-border bg-card hover:bg-muted inline-flex min-h-11 items-center justify-center rounded-full border px-5 text-sm font-semibold transition-colors"
            >
              Continue Shopping
            </Link>
          </div>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {stats.map((stat) => (
          <Link key={stat.name} href={stat.href} className="block">
            <div className="bg-card border-border hover:border-primary/40 rounded-[22px] border p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md sm:p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-muted-foreground text-sm">{stat.name}</p>
                  <p className="text-foreground mt-1 text-2xl font-bold">{stat.value}</p>
                </div>
                <div className={cn(stat.bg, 'rounded-lg p-3')}>
                  <stat.icon className={cn(stat.color, 'h-6 w-6')} />
                </div>
              </div>
            </div>
          </Link>
        ))}
      </div>

      {/* Recent Orders Section */}
      <div>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-foreground font-serif text-2xl font-medium">Recent orders</h2>
          <Link href="/account/orders" className="text-primary text-sm hover:underline">
            View all orders
          </Link>
        </div>
        <div className="bg-card border-border overflow-hidden rounded-[24px] border shadow-sm">
          {recentOrders.length === 0 ? (
            <div className="p-8 text-center">
              <Package className="text-muted-foreground/50 mx-auto mb-4 h-12 w-12" />
              <h3 className="text-foreground mb-2 font-serif text-xl font-medium">No orders yet</h3>
              <p className="text-muted-foreground mb-4">Start shopping to see your orders here.</p>
              <Link
                href="/products"
                className="bg-primary text-primary-foreground hover:bg-primary/90 inline-flex items-center gap-2 rounded-lg px-4 py-2 font-medium transition-colors"
              >
                <Truck className="h-4 w-4" />
                Start Shopping
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-muted/50">
                  <tr className="text-muted-foreground text-left text-sm">
                    <th className="p-4 font-medium">Order</th>
                    <th className="p-4 font-medium">Date</th>
                    <th className="p-4 font-medium">Status</th>
                    <th className="p-4 font-medium">Total</th>
                    <th className="p-4 font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-border divide-y">
                  {recentOrders.map((order) => (
                    <tr key={order.id} className="hover:bg-muted/50">
                      <td className="p-4">
                        <span className="text-foreground font-mono text-sm">{order.id}</span>
                      </td>
                      <td className="text-muted-foreground p-4 text-sm">{order.date}</td>
                      <td className="p-4">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium',
                            order.status === 'delivered' && 'bg-accent text-accent-foreground',
                            order.status === 'shipped' && 'bg-primary/10 text-primary',
                            order.status === 'confirmed' && 'bg-brand-honey/10 text-foreground',
                            order.status === 'pending' && 'bg-muted text-muted-foreground',
                            order.status === 'cancelled' && 'bg-destructive/10 text-destructive'
                          )}
                        >
                          {order.status === 'delivered' && <CheckCircle className="h-3 w-3" />}
                          {order.status === 'shipped' && <Truck className="h-3 w-3" />}
                          {order.status === 'confirmed' && <Clock className="h-3 w-3" />}
                          {order.status === 'pending' && <Clock className="h-3 w-3" />}
                          {order.status === 'cancelled' && <AlertCircle className="h-3 w-3" />}
                          {order.status.charAt(0).toUpperCase() + order.status.slice(1)}
                        </span>
                      </td>
                      <td className="text-foreground p-4 text-sm font-medium">
                        {formatPrice(order.total)}
                      </td>
                      <td className="p-4">
                        <Link
                          href={`/account/orders/${order.id}`}
                          className="text-primary text-sm hover:underline"
                        >
                          View details
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Link
          href="/account/profile"
          className="bg-card border-border hover:border-primary/40 group rounded-[22px] border p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
        >
          <div className={cn('rounded-lg p-3', 'bg-primary/10')}>
            <User className={cn('text-primary', 'h-6 w-6')} />
          </div>
          <h3 className="text-foreground group-hover:text-primary mt-3 font-medium transition-colors">
            Edit Profile
          </h3>
          <p className="text-muted-foreground mt-1 text-sm">Update your personal information</p>
        </Link>
        <Link
          href="/account/addresses"
          className="bg-card border-border hover:border-primary/40 group rounded-[22px] border p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
        >
          <div className={cn('rounded-lg p-3', 'bg-accent')}>
            <MapPin className={cn('text-accent-foreground', 'h-6 w-6')} />
          </div>
          <h3 className="text-foreground group-hover:text-primary mt-3 font-medium transition-colors">
            Manage Addresses
          </h3>
          <p className="text-muted-foreground mt-1 text-sm">Add or edit delivery addresses</p>
        </Link>
        <Link
          href="/account/wishlist"
          className="bg-card border-border hover:border-primary/40 group rounded-[22px] border p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
        >
          <div className={cn('rounded-lg p-3', 'bg-secondary')}>
            <Heart className={cn('text-primary', 'h-6 w-6')} />
          </div>
          <h3 className="text-foreground group-hover:text-primary mt-3 font-medium transition-colors">
            My Wishlist
          </h3>
          <p className="text-muted-foreground mt-1 text-sm">View saved items</p>
        </Link>
        <Link
          href="/account/orders"
          className="bg-card border-border hover:border-primary/40 group rounded-[22px] border p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
        >
          <div className={cn('rounded-lg p-3', 'bg-brand-sage/10')}>
            <Package className={cn('text-brand-sage', 'h-6 w-6')} />
          </div>
          <h3 className="text-foreground group-hover:text-primary mt-3 font-medium transition-colors">
            Order History
          </h3>
          <p className="text-muted-foreground mt-1 text-sm">Track and manage orders</p>
        </Link>
      </div>
    </div>
  );
}

function cn(...classes: (string | boolean | undefined)[]) {
  return classes.filter(Boolean).join(' ');
}
