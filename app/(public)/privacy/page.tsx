import { InfoPage } from '@/components/storefront/InfoPage';

export const metadata = { title: 'Privacy Policy' };

export default function PrivacyPage() {
  return (
    <InfoPage
      eyebrow="Your details, treated with care"
      title="Privacy policy"
      intro="This page explains the account and order information used to run the Duggu Arts store."
    >
      <section>
        <h2>Information used by the store</h2>
        <p>
          When you create an account or place an order request, the store may process your name,
          email address, phone number, delivery address, account identifier, and the products and
          order details you selected. The store also uses session and cart information to provide
          sign-in and shopping features.
        </p>
      </section>
      <section>
        <h2>How information is used</h2>
        <ul>
          <li>To provide account access and customer support.</li>
          <li>To prepare, confirm, and fulfil order requests.</li>
          <li>To protect the store and its customers from misuse.</li>
          <li>To maintain order, payment-status, and delivery records.</li>
        </ul>
      </section>
      <section>
        <h2>Services involved</h2>
        <p>
          Account and store records are handled through Firebase services. Product images are
          managed through Cloudinary. When you choose to continue an order through WhatsApp, the
          order message and contact details you send are handled by WhatsApp under its own terms and
          privacy practices.
        </p>
      </section>
      <section>
        <h2>Access, retention, and security</h2>
        <p>
          Store account and order information is available to authorised store personnel who need it
          to operate the business. Information is retained for account support, order handling,
          security, and applicable record-keeping needs. The store uses access controls and secure
          service configurations, though no online service can promise absolute security.
        </p>
      </section>
      <section>
        <h2>Your choices and questions</h2>
        <p>
          You can ask the studio to review or correct account details, or ask a privacy question,
          using the contact route shown on the <a href="/contact">contact page</a>. Some order
          records may need to be retained for operational or legal reasons.
        </p>
      </section>
      <p className="border-border border-t pt-5 text-xs">
        Please review this policy against the store’s actual business practices and applicable
        privacy requirements before launch.
      </p>
    </InfoPage>
  );
}
