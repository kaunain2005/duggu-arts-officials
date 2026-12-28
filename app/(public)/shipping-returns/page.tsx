import { InfoPage } from '@/components/storefront/InfoPage';

export const metadata = { title: 'Shipping & Returns' };

export default function ShippingReturnsPage() {
  return (
    <InfoPage
      eyebrow="Delivery, made clear"
      title="Shipping & returns"
      intro="We’ll confirm the practical details with you before a handmade order is accepted."
    >
      <section>
        <h2>Making and delivery</h2>
        <p>
          Many pieces are handmade to order. Making time, delivery method, shipping charges, and the
          delivery estimate can vary by item and destination. The studio will confirm these details
          with you before confirming the order. Please check your delivery address and phone number
          before submitting a request.
        </p>
      </section>
      <section>
        <h2>Order changes and cancellations</h2>
        <p>
          Contact the studio as soon as possible if you need to change or cancel a request. Once
          work has begun or an item has shipped, options may depend on the item and its current
          stage. Any change will be confirmed with you directly.
        </p>
      </section>
      <section>
        <h2>Damaged, incorrect, or delayed orders</h2>
        <p>
          If your parcel arrives damaged or the item differs from what the studio confirmed, contact
          us promptly with your order reference and clear photos where possible. We’ll review the
          details and agree on an appropriate next step.
        </p>
      </section>
      <section>
        <h2>Returns and refunds</h2>
        <p>
          Because pieces may be made to order, return and refund options depend on the item and
          circumstances. Please discuss any concern with the studio before sending an item back.
          Nothing on this page limits rights that apply under local law.
        </p>
      </section>
    </InfoPage>
  );
}
