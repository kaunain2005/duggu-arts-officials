import 'server-only';

import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/firebase/auth';
import { adminDb } from '@/lib/db/firestore';
import { collections } from '@/lib/db/schemas';
import { z } from 'zod';

const querySchema = z.object({
  cursor: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
}).strict();

export async function GET(request: NextRequest) {
  try {
    await requireAdmin();
    const { cursor, limit } = querySchema.parse(Object.fromEntries(request.nextUrl.searchParams));
    let query = adminDb.collection(collections.orders).orderBy('createdAt', 'desc').limit(limit + 1);
    if (cursor) {
      const cursorDoc = await adminDb.collection(collections.orders).doc(cursor).get();
      if (!cursorDoc.exists) return NextResponse.json({ error: 'Invalid order cursor.' }, { status: 400 });
      query = query.startAfter(cursorDoc);
    }
    const snapshot = await query.get();
    const docs = snapshot.docs;
    const hasMore = docs.length > limit;
    const visible = hasMore ? docs.slice(0, limit) : docs;
    return NextResponse.json({ success: true, data: visible.map((doc) => ({ id: doc.id, ...doc.data() })), hasMore, nextCursor: hasMore ? visible.at(-1)?.id ?? null : null });
  } catch (error) {
    if (error instanceof Error && error.message === 'UNAUTHENTICATED') return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    if (error instanceof Error && error.message === 'FORBIDDEN') return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Invalid order query.', details: error.issues.map((issue) => issue.message).join('; ') }, { status: 422 });
    console.error('Admin order list failed:', error);
    return NextResponse.json({ error: 'Could not load orders.' }, { status: 500 });
  }
}
