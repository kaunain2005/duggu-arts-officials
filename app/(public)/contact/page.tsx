import Link from 'next/link';
import { InfoPage } from '@/components/storefront/InfoPage';

export const metadata = { title: 'Contact & Custom Orders' };

export default function ContactPage() {
  const contactEmail = process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim();
  return (
    <InfoPage
      eyebrow="We’re here to help"
      title="A note to the studio"
      intro="Questions about a piece, a delivery, or a custom idea? We’d love to hear what you have in mind."
    >
      <section>
        <h2>Get in touch</h2>
        {contactEmail ? (
          <p>
            Write to us at <a href={`mailto:${contactEmail}`}>{contactEmail}</a>. Please include
            your order reference if you’re asking about an existing order.
          </p>
        ) : (
          <p>
            Our public support email is being set up. For an order request, the checkout opens a
            WhatsApp conversation after you submit your delivery details. For a custom idea, browse
            the collection and include your request when you contact the studio.
          </p>
        )}
        <p className="mt-3">
          <Link href="/products">Browse the handmade collection</Link>
        </p>
      </section>
      <section>
        <h2>Custom pieces</h2>
        <p>
          Custom colours and gift ideas depend on materials and studio availability. We’ll confirm
          the design, price, and expected making time with you before accepting a custom order.
        </p>
      </section>
      <section>
        <h2>Existing orders</h2>
        <p>
          Order requests remain pending until the studio confirms them with you. Please keep your
          order reference and use the same conversation for updates.
        </p>
      </section>
    </InfoPage>
  );
}
