import 'server-only';
import { collections } from '@/lib/db/schemas';
import { adminDb } from '@/lib/db/firestore';

type ProductRecord = Record<string, unknown>;

export async function getPublicProductBySlug(slug: string) {
  const snap = await adminDb.collection(collections.products)
    .where('slug', '==', slug)
    .where('status', '==', 'published')
    .limit(1)
    .get();
  if (snap.empty) return null;
  return getPublicProduct(snap.docs[0].id, snap.docs[0].data());
}

export async function getPublicProduct(productId: string, data: ProductRecord) {
  if (data.status !== 'published') return null;
  const productRef = adminDb.collection(collections.products).doc(productId);
  const [variantsSnap, imagesSnap] = await Promise.all([
    productRef.collection(collections.variants)
      .where('isActive', '==', true)
      .orderBy('sortOrder', 'asc')
      .get(),
    productRef.collection(collections.images).orderBy('sortOrder', 'asc').get(),
  ]);

  const variants = variantsSnap.docs.map((doc) => {
    const variant = doc.data();
    const stock = typeof variant.stock === 'number' ? variant.stock : 0;
    const reservedStock = typeof variant.reservedStock === 'number' ? variant.reservedStock : 0;
    return {
      id: doc.id,
      name: variant.name,
      price: variant.price,
      ...(variant.salePrice !== undefined && { salePrice: variant.salePrice }),
      sortOrder: variant.sortOrder ?? 0,
      ...(variant.leadTimeDays !== undefined && { leadTimeDays: variant.leadTimeDays }),
      ...(data.type === 'tracked_inventory' && {
        availableStock: Math.max(0, stock - reservedStock),
      }),
    };
  });
  const activeVariantIds = new Set(variantsSnap.docs.map((doc) => doc.id));
  const imageRecords: Array<Record<string, unknown> & { id: string }> = imagesSnap.docs
    .map((doc) => ({ ...doc.data(), id: doc.id }));
  const images = imageRecords
    .filter((image) => {
      const imageUrl = typeof image.url === 'string' ? image.url : image.secureUrl;
      return typeof imageUrl === 'string' &&
        (!image.variantId || activeVariantIds.has(String(image.variantId)));
    })
    .map((image) => ({
      id: image.id,
      ...(typeof image.variantId === 'string' && { variantId: image.variantId }),
      url: typeof image.url === 'string' ? image.url : image.secureUrl,
      ...(typeof image.alt === 'string' && image.alt && { alt: image.alt }),
      isPrimary: image.isPrimary === true,
      sortOrder: image.sortOrder ?? 0,
      ...(typeof image.width === 'number' && { width: image.width }),
      ...(typeof image.height === 'number' && { height: image.height }),
      ...(typeof image.format === 'string' && image.format && { format: image.format }),
    }));

  return {
    id: productId,
    slug: data.slug,
    name: data.name,
    description: data.description,
    ...(typeof data.shortDescription === 'string' && { shortDescription: data.shortDescription }),
    categoryId: data.categoryId,
    categoryName: data.categoryName,
    type: data.type,
    basePrice: data.basePrice,
    ...(typeof data.salePrice === 'number' && { salePrice: data.salePrice }),
    tags: Array.isArray(data.tags) ? data.tags : [],
    isFeatured: data.isFeatured === true,
    ...(typeof data.seoTitle === 'string' && { seoTitle: data.seoTitle }),
    ...(typeof data.seoDescription === 'string' && { seoDescription: data.seoDescription }),
    variants,
    images,
  };
}
