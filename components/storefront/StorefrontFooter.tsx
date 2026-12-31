import Link from 'next/link';
import { ArrowUpRight, Flower2 } from 'lucide-react';

export default function StorefrontFooter() {
  return (
    <footer className="border-border bg-card mt-auto border-t">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.5fr_1fr_1fr] lg:px-8 lg:py-16">
        <div className="max-w-sm">
          <Link href="/" className="group inline-flex items-center gap-2.5">
            <span className="bg-primary text-primary-foreground flex h-10 w-10 items-center justify-center rounded-2xl transition-transform duration-200 group-hover:-rotate-6 group-hover:scale-105">
              <Flower2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="text-foreground font-serif text-xl font-semibold">Duggu Arts</span>
          </Link>
          <p className="text-muted-foreground mt-4 text-sm leading-6">
            Little keepsakes, shaped by hand. Each flower is made slowly, with care, and meant to
            stay a little longer.
          </p>
          <p className="border-border text-muted-foreground mt-4 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium">
            <span className="bg-primary h-2 w-2 rounded-full" />
            Handmade in India
          </p>
        </div>
        <div>
          <h2 className="text-muted-foreground text-xs font-bold uppercase tracking-[0.18em]">
            Explore
          </h2>
          <div className="text-foreground mt-4 flex flex-col items-start gap-3 text-sm font-medium">
            <Link className="hover:text-primary transition-colors duration-200" href="/products">
              Shop the collection
            </Link>
            <Link className="hover:text-primary transition-colors duration-200" href="/account">
              Your account
            </Link>
            <Link className="hover:text-primary transition-colors duration-200" href="/cart">
              Shopping bag
            </Link>
          </div>
        </div>
        <div>
          <h2 className="text-muted-foreground text-xs font-bold uppercase tracking-[0.18em]">
            A little help
          </h2>
          <div className="text-foreground mt-4 flex flex-col items-start gap-3 text-sm font-medium">
            <Link className="hover:text-primary transition-colors duration-200" href="/contact">
              Contact & custom orders <ArrowUpRight className="ml-1 inline h-3.5 w-3.5" />
            </Link>
            <Link
              className="hover:text-primary transition-colors duration-200"
              href="/shipping-returns"
            >
              Shipping & returns
            </Link>
            <Link className="hover:text-primary transition-colors duration-200" href="/privacy">
              Privacy policy
            </Link>
            <Link className="hover:text-primary transition-colors duration-200" href="/terms">
              Terms & conditions
            </Link>
          </div>
        </div>
      </div>
      <div className="border-border border-t">
        <div className="text-muted-foreground mx-auto flex max-w-7xl flex-col gap-2 px-4 py-4 text-xs sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>©2027 Duggu Arts Official. Made with care.</p>
          <p>Small details, lasting joy.</p>
        </div>
      </div>
    </footer>
  );
}
