import 'server-only';

import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/firebase/auth';
import { adminDb, serverTimestamp } from '@/lib/db/firestore';
import { collections } from '@/lib/db/schemas';
import { updateOrderStatus } from '@/lib/db/transactions';
import { z } from 'zod';

const updateSchema = z.object({
  progress: z.enum(['pending', 'in_progress', 'done', 'cancelled']).optional(),
  paymentStatus: z.enum(['pending', 'paid']).optional(),
  note: z.string().trim().max(500).optional(),
}).strict().refine((data) => data.progress !== undefined || data.paymentStatus !== undefined, { message: 'Choose an order or payment status to update.' });

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireAdmin();
    const { id } = await params;
    if (!id || id.includes('/')) return NextResponse.json({ error: 'Invalid order ID.' }, { status: 400 });
    const data = updateSchema.parse(await request.json());
    const orderRef = adminDb.collection(collections.orders).doc(id);
    const existing = await orderRef.get();
    if (!existing.exists) return NextResponse.json({ error: 'Order not found.' }, { status: 404 });

    if (data.progress) {
      const currentOrder = (await orderRef.get()).data();
      const current = currentOrder?.status;
      const isPending = current === 'pending' || current === 'awaiting_confirmation';
      const isInProgress = current === 'confirmed' || current === 'preparing' || current === 'ready_to_ship' || current === 'shipped';
      const transitions: string[] = [];
      if (data.progress === 'cancelled') {
        if (current !== 'cancelled' && current !== 'delivered' && current !== 'refunded') transitions.push('cancelled');
        else if (current !== 'cancelled') throw new Error('Completed orders cannot be cancelled.');
      } else if (data.progress === 'pending') {
        if (!isPending) throw new Error('Order progress cannot move backwards.');
      } else if (data.progress === 'in_progress') {
        if (isPending) {
          if (current === 'pending') transitions.push('awaiting_confirmation');
          transitions.push('confirmed', 'preparing');
        } else if (current === 'confirmed') transitions.push('preparing');
        else if (!isInProgress) throw new Error('Order progress cannot move backwards.');
      } else if (data.progress === 'done') {
        if (current === 'cancelled' || current === 'refunded') throw new Error('Cancelled orders cannot be marked done.');
        if (current === 'delivered') {
          // Already complete.
        } else {
          if (current === 'pending') transitions.push('awaiting_confirmation');
          if (current === 'pending' || current === 'awaiting_confirmation') transitions.push('confirmed');
          if (current === 'pending' || current === 'awaiting_confirmation' || current === 'confirmed') transitions.push('preparing');
          if (current !== 'shipped') transitions.push('ready_to_ship', 'shipped');
          transitions.push('delivered');
        }
      }
      for (const status of transitions) {
        await updateOrderStatus(id, status as 'awaiting_confirmation' | 'confirmed' | 'preparing' | 'ready_to_ship' | 'shipped' | 'delivered' | 'cancelled', admin.uid, 'admin', data.note);
      }
    }
    if (data.paymentStatus) {
      await adminDb.runTransaction(async (transaction) => {
        const current = await transaction.get(orderRef);
        if (!current.exists) throw new Error('Order not found');
        transaction.update(orderRef, { paymentStatus: data.paymentStatus, updatedAt: serverTimestamp() });
      });
    }
    const updated = await orderRef.get();
    return NextResponse.json({ success: true, data: { id: updated.id, ...updated.data() } });
  } catch (error) {
    if (error instanceof Error && error.message === 'UNAUTHENTICATED') return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    if (error instanceof Error && error.message === 'FORBIDDEN') return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
    if (error instanceof SyntaxError) return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Invalid order update.', details: error.issues.map((issue) => issue.message).join('; ') }, { status: 422 });
    if (error instanceof Error && /Order .* not found/.test(error.message)) return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
    if (error instanceof Error && error.message.startsWith('Invalid status transition')) return NextResponse.json({ error: error.message }, { status: 409 });
    if (error instanceof Error && error.message === 'Order progress cannot move backwards.') return NextResponse.json({ error: error.message }, { status: 409 });
    console.error('Admin order update failed:', error);
    return NextResponse.json({ error: 'Could not update this order.' }, { status: 500 });
  }
}
