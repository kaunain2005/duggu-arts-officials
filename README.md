# Duggu Arts Official

Developer guide for the Duggu Arts Official handmade flowers and crafts shop. The app uses Next.js App Router, React, TypeScript, Firebase Authentication, Cloud Firestore, Firebase Admin SDK, and Cloudinary.

## What the application does

- Publishes a customer catalogue with product detail and variant selection.
- Keeps the customer cart in browser `localStorage`.
- Requires a signed-in customer to submit checkout details. The server recalculates prices and checks inventory before creating an order.
- Opens WhatsApp with a prefilled order request. The customer must send the message; opening WhatsApp does not confirm the order or payment.
- Provides admin product, category, variant, image, and order management screens.
- Lets admins track order progress separately from payment (`Unpaid` / `Paid`).
- Uses server-side Cloudinary uploads and Firestore cleanup jobs for managed images.

## Requirements

- Node.js supported by the installed Next.js version
- npm
- A Firebase project with Authentication and Cloud Firestore enabled
- A Cloudinary account for product image uploads
- A WhatsApp Business phone number in international format for checkout handoff

## Local setup

1. Install dependencies:

   ```bash
   npm ci
   ```

2. Copy `.env.example` to `.env.local` and fill in the values for your development Firebase and Cloudinary projects. Keep `.env.local` private and out of version control.

   PowerShell:

   ```powershell
   Copy-Item .env.example .env.local
   ```

   macOS/Linux:

   ```bash
   cp .env.example .env.local
   ```

3. In Firebase Console, enable the Authentication providers used by the app, create the Firestore database, and configure a Firebase Admin service account. Use development credentials and data for local work.

4. Add the Cloudinary cloud name, API key, and API secret to the server variables. The API secret is only used by server code.

5. Replace the placeholder `WHATSAPP_BUSINESS_NUMBER` with the store's actual number, including its country calling code. Use digits with an optional leading `+`, with no spaces or dashes (for example, `+919876543210`). This is a server-only variable. The current WhatsApp flow uses a `wa.me` link, so it does not need a Meta WhatsApp Cloud API token.

6. Start the development server:

   ```bash
   npm run dev
   ```

7. Open <http://localhost:3000>.

### Environment variables

Use `.env.example` as the source of variable names. The environment validator is in `lib/constants/config.ts`.

**Firebase client settings** (public Firebase web app configuration):

- `NEXT_PUBLIC_FIREBASE_API_KEY`
- `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
- `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
- `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
- `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
- `NEXT_PUBLIC_FIREBASE_APP_ID`
- `NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID` (optional)

**Server settings:**

- `FIREBASE_ADMIN_PROJECT_ID`
- `FIREBASE_ADMIN_CLIENT_EMAIL`
- `FIREBASE_ADMIN_PRIVATE_KEY`
- `FIREBASE_SESSION_COOKIE_NAME` (defaults to `session`)
- `FIREBASE_SESSION_COOKIE_MAX_AGE` (defaults to seven days)
- `CLOUDINARY_CLOUD_NAME`
- `CLOUDINARY_API_KEY`
- `CLOUDINARY_API_SECRET`
- `WHATSAPP_BUSINESS_NUMBER`
- `INITIAL_ADMIN_EMAIL`

`NEXT_PUBLIC_APP_URL` and `NEXT_PUBLIC_APP_NAME` configure the public app URL and name. Do not add private values with a `NEXT_PUBLIC_` prefix.

## First admin setup

After configuring Firebase Admin credentials and `INITIAL_ADMIN_EMAIL`, run:

```bash
npm run setup:admin
```

This script initializes the first admin account and seeds default settings and categories in the Firebase project selected by the environment. Run it only when you intend to write to that project. Then sign in with the configured admin account and open <http://localhost:3000/admin>.

## Main routes

| Route                       | Purpose                                                     |
| --------------------------- | ----------------------------------------------------------- |
| `/`                         | Store landing page                                          |
| `/products`                 | Published product catalogue                                 |
| `/products/[slug]`          | Product details and variant selection                       |
| `/cart`                     | Browser-persisted cart                                      |
| `/checkout`                 | Delivery form, pending order creation, and WhatsApp handoff |
| `/login`, `/register`       | Customer authentication                                     |
| `/account`                  | Customer account dashboard                                  |
| `/admin`                    | Admin dashboard navigation                                  |
| `/admin/products`           | Product list and search/filter controls                     |
| `/admin/products/new`       | Create a product                                            |
| `/admin/products/[id]/edit` | Edit product details, variants, inventory, and images       |
| `/admin/categories`         | Category management                                         |
| `/admin/orders`             | Order progress and payment management                       |

## API overview

- `GET /api/products` and `GET /api/products/[slug]` serve public published catalogue data.
- `POST /api/orders` requires a signed-in customer. It validates the request, recalculates prices from Firestore, checks/reserves tracked stock, and creates an idempotent pending/unpaid order. It responds with the WhatsApp URL for the client to open.
- `/api/admin/products`, `/api/admin/categories`, and their nested routes provide admin catalogue operations.
- `/api/admin/orders` lists orders. `PATCH /api/admin/orders/[id]` changes progress or payment independently.
- `/api/upload/signed-url` handles restricted image uploads on the server.

Admin pages also guard access server-side. `proxy.ts` checks session presence on protected routes and rejects cross-origin API mutations; it is not a replacement for each route's authorization check.

## Order and payment behavior

Checkout starts an order as **Pending** and **Unpaid**, then redirects to WhatsApp with the order summary. The WhatsApp message is a draft until the customer sends it. The app does not infer confirmation or payment from opening the link.

In the admin orders screen, **Pending**, **In progress**, **Done**, and **Cancelled** represent fulfillment progress. **Unpaid** and **Paid** are separate payment values. Moving an order into progress or cancelling it uses existing server-side Firestore inventory transitions. Pending tracked-inventory orders hold a reservation until the order is advanced or cancelled; automatic expiry for abandoned orders is not currently implemented.

## Project layout

```text
app/                 App Router pages and route handlers
  (public)/          Store catalogue, cart, checkout, and auth pages
  (customer)/        Customer account area
  admin/             Admin pages
  api/               Public, auth, and admin API routes
contexts/            Auth and cart React providers
hooks/               Client hooks
lib/cloudinary/      Cloudinary server/client helpers and folder rules
lib/db/              Firestore schemas, queries, and transactions
lib/firebase/        Firebase client/admin initialization and auth claims
lib/validation/      Zod input schemas and validation helpers
tests/               Phase 4 route and Firestore integration tests
```

## Development commands

```bash
npm run dev           # Start Next.js in development mode
npm run type-check    # Run TypeScript without emitting files
npm run lint          # Run ESLint
npm run test:phase4   # Run the Phase 4 unit/integration suite
npm run build         # Build for production
npm run start         # Start the production build
```

The integration suite uses in-memory Firestore and mocked external services, including a fake WhatsApp number. It does not send WhatsApp messages or use production Firebase/Cloudinary data. Run `npm run type-check`, `npm run test:phase4`, and `npm run lint` before submitting changes.

## Implementation notes

- Prefer Server Components. Add `'use client'` only for interactive UI.
- Validate API input with Zod and enforce authorization in every server route.
- Keep Firebase Admin SDK imports in server-only code.
- Keep Cloudinary secrets on the server; validate file type and size before upload.
- Prices and inventory from the browser are display hints only. Order totals and tracked stock are checked server-side.
- Do not mark an order paid because a WhatsApp link opened. Payment is an explicit admin update.
- Firestore rules are deny-by-default for direct writes that must go through server transactions. Keep server authorization checks even when rules also protect the data.
