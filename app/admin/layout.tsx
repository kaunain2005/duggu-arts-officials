import AdminShell from '@/components/admin/AdminShell';
import StorefrontHeader from '@/components/storefront/StorefrontHeader';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <StorefrontHeader />
      <AdminShell>{children}</AdminShell>
    </>
  );
}
