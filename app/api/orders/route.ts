import 'server-only';

import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/firebase/auth';
import { adminDb } from '@/lib/db/firestore';
import { collections } from '@/lib/db/schemas';
import { createOrderSchema } from '@/lib/validation/schemas';
import { createOrderWithStockValidation } from '@/lib/db/transactions';
import { env } from '@/lib/constants/config';
import type { Order, OrderItem } from '@/lib/types';
import { z } from 'zod';

const customerOrderListSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

function toIsoDate(value: unknown): string | null {
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof value.toDate === 'function'
  ) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  return null;
}

export async function GET(request: Request) {
  try {
    const user = await requireAuth();
    const url = new URL(request.url);
    const { limit } = customerOrderListSchema.parse({
      limit: url.searchParams.get('limit') ?? undefined,
    });
    const snapshot = await adminDb
      .collection(collections.orders)
      .where('userId', '==', user.uid)
      .orderBy('createdAt', 'desc')
      .limit(limit)
      .get();

    const data = snapshot.docs
      .map((doc) => {
        const order = doc.data();
        return {
          id: doc.id,
          status: order.status,
          paymentStatus: order.paymentStatus,
          total: order.total,
          currency: order.currency,
          items: Array.isArray(order.items)
            ? order.items.map((item: Record<string, unknown>) => ({
                productName: item.productName,
                variantName: item.variantName,
                quantity: item.quantity,
              }))
            : [],
          createdAt: toIsoDate(order.createdAt),
        };
      })
      .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));

    return NextResponse.json({ success: true, data });
  } catch (error) {
    if (error instanceof Error && error.message === 'UNAUTHENTICATED') {
      return NextResponse.json({ error: 'Sign in to view your orders.' }, { status: 401 });
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Invalid order list request.' }, { status: 400 });
    }
    console.error('Customer order list failed:', error);
    return NextResponse.json({ error: 'Could not load your orders.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    const data = createOrderSchema.parse(await request.json());
    const whatsappNumber = getWhatsAppNumber();
    if (!whatsappNumber)
      return NextResponse.json(
        { error: 'WhatsApp ordering is currently unavailable.' },
        { status: 503 }
      );
    const orderId = `wa_${createHash('sha256').update(`${user.uid}:${data.idempotencyKey}`).digest('hex').slice(0, 40)}`;
    const existing = await adminDb.collection(collections.orders).doc(orderId).get();
    if (existing.exists) return makeWhatsAppResponse(existing.data() as Order, 200, whatsappNumber);

    const items: OrderItem[] = [];
    let subtotal = 0;
    for (const requested of data.items) {
      const productDoc = await adminDb
        .collection(collections.products)
        .doc(requested.productId)
        .get();
      if (!productDoc.exists)
        return NextResponse.json(
          { error: 'A product in your cart is no longer available.' },
          { status: 409 }
        );
      const product = productDoc.data();
      if (product?.status !== 'published')
        return NextResponse.json(
          { error: 'A product in your cart is no longer available.' },
          { status: 409 }
        );
      const variantDoc = await adminDb
        .collection(collections.products)
        .doc(requested.productId)
        .collection(collections.variants)
        .doc(requested.variantId)
        .get();
      if (!variantDoc.exists || variantDoc.data()?.isActive === false)
        return NextResponse.json(
          { error: 'A product option in your cart is no longer available.' },
          { status: 409 }
        );
      const variant = variantDoc.data();
      const unitPrice = typeof variant?.salePrice === 'number' ? variant.salePrice : variant?.price;
      if (typeof unitPrice !== 'number' || !Number.isSafeInteger(unitPrice) || unitPrice < 0) {
        return NextResponse.json(
          { error: 'A product price could not be verified.' },
          { status: 409 }
        );
      }
      const totalPrice = unitPrice * requested.quantity;
      if (!Number.isSafeInteger(totalPrice))
        return NextResponse.json({ error: 'Order total is too large.' }, { status: 422 });
      subtotal += totalPrice;
      const images = await adminDb
        .collection(collections.products)
        .doc(requested.productId)
        .collection(collections.images)
        .where('isPrimary', '==', true)
        .limit(1)
        .get();
      items.push({
        productId: requested.productId,
        productName: String(product.name),
        productSlug: String(product.slug),
        variantId: requested.variantId,
        variantName: String(variant?.name),
        quantity: requested.quantity,
        unitPrice,
        totalPrice,
        productType: product.type,
        ...(typeof variant?.leadTimeDays === 'number' && { leadTimeDays: variant.leadTimeDays }),
        images: images.docs
          .map((doc) => String(doc.data().url ?? doc.data().secureUrl))
          .filter((url) => url.startsWith('https://')),
      });
    }
    if (!Number.isSafeInteger(subtotal))
      return NextResponse.json({ error: 'Order total is too large.' }, { status: 422 });

    const address = data.shippingAddress;
    const snapshot = {
      fullName: address.fullName,
      phone: address.phone,
      addressLine1: address.addressLine1,
      ...(address.addressLine2 && { addressLine2: address.addressLine2 }),
      city: address.city,
      state: address.state,
      pincode: address.pincode,
      country: address.country,
    };
    const order: Omit<Order, 'createdAt' | 'updatedAt'> & {
      createdAt?: undefined;
      updatedAt?: undefined;
    } = {
      id: orderId,
      userId: user.uid,
      userEmail: user.email,
      userName: address.fullName,
      userPhone: address.phone,
      status: 'pending',
      paymentStatus: 'pending',
      paymentMethod: 'whatsapp_cod',
      items,
      shippingAddress: snapshot,
      subtotal,
      shipping: 0,
      discount: 0,
      tax: 0,
      total: subtotal,
      currency: 'INR',
      idempotencyKey: data.idempotencyKey,
    };
    await createOrderWithStockValidation(order);
    const storedOrder = await adminDb.collection(collections.orders).doc(orderId).get();
    if (!storedOrder.exists)
      return NextResponse.json(
        { error: 'Could not confirm the order was created.' },
        { status: 500 }
      );
    return makeWhatsAppResponse(storedOrder.data() as Order, 201, whatsappNumber);
  } catch (error) {
    if (error instanceof Error && error.message === 'UNAUTHENTICATED')
      return NextResponse.json({ error: 'Sign in to place an order.' }, { status: 401 });
    if (error instanceof z.ZodError)
      return NextResponse.json(
        {
          error: 'Please check your order details.',
          details: error.issues
            .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
            .join('; '),
        },
        { status: 422 }
      );
    if (error instanceof SyntaxError)
      return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
    if (
      error instanceof Error &&
      /Insufficient stock|Inventory not found|Variant not found/.test(error.message)
    )
      return NextResponse.json(
        { error: 'Stock changed while checking out. Please review your cart and try again.' },
        { status: 409 }
      );
    console.error('Order creation failed:', error);
    return NextResponse.json({ error: 'Could not create this order.' }, { status: 500 });
  }
}

function getWhatsAppNumber() {
  const digits = env.WHATSAPP_BUSINESS_NUMBER?.replace(/\D/g, '');
  return digits && /^\d{8,15}$/.test(digits) ? digits : null;
}

function makeWhatsAppResponse(order: Order, status: number, number: string) {
  const lines = order.items.map(
    (item) =>
      `• ${item.productName} (${item.variantName}) × ${item.quantity} — ₹${(item.totalPrice / 100).toFixed(2)}`
  );
  const message = [
    `Hello, I would like to place order ${order.id}.`,
    ...lines,
    `Total: ₹${(order.total / 100).toFixed(2)}`,
    `Name: ${order.userName}`,
    `Phone: ${order.userPhone}`,
    `Address: ${order.shippingAddress.addressLine1}, ${order.shippingAddress.city}, ${order.shippingAddress.state} ${order.shippingAddress.pincode}`,
  ].join('\n');
  return NextResponse.json(
    {
      success: true,
      data: {
        orderId: order.id,
        status: order.status,
        paymentStatus: order.paymentStatus,
        whatsappUrl: `https://wa.me/${number}?text=${encodeURIComponent(message)}`,
      },
    },
    { status }
  );
}
