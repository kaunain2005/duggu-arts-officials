import { InfoPage } from '@/components/storefront/InfoPage';

export const metadata = { title: 'Terms & Conditions' };

export default function TermsPage() {
  return (
    <InfoPage
      eyebrow="A few helpful details"
      title="Terms & conditions"
      intro="These terms describe how browsing and order requests work on the Duggu Arts store."
    >
      <section>
        <h2>Order requests and confirmation</h2>
        <p>
          Submitting checkout details creates a pending order request. Opening WhatsApp does not
          mean the order is accepted or paid. The studio will confirm item availability, final
          details, delivery arrangements, and payment instructions with you. An order is confirmed
          only after the studio communicates acceptance.
        </p>
      </section>
      <section>
        <h2>Products and handmade variation</h2>
        <p>
          Products are made by hand, so small variations in shape, colour, and finish can occur.
          Photos and descriptions are intended to represent the piece; the studio will discuss
          material differences that could meaningfully change a custom request.
        </p>
      </section>
      <section>
        <h2>Prices and availability</h2>
        <p>
          Prices and stock shown on the site may change. The store checks current product and stock
          information when an order request is submitted. If an item or price cannot be honoured,
          the studio will contact you before confirming the order.
        </p>
      </section>
      <section>
        <h2>Payment and order progress</h2>
        <p>
          Payment is not collected by this website. The studio will provide payment instructions
          separately and update payment status after verifying payment. An order is not marked paid
          just because a WhatsApp link was opened.
        </p>
      </section>
      <section>
        <h2>Changes and concerns</h2>
        <p>
          Contact the studio promptly about a change, cancellation, or product concern. Options may
          depend on whether a custom piece has entered production or an item has shipped. See{' '}
          <a href="/shipping-returns">Shipping & returns</a> for more information.
        </p>
      </section>
      <section>
        <h2>Site use and updates</h2>
        <p>
          Please use the site lawfully and provide accurate account and delivery information. The
          store may update product information and these terms as its services change. The version
          in effect when an order is confirmed will be discussed with you if it affects that order.
        </p>
      </section>
      <p className="border-border border-t pt-5 text-xs">
        Have a question? Visit the <a href="/contact">contact page</a> before placing your order.
      </p>
    </InfoPage>
  );
}
