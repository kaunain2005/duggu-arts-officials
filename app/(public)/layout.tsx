import StorefrontHeader from '@/components/storefront/StorefrontHeader';
import StorefrontFooter from '@/components/storefront/StorefrontFooter';

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <StorefrontHeader />
      <div className="flex w-full flex-1 flex-col">{children}</div>
      <StorefrontFooter />
    </>
  );
}
