import type { Metadata } from 'next';
import HomeLanding from '@/components/storefront/HomeLanding';
import StorefrontHeader from '@/components/storefront/StorefrontHeader';
import StorefrontFooter from '@/components/storefront/StorefrontFooter';

export const metadata: Metadata = {
  title: 'Handmade Flowers & Little Keepsakes',
  description:
    'Discover the handmade flowers and thoughtful keepsakes from Duggu Arts Official, made slowly and meant to stay.',
};

export default function HomePage() {
  return (
    <>
      <StorefrontHeader />
      <div className="flex w-full flex-1 flex-col">
        <HomeLanding />
      </div>
      <StorefrontFooter />
    </>
  );
}
