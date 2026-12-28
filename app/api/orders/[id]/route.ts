import 'server-only';

import { NextResponse } from 'next/server';
import { z } from 'zod';
import { adminDb } from '@/lib/db/firestore';
import { collections } from '@/lib/db/schemas';
import { requireAuth } from '@/lib/firebase/auth';

const orderIdSchema = z.string().regex(/^wa_[a-f0-9]{40}$/);

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    const parsedId = orderIdSchema.safeParse(id);
    if (!parsedId.success) return NextResponse.json({ error: 'Order not found.' }, { status: 404 });

    const snapshot = await adminDb.collection(collections.orders).doc(parsedId.data).get();
    const order = snapshot.data();
    if (!snapshot.exists || order?.userId !== user.uid) {
      return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      data: {
        id: snapshot.id,
        status: order.status,
        paymentStatus: order.paymentStatus,
        subtotal: order.subtotal,
        shipping: order.shipping,
        total: order.total,
        currency: order.currency,
        items: order.items,
        shippingAddress: order.shippingAddress,
        createdAt:
          typeof order.createdAt?.toDate === 'function'
            ? order.createdAt.toDate().toISOString()
            : null,
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'UNAUTHENTICATED') {
      return NextResponse.json({ error: 'Sign in to view this order.' }, { status: 401 });
    }
    console.error('Customer order detail failed:', error);
    return NextResponse.json({ error: 'Could not load this order.' }, { status: 500 });
  }
}
