import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import { Query } from 'firebase-admin/firestore';
import { z } from 'zod';
import { adminDb } from '@/lib/db/firestore';
import { collections } from '@/lib/db/schemas';
import { getPublicProduct } from '@/lib/db/public-products';
import { publicProductListQuerySchema } from '@/lib/validation/schemas';

export async function GET(request: NextRequest) {
  try {
    const queryValues = Object.fromEntries(request.nextUrl.searchParams);
    const filters = publicProductListQuerySchema.parse(queryValues);
    let categoryId = filters.categoryId;
    if (filters.categorySlug) {
      const categorySnap = await adminDb.collection(collections.categories)
        .where('slug', '==', filters.categorySlug)
        .where('isActive', '==', true)
        .limit(1)
        .get();
      if (categorySnap.empty) {
        return NextResponse.json({ success: true, data: [], nextCursor: null, hasMore: false });
      }
      categoryId = categorySnap.docs[0].id;
    }

    let query: Query = adminDb.collection(collections.products)
      .where('status', '==', 'published');
    if (categoryId) query = query.where('categoryId', '==', categoryId);
    if (filters.type) query = query.where('type', '==', filters.type);
    if (filters.isFeatured !== undefined) query = query.where('isFeatured', '==', filters.isFeatured);
    if (filters.minPrice !== undefined) query = query.where('basePrice', '>=', filters.minPrice);
    if (filters.maxPrice !== undefined) query = query.where('basePrice', '<=', filters.maxPrice);

    query = query.orderBy(filters.sortBy, filters.sortOrder).limit(filters.limit + 1);
    if (filters.cursor) {
      const cursorSnap = await adminDb.collection(collections.products).doc(filters.cursor).get();
      if (!cursorSnap.exists || cursorSnap.data()?.status !== 'published') {
        return NextResponse.json({ error: 'Invalid cursor' }, { status: 400 });
      }
      query = query.startAfter(cursorSnap);
    }

    const snap = await query.get();
    const hasMore = snap.docs.length > filters.limit;
    const pageDocs = hasMore ? snap.docs.slice(0, filters.limit) : snap.docs;
    const products: Array<Awaited<ReturnType<typeof getPublicProduct>>> = await Promise.all(
      pageDocs.map((doc) => getPublicProduct(doc.id, doc.data()))
    );
    return NextResponse.json({
      success: true,
      data: products.filter((product) => product !== null),
      nextCursor: hasMore ? pageDocs[pageDocs.length - 1]?.id ?? null : null,
      hasMore,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({
        error: 'Validation failed',
        details: error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; '),
      }, { status: 422 });
    }
    console.error('Public product list error:', error);
    return NextResponse.json({ error: 'Failed to fetch products' }, { status: 500 });
  }
}
