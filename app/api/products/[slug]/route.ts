import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getPublicProductBySlug } from '@/lib/db/public-products';
import { publicProductSlugSchema } from '@/lib/validation/schemas';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug: rawSlug } = await params;
    const slug = publicProductSlugSchema.parse(rawSlug);
    const product = await getPublicProductBySlug(slug);
    if (!product) return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    return NextResponse.json({ success: true, data: product });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Invalid product slug' }, { status: 400 });
    }
    console.error('Public product details error:', error);
    return NextResponse.json({ error: 'Failed to fetch product' }, { status: 500 });
  }
}
