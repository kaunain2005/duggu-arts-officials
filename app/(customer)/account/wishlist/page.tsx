import Link from 'next/link';
import { Heart, ArrowRight } from 'lucide-react';

// CustomerContent waits for Firebase auth before rendering protected children.
export const instant = false;

export default function AccountWishlistPage() {
  return (
    <section className="mx-auto max-w-3xl space-y-6">
      <header className="border-border bg-secondary rounded-3xl border p-6 sm:p-8">
        <p className="text-primary text-xs font-bold uppercase tracking-[0.18em]">
          Pieces to remember
        </p>
        <h1 className="text-foreground mt-2 font-serif text-3xl font-medium">Wishlist</h1>
        <p className="text-muted-foreground mt-2 text-sm">
          A little place for the flowers you love.
        </p>
      </header>
      <div className="border-border bg-card rounded-3xl border p-8 text-center shadow-sm sm:p-12">
        <span className="bg-secondary text-primary mx-auto flex h-14 w-14 items-center justify-center rounded-2xl">
          <Heart className="h-6 w-6" />
        </span>
        <h2 className="text-foreground mt-5 font-serif text-2xl">Your wishlist is empty</h2>
        <p className="text-muted-foreground mx-auto mt-2 max-w-md text-sm leading-6">
          Wishlist saving isn’t available yet. You can still browse the handmade collection and add
          a favourite directly to your cart.
        </p>
        <Link
          href="/products"
          className="bg-primary text-primary-foreground mt-6 inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold hover:brightness-95"
        >
          Explore the collection <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </section>
  );
}
