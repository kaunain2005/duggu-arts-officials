import Link from 'next/link';
import { MapPin, ArrowRight } from 'lucide-react';

// CustomerContent waits for Firebase auth before rendering protected children.
export const instant = false;

export default function AccountAddressesPage() {
  return (
    <section className="mx-auto max-w-3xl space-y-6">
      <header className="border-border bg-secondary rounded-3xl border p-6 sm:p-8">
        <p className="text-primary text-xs font-bold uppercase tracking-[0.18em]">
          Delivery details
        </p>
        <h1 className="text-foreground mt-2 font-serif text-3xl font-medium">Addresses</h1>
        <p className="text-muted-foreground mt-2 text-sm">
          Delivery information is collected for each order request.
        </p>
      </header>
      <div className="border-border bg-card rounded-3xl border p-8 text-center shadow-sm sm:p-12">
        <span className="bg-secondary text-primary mx-auto flex h-14 w-14 items-center justify-center rounded-2xl">
          <MapPin className="h-6 w-6" />
        </span>
        <h2 className="text-foreground mt-5 font-serif text-2xl">No saved addresses</h2>
        <p className="text-muted-foreground mx-auto mt-2 max-w-md text-sm leading-6">
          Add your delivery details during checkout. They’re attached to that order request; this
          account doesn’t keep a reusable address book yet.
        </p>
        <Link
          href="/products"
          className="bg-primary text-primary-foreground mt-6 inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold hover:brightness-95"
        >
          Shop the collection <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </section>
  );
}
