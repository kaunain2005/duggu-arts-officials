import "server-only";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  CollectionReference,
  DocumentReference,
  DocumentSnapshot,
  Query,
  FieldValue,
  Timestamp,
  WriteBatch,
  WithFieldValue,
  DocumentData,
  WhereFilterOp,
  Transaction,
} from "firebase-admin/firestore";
import { collections, getInventoryDocId, type CloudinaryCleanupJob, type CollectionName } from "./schemas";
import { Category, Product, ProductVariant, ProductImage } from "@/lib/types";
import { generateSlugFromName } from "@/lib/cloudinary/folders";
import { deleteImage } from "@/lib/cloudinary/server";

export const adminDb = getAdminDb();

export function getCollection<T extends DocumentData>(name: string): CollectionReference<T> {
  return adminDb.collection(name) as CollectionReference<T>;
}

export function getCollectionRef(name: CollectionName): CollectionReference {
  return adminDb.collection(name);
}

export function getDocRef<T extends DocumentData>(collectionName: string, id: string): DocumentReference<T> {
  return adminDb.collection(collectionName).doc(id) as DocumentReference<T>;
}

export function getDocRefByCollection<T extends DocumentData>(collectionName: CollectionName, id: string): DocumentReference<T> {
  return adminDb.collection(collectionName).doc(id) as DocumentReference<T>;
}

export async function getDoc<T extends DocumentData>(collectionName: string, id: string): Promise<T | null> {
  const snap = await adminDb.collection(collectionName).doc(id).get();
  return snap.exists ? (snap.data() as T) : null;
}

export async function getDocSnapshot<T extends DocumentData>(
  collectionName: string,
  id: string
): Promise<DocumentSnapshot<T> | null> {
  const snap = await adminDb.collection(collectionName).doc(id).get();
  return snap.exists ? (snap as DocumentSnapshot<T>) : null;
}

export async function setDoc<T extends DocumentData>(
  collectionName: string,
  id: string,
  data: WithFieldValue<T>,
  merge = false
): Promise<void> {
  await adminDb.collection(collectionName).doc(id).set(data, { merge });
}

export async function updateDoc<T extends DocumentData>(
  collectionName: string,
  id: string,
  data: Partial<WithFieldValue<T>>
): Promise<void> {
  await adminDb.collection(collectionName).doc(id).update(data as Record<string, unknown>);
}

export async function deleteDoc(collectionName: string, id: string): Promise<void> {
  await adminDb.collection(collectionName).doc(id).delete();
}

export async function addDoc<T extends DocumentData>(
  collectionName: string,
  data: Omit<WithFieldValue<T>, "id"> & { id?: string }
): Promise<string> {
  const docRef = adminDb.collection(collectionName).doc();
  const id = data.id || docRef.id;
  await docRef.set({ ...data, id } as WithFieldValue<T>);
  return id;
}

export async function queryCollection<T extends DocumentData>(
  collectionName: string,
  ...constraints: Array<
    | { field: string; operator: "<" | "<=" | "==" | ">=" | ">" | "array-contains" | "in" | "not-in" | "array-contains-any"; value: unknown }
  >
): Promise<T[]> {
  let query: Query = adminDb.collection(collectionName);
  for (const constraint of constraints) {
    query = query.where(constraint.field, constraint.operator, constraint.value);
  }
  const snap = await query.get();
  return snap.docs.map((doc) => doc.data() as T);
}

export async function queryCollectionWithPagination<T extends DocumentData>(
  collectionName: string,
  page: number,
  limit: number,
  orderByField: string = "createdAt",
  orderDirection: "asc" | "desc" = "desc",
  ...constraints: Array<{ field: string; operator: string; value: unknown }>
): Promise<{ data: T[]; total: number; page: number; totalPages: number }> {
  let query: Query = adminDb.collection(collectionName);
  for (const constraint of constraints) {
    query = query.where(constraint.field, constraint.operator as WhereFilterOp, constraint.value);
  }

  const totalSnap = await query.count().get();
  const total = totalSnap.data().count;

  query = query.orderBy(orderByField, orderDirection).limit(limit).offset((page - 1) * limit);
  const snap = await query.get();
  const data = snap.docs.map((doc) => doc.data() as T);

  return {
    data,
    total,
    page,
    totalPages: Math.ceil(total / limit),
  };
}

export async function runTransaction<T>(
  updateFn: (transaction: FirebaseFirestore.Transaction) => Promise<T>
): Promise<T> {
  return adminDb.runTransaction(updateFn);
}

export async function writeBatch(operations: Array<{
  type: "set" | "update" | "delete";
  collection: string;
  id: string;
  data: Record<string, unknown>;
}>): Promise<void> {
  const batch = adminDb.batch();
  for (const op of operations) {
    const ref = adminDb.collection(op.collection).doc(op.id);
    switch (op.type) {
      case "set":
        batch.set(ref, op.data, { merge: true });
        break;
      case "update":
        batch.update(ref, op.data);
        break;
      case "delete":
        batch.delete(ref);
        break;
    }
  }
  await batch.commit();
}

export function createBatch(): WriteBatch {
  return adminDb.batch();
}

export function serverTimestamp(): FieldValue {
  return FieldValue.serverTimestamp();
}

export function increment(n: number): FieldValue {
  return FieldValue.increment(n);
}

export function arrayUnion(...elements: unknown[]): FieldValue {
  return FieldValue.arrayUnion(...elements);
}

export function arrayRemove(...elements: unknown[]): FieldValue {
  return FieldValue.arrayRemove(...elements);
}

export function deleteField(): FieldValue {
  return FieldValue.delete();
}

export function now(): Timestamp {
  return Timestamp.now();
}

export function fromDate(date: Date): Timestamp {
  return Timestamp.fromDate(date);
}

export function fromMillis(millis: number): Timestamp {
  return Timestamp.fromMillis(millis);
}

/**
 * Cursor-based pagination for Firestore queries.
 * Returns data, nextCursor (for next page), and hasMore.
 */
export interface PaginatedResult<T> {
  data: T[];
  nextCursor: string | null;
  hasMore: boolean;
}

export async function queryCollectionWithCursor<T extends DocumentData>(
  collectionName: CollectionName,
  limit: number,
  constraints: Array<{ field: string; operator: WhereFilterOp; value: unknown }> = [],
  orderByField: string = "createdAt",
  orderDirection: "asc" | "desc" = "desc",
  cursor?: string
): Promise<PaginatedResult<T>> {
  let query: Query = adminDb.collection(collectionName);
  
  for (const constraint of constraints) {
    query = query.where(constraint.field, constraint.operator, constraint.value);
  }
  
  query = query.orderBy(orderByField, orderDirection).limit(limit + 1);
  
  if (cursor) {
    const cursorDoc = await adminDb.collection(collectionName).doc(cursor).get();
    if (!cursorDoc.exists) throw new Error('Invalid pagination cursor');
    query = query.startAfter(cursorDoc);
  }
  
  const snap = await query.get();
  const docs = snap.docs;
  const hasMore = docs.length > limit;
  const items = hasMore ? docs.slice(0, limit) : docs;
  const nextCursor = hasMore ? items[items.length - 1].id : null;
  
  return {
    data: items.map(doc => getDocData(doc)).filter((d): d is T => d !== null),
    nextCursor,
    hasMore,
  };
}

/**
 * Safely get document data.
 */
function getDocData<T>(doc: DocumentSnapshot): T | null {
  if (!doc.exists) return null;
  const data = doc.data();
  return data ? ({ id: doc.id, ...data } as T) : null;
}

/**
 * Reserve a slug in the slug registry.
 * Uses a transaction to ensure uniqueness.
 * Returns true if slug was reserved, false if already taken.
 */
export async function reserveSlug(
  slug: string,
  type: 'category' | 'product',
  resourceId: string
): Promise<boolean> {
  const slugRef = adminDb.collection(collections.slugRegistry).doc(slug);
  
  try {
    await adminDb.runTransaction(async (transaction) => {
      const slugDoc = await transaction.get(slugRef);
      if (slugDoc.exists) {
        const existing = slugDoc.data();
        if (existing?.resourceId !== resourceId || existing?.type !== type) {
          throw new Error(`Slug "${slug}" is already in use`);
        }
      }
      transaction.set(slugRef, {
        slug,
        type,
        resourceId,
        createdAt: serverTimestamp(),
      });
    });
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('already in use')) {
      return false;
    }
    throw error;
  }
}

/**
 * Release a slug from the registry.
 */
export async function releaseSlug(slug: string): Promise<void> {
  await adminDb.collection(collections.slugRegistry).doc(slug).delete();
}

/**
 * Check if a slug is available.
 */
export async function isSlugAvailable(slug: string): Promise<boolean> {
  const doc = await adminDb.collection(collections.slugRegistry).doc(slug).get();
  return !doc.exists;
}

/**
 * Generate a unique slug from a base name using local implementation.
 * Appends a counter if the slug is already taken.
 */
export async function generateUniqueSlugFirestore(baseSlug: string): Promise<string> {
  let slug = baseSlug;
  let counter = 0;
  
  while (true) {
    const available = await isSlugAvailable(slug);
    if (available) return slug;
    counter++;
    slug = `${baseSlug}-${counter}`;
  }
}

/**
 * Helper function to get category data for Cloudinary folder paths.
 */
export function getCategoryForCloudinary(category: Category): Pick<Category, 'type' | 'slug' | 'id'> {
  return {
    type: category.type,
    slug: category.slug,
    id: category.id,
  };
}

/**
 * ============================================================================
 * CATEGORY FUNCTIONS
 * ============================================================================
 */

/**
 * Create a new category with slug reservation.
 * Uses transaction to ensure slug uniqueness.
 */
export async function createCategoryWithSlug(
  data: Omit<Category, 'id' | 'createdAt' | 'updatedAt'> & { slug?: string }
): Promise<string> {
  const docRef = adminDb.collection(collections.categories).doc();
  const baseSlug = data.slug?.trim() || generateSlugFromName(data.name) || `category-${docRef.id}`;
  await adminDb.runTransaction(async (transaction) => {
    if (data.parentId) {
      const parentSnap = await transaction.get(adminDb.collection(collections.categories).doc(data.parentId));
      if (!parentSnap.exists) throw new Error('Parent category not found');
      if (parentSnap.data()?.isActive === false) throw new Error('Parent category is not active');
    }
    let uniqueSlug = baseSlug;
    let suffix = 1;
    while (true) {
      const slugRef = adminDb.collection(collections.slugRegistry).doc(uniqueSlug);
      const slugSnap = await transaction.get(slugRef);
      if (!slugSnap.exists) break;
      uniqueSlug = `${baseSlug}-${suffix++}`;
    }
    const now = Timestamp.now();
    transaction.create(adminDb.collection(collections.slugRegistry).doc(uniqueSlug), {
      slug: uniqueSlug,
      type: 'category',
      resourceId: docRef.id,
      createdAt: now,
    });
    transaction.create(docRef, {
      ...data,
      id: docRef.id,
      slug: uniqueSlug,
      type: data.type ?? 'flowers',
      sortOrder: data.sortOrder ?? 0,
      isActive: data.isActive ?? true,
      productCount: 0,
      createdAt: now,
      updatedAt: now,
    } satisfies Category);
  });

  return docRef.id;
}

/**
 * Update category with slug change handling.
 * If slug changes, reserve new slug and release old one.
 */
export async function updateCategoryWithSlug(
  categoryId: string,
  data: Partial<Category>,
  newSlug?: string
): Promise<void> {
  const catRef = adminDb.collection(collections.categories).doc(categoryId);
  await adminDb.runTransaction(async (transaction) => {
    const catSnap = await transaction.get(catRef);
    if (!catSnap.exists) throw new Error('Category not found');
    const current = catSnap.data() ?? {};
    if (data.parentId === categoryId) throw new Error('Category cannot be its own parent');
    const parentRef = data.parentId && data.parentId !== current.parentId
      ? adminDb.collection(collections.categories).doc(data.parentId)
      : null;
    const parentSnap = parentRef ? await transaction.get(parentRef) : null;
    if (parentRef && !parentSnap?.exists) throw new Error('Parent category not found');
    if (parentSnap?.data()?.isActive === false) throw new Error('Parent category is not active');

    const slugChanged = Boolean(newSlug && newSlug !== current.slug);
    const newSlugRef = slugChanged ? adminDb.collection(collections.slugRegistry).doc(newSlug!) : null;
    const oldSlugRef = typeof current.slug === 'string'
      ? adminDb.collection(collections.slugRegistry).doc(current.slug)
      : null;
    const [newSlugSnap, oldSlugSnap] = await Promise.all([
      newSlugRef ? transaction.get(newSlugRef) : Promise.resolve(null),
      oldSlugRef ? transaction.get(oldSlugRef) : Promise.resolve(null),
    ]);
    if (newSlugSnap?.exists && newSlugSnap.data()?.resourceId !== categoryId) {
      throw new Error(`Slug "${newSlug}" is already in use`);
    }
    const now = Timestamp.now();
    transaction.update(catRef, {
      ...data,
      ...(slugChanged && { slug: newSlug }),
      updatedAt: now,
    });
    if (slugChanged && newSlugRef) {
      transaction.set(newSlugRef, { slug: newSlug, type: 'category', resourceId: categoryId, createdAt: now });
      if (oldSlugRef && oldSlugSnap?.data()?.resourceId === categoryId) transaction.delete(oldSlugRef);
    }
  });
}

/**
 * Delete category with protection.
 * Blocks deletion if products exist unless reassigned.
 */
export async function deleteCategoryWithProtection(
  categoryId: string,
  reassignProductIds: string[] = []
): Promise<{ success: boolean; error?: string }> {
  return adminDb.runTransaction(async (transaction) => {
    const catRef = adminDb.collection(collections.categories).doc(categoryId);
    const [catSnap, subCatsSnap, productsSnap] = await Promise.all([
      transaction.get(catRef),
      transaction.get(adminDb.collection(collections.categories).where('parentId', '==', categoryId).limit(1)),
      transaction.get(adminDb.collection(collections.products).where('categoryId', '==', categoryId).limit(1)),
    ]);

    if (!catSnap.exists) {
      return { success: false, error: 'Category not found' };
    }
    if (!subCatsSnap.empty) {
      return { success: false, error: 'Cannot delete category with subcategories. Delete or reassign subcategories first.' };
    }
    if (!productsSnap.empty) {
      const detail = reassignProductIds.length > 0
        ? 'Move products with the product update API before deleting this category.'
        : 'Reassign or delete the products before deleting this category.';
      return { success: false, error: `Cannot delete category with assigned products. ${detail}` };
    }

    const catData = catSnap.data();
    const slugRef = catData?.slug
      ? adminDb.collection(collections.slugRegistry).doc(catData.slug)
      : null;
    const slugSnap = slugRef ? await transaction.get(slugRef) : null;
    if (slugRef && slugSnap?.exists && slugSnap.data()?.resourceId === categoryId) transaction.delete(slugRef);
    transaction.delete(catRef);

    return { success: true };
  });
}

/**
 * ============================================================================
 * PRODUCT FUNCTIONS
 * ============================================================================
 */

/**
 * Reserve a product slug in the slug registry.
 */
export async function reserveProductSlug(
  slug: string,
  resourceId: string
): Promise<boolean> {
  return reserveSlug(slug, 'product', resourceId);
}

/**
 * Generate a unique product slug.
 */
export async function generateUniqueProductSlug(baseSlug: string): Promise<string> {
  return generateUniqueSlugFirestore(baseSlug);
}

/**
 * Release a product slug from the registry.
 */
export async function releaseProductSlug(slug: string): Promise<void> {
  await releaseSlug(slug);
}

/**
 * Get product by slug.
 */
export async function getProductBySlug(slug: string) {
  const snap = await adminDb
    .collection(collections.products)
    .where('slug', '==', slug)
    .limit(1)
    .get();

  if (snap.empty) return null;
  const doc = snap.docs[0];
  return getDocData(doc);
}

/**
 * Get product by ID with all sub-collections.
 */
export async function getProductWithDetails(productId: string, includeInactiveVariants = false) {
  const productDoc = await adminDb.collection(collections.products).doc(productId).get();
  if (!productDoc.exists) return null;

  const product = getDocData(productDoc);
  if (!product) return null;

  // Get variants
  let variantsQuery: Query = adminDb
    .collection(collections.products)
    .doc(productId)
    .collection(collections.variants)
    .orderBy('sortOrder', 'asc');
  if (!includeInactiveVariants) variantsQuery = variantsQuery.where('isActive', '==', true);
  const variantsSnap = await variantsQuery.get();

  const variants = variantsSnap.docs
    .map(doc => getDocData(doc))
    .filter((d): d is ProductVariant => d !== null);

  // Get images
  const imagesSnap = await adminDb
    .collection(collections.products)
    .doc(productId)
    .collection(collections.images)
    .orderBy('sortOrder', 'asc')
    .get();

  const images = imagesSnap.docs
    .map(doc => getDocData(doc))
    .filter((d): d is ProductImage => d !== null);

  return {
    ...product,
    variants,
    images,
  };
}

/**
 * Query products with cursor-based pagination and filters.
 */
export async function queryProductsWithCursor(
  limit: number,
  filters: {
    categoryId?: string;
    type?: string;
    status?: string;
    isFeatured?: boolean;
    minPrice?: number;
    maxPrice?: number;
    search?: string;
  } = {},
  orderByField: string = 'sortOrder',
  orderDirection: 'asc' | 'desc' = 'asc',
  cursor?: string
) {
  let query: Query = adminDb.collection(collections.products);

  if (filters.categoryId) {
    query = query.where('categoryId', '==', filters.categoryId);
  }
  if (filters.type) {
    query = query.where('type', '==', filters.type);
  }
  if (filters.status) {
    query = query.where('status', '==', filters.status);
  }
  if (filters.isFeatured !== undefined) {
    query = query.where('isFeatured', '==', filters.isFeatured);
  }
  if (filters.minPrice !== undefined) {
    query = query.where('basePrice', '>=', filters.minPrice);
  }
  if (filters.maxPrice !== undefined) {
    query = query.where('basePrice', '<=', filters.maxPrice);
  }
  if (filters.search) {
    query = query.where('name', '>=', filters.search).where('name', '<=', `${filters.search}\uf8ff`);
  }

  query = query.orderBy(filters.search ? 'name' : orderByField, orderDirection).limit(limit + 1);

  if (cursor) {
    const cursorDoc = await adminDb.collection(collections.products).doc(cursor).get();
    if (!cursorDoc.exists) throw new Error('Invalid pagination cursor');
    query = query.startAfter(cursorDoc);
  }

  const snap = await query.get();
  const docs = snap.docs;
  const hasMore = docs.length > limit;
  const items = hasMore ? docs.slice(0, limit) : docs;
  const nextCursor = hasMore ? items[items.length - 1].id : null;

  return {
    data: items.map((doc) => getDocData<Product>(doc)).filter((item): item is Product => item !== null),
    nextCursor,
    hasMore,
  };
}

/**
 * Get product by ID.
 */
export async function getProductById(productId: string) {
  const doc = await adminDb.collection(collections.products).doc(productId).get();
  return getDocData(doc);
}

/**
 * Create a new product with slug reservation.
 * Uses transaction to ensure slug uniqueness.
 */
type ProductCreateInput = Omit<Product, 'id' | 'slug' | 'createdAt' | 'updatedAt' | 'publishedAt'> & {
  slug?: string;
  variants?: Array<Omit<ProductVariant, 'id' | 'productId' | 'images'>>;
};

interface SkuClaim {
  sku: string;
  resourcePath: string;
}

function normalizeSku(sku: string): string {
  return sku.trim().toUpperCase();
}

function skuRegistryRef(sku: string) {
  return adminDb.collection(collections.skuRegistry).doc(encodeURIComponent(normalizeSku(sku)));
}

async function reserveUniqueSkus(
  transaction: Transaction,
  claims: SkuClaim[],
  now: Timestamp
): Promise<void> {
  const uniqueClaims = new Map<string, SkuClaim>();
  for (const claim of claims) {
    const sku = normalizeSku(claim.sku);
    if (!sku) continue;
    if (uniqueClaims.has(sku) && uniqueClaims.get(sku)?.resourcePath !== claim.resourcePath) {
      throw new Error(`SKU "${sku}" is already in use`);
    }
    uniqueClaims.set(sku, { sku, resourcePath: claim.resourcePath });
  }

  const prepared = await Promise.all([...uniqueClaims.values()].map(async (claim) => {
    const registryRef = skuRegistryRef(claim.sku);
    const registrySnap = await transaction.get(registryRef);
    const legacyForms = [...new Set([claim.sku, claim.sku.toLowerCase()])];
    const [productQueries, variantQueries] = await Promise.all([
      Promise.all(legacyForms.map((sku) => transaction.get(
        adminDb.collection(collections.products).where('sku', '==', sku)
      ))),
      Promise.all(legacyForms.map((sku) => transaction.get(
        adminDb.collectionGroup(collections.variants).where('sku', '==', sku)
      ))),
    ]);
    return { claim, registryRef, registrySnap, productQueries, variantQueries };
  }));

  for (const item of prepared) {
    const { claim, registrySnap, productQueries, variantQueries } = item;
    const registryOwner = registrySnap.data()?.resourcePath;
    const duplicateProduct = productQueries.some((query) => query.docs.some((doc) => doc.ref.path !== claim.resourcePath));
    const duplicateVariant = variantQueries.some((query) => query.docs.some((doc) => doc.ref.path !== claim.resourcePath));
    if ((registrySnap.exists && registryOwner !== claim.resourcePath) || duplicateProduct || duplicateVariant) {
      throw new Error(`SKU "${claim.sku}" is already in use`);
    }
  }

  for (const item of prepared) {
    transaction.set(item.registryRef, {
      sku: item.claim.sku,
      resourcePath: item.claim.resourcePath,
      createdAt: item.registrySnap.exists ? item.registrySnap.data()?.createdAt ?? now : now,
      updatedAt: now,
    });
  }
}

export async function createProductWithSlug(data: ProductCreateInput): Promise<string> {
  const productRef = adminDb.collection(collections.products).doc();
  const variantRefs = (data.variants ?? []).map(() =>
    productRef.collection(collections.variants).doc()
  );
  const inventoryRefs = variantRefs.map((variantRef) =>
    adminDb.collection(collections.inventory).doc(getInventoryDocId(productRef.id, variantRef.id))
  );
  const baseSlug = data.slug?.trim() || generateSlugFromName(data.name) || `product-${productRef.id}`;
  const variants = data.variants;
  const productFields: Record<string, unknown> = { ...data };
  delete productFields.slug;
  delete productFields.variants;

  return adminDb.runTransaction(async (transaction) => {
    const categoryRef = adminDb.collection(collections.categories).doc(data.categoryId);
    const categorySnap = await transaction.get(categoryRef);
    if (!categorySnap.exists) throw new Error('Category not found');
    if (categorySnap.data()?.isActive === false) throw new Error('Category is not active');
    let uniqueSlug = baseSlug;
    let suffix = 1;
    while (true) {
      const registryRef = adminDb.collection(collections.slugRegistry).doc(uniqueSlug);
      const registrySnap = await transaction.get(registryRef);
      if (!registrySnap.exists) break;
      uniqueSlug = `${baseSlug}-${suffix++}`;
    }

    const now = Timestamp.now();
    const skuClaims: SkuClaim[] = [];
    if (data.sku) skuClaims.push({ sku: data.sku, resourcePath: productRef.path });
    for (const [index, variant] of (variants ?? []).entries()) {
      if (variant.sku) skuClaims.push({ sku: variant.sku, resourcePath: variantRefs[index].path });
    }
    await reserveUniqueSkus(transaction, skuClaims, now);
    const publishedAt = data.status === 'published' ? now : undefined;
    transaction.create(adminDb.collection(collections.slugRegistry).doc(uniqueSlug), {
      slug: uniqueSlug,
      type: 'product',
      resourceId: productRef.id,
      createdAt: now,
    });
    transaction.create(productRef, {
      ...productFields,
      ...(data.sku && { sku: normalizeSku(data.sku) }),
      id: productRef.id,
      slug: uniqueSlug,
      createdAt: now,
      updatedAt: now,
      ...(publishedAt && { publishedAt }),
    });
    transaction.update(categoryRef, {
      productCount: (categorySnap.data()?.productCount ?? 0) + 1,
      updatedAt: now,
    });
    for (let index = 0; index < (variants?.length ?? 0); index += 1) {
      const variant = variants![index];
      transaction.create(variantRefs[index], {
        ...variant,
        ...(variant.sku && { sku: normalizeSku(variant.sku) }),
        id: variantRefs[index].id,
        productId: productRef.id,
        images: [],
        reservedStock: 0,
        createdAt: now,
        updatedAt: now,
      });
      if (data.type === 'tracked_inventory') {
        const stock = Math.max(0, variant.stock ?? 0);
        const reservedStock = 0;
        transaction.create(inventoryRefs[index], {
          productId: productRef.id,
          variantId: variantRefs[index].id,
          totalStock: stock,
          reservedStock,
          availableStock: stock - reservedStock,
          lowStockThreshold: Math.max(1, variant.lowStockThreshold ?? 5),
          lastAdjustedAt: now,
          lastAdjustedBy: 'admin',
        });
      }
    }
    return productRef.id;
  });
}

/**
 * Update product with slug change handling.
 * If slug changes, reserve new slug and release old one.
 */
export async function updateProductWithSlug(
  productId: string,
  data: Partial<Omit<Product, 'id' | 'createdAt' | 'updatedAt'>>,
  newSlug?: string
): Promise<void> {
  const productRef = adminDb.collection(collections.products).doc(productId);
  await adminDb.runTransaction(async (transaction) => {
    const productSnap = await transaction.get(productRef);
    if (!productSnap.exists) throw new Error('Product not found');
    const productData = productSnap.data() ?? {};
    const categoryChanged = typeof data.categoryId === 'string' && data.categoryId !== productData.categoryId;
    const newCategoryRef = categoryChanged
      ? adminDb.collection(collections.categories).doc(data.categoryId!)
      : null;
    const oldCategoryRef = categoryChanged && typeof productData.categoryId === 'string'
      ? adminDb.collection(collections.categories).doc(productData.categoryId)
      : null;
    const newCategorySnap = newCategoryRef ? await transaction.get(newCategoryRef) : null;
    const oldCategorySnap = oldCategoryRef ? await transaction.get(oldCategoryRef) : null;
    if (categoryChanged && !newCategorySnap?.exists) throw new Error('Category not found');
    if (newCategorySnap?.data()?.isActive === false) throw new Error('Category is not active');
    const inventoryTypeChanged = data.type !== undefined && data.type !== productData.type;
    const variantsForInventory = inventoryTypeChanged
      ? await transaction.get(productRef.collection(collections.variants))
      : null;
    const inventoryForVariants = variantsForInventory
      ? await Promise.all(variantsForInventory.docs.map(async (variantDoc) => {
        const ref = adminDb.collection(collections.inventory).doc(getInventoryDocId(productId, variantDoc.id));
        return { variantDoc, ref, snap: await transaction.get(ref) };
      }))
      : [];
    if (data.type === 'made_to_order' && inventoryForVariants.some(({ snap, variantDoc }) =>
      Math.max(snap.data()?.reservedStock ?? 0, variantDoc.data().reservedStock ?? 0) > 0
    )) {
      throw new Error('Cannot change product type while inventory is reserved');
    }
    const oldSlug = productSnap.data()?.slug;
    const slugChanged = Boolean(newSlug && newSlug !== oldSlug);
    const newSlugRef = slugChanged ? adminDb.collection(collections.slugRegistry).doc(newSlug!) : null;
    const oldSlugRef = typeof oldSlug === 'string'
      ? adminDb.collection(collections.slugRegistry).doc(oldSlug)
      : null;
    const newSlugSnap = newSlugRef ? await transaction.get(newSlugRef) : null;
    const oldSlugSnap = oldSlugRef ? await transaction.get(oldSlugRef) : null;
    if (newSlugSnap?.exists && newSlugSnap.data()?.resourceId !== productId) {
      throw new Error(`Slug "${newSlug}" is already in use`);
    }

    const now = Timestamp.now();
    const oldSku = productSnap.data()?.sku;
    const normalizedNewSku = data.sku ? normalizeSku(data.sku) : undefined;
    const oldSkuRef = typeof oldSku === 'string' ? skuRegistryRef(oldSku) : null;
    const oldSkuSnap = oldSkuRef ? await transaction.get(oldSkuRef) : null;
    if (normalizedNewSku && normalizedNewSku !== normalizeSku(typeof oldSku === 'string' ? oldSku : '')) {
      await reserveUniqueSkus(transaction, [{ sku: normalizedNewSku, resourcePath: productRef.path }], now);
    }
    const update: Record<string, unknown> = {
      ...data,
      ...(normalizedNewSku && { sku: normalizedNewSku }),
      ...(slugChanged && { slug: newSlug }),
      ...(data.status === 'published' && productSnap.data()?.status !== 'published' && { publishedAt: now }),
      updatedAt: now,
    };
    if (data.status && data.status !== 'published') update.publishedAt = FieldValue.delete();
    transaction.update(productRef, update);
    if (categoryChanged && newCategoryRef && newCategorySnap?.exists) {
      transaction.update(newCategoryRef, {
        productCount: (newCategorySnap.data()?.productCount ?? 0) + 1,
        updatedAt: now,
      });
      if (oldCategoryRef && oldCategorySnap?.exists) {
        transaction.update(oldCategoryRef, {
          productCount: Math.max(0, (oldCategorySnap.data()?.productCount ?? 0) - 1),
          updatedAt: now,
        });
      }
    }
    if (inventoryTypeChanged && data.type === 'tracked_inventory') {
      for (const { variantDoc, ref, snap } of inventoryForVariants) {
        const variant = variantDoc.data();
        const totalStock = snap.data()?.totalStock ?? variant.stock ?? 0;
        const reservedStock = snap.data()?.reservedStock ?? variant.reservedStock ?? 0;
        transaction.set(ref, {
          productId,
          variantId: variantDoc.id,
          totalStock,
          reservedStock,
          availableStock: Math.max(0, totalStock - reservedStock),
          lowStockThreshold: Math.max(1, snap.data()?.lowStockThreshold ?? variant.lowStockThreshold ?? 5),
          lastAdjustedAt: now,
          lastAdjustedBy: 'admin',
        });
      }
    } else if (inventoryTypeChanged && data.type === 'made_to_order') {
      for (const { ref, snap } of inventoryForVariants) if (snap.exists) transaction.delete(ref);
    }
    if (slugChanged && newSlugRef) {
      transaction.set(newSlugRef, { slug: newSlug, type: 'product', resourceId: productId, createdAt: now });
      if (oldSlugRef && oldSlugSnap?.data()?.resourceId === productId) transaction.delete(oldSlugRef);
    }
    if (data.sku !== undefined && oldSkuRef && oldSkuSnap?.exists &&
      oldSkuSnap.data()?.resourcePath === productRef.path &&
      normalizedNewSku !== normalizeSku(String(oldSku))) {
      transaction.delete(oldSkuRef);
    }
  });
}

/**
 * Delete product with protection.
 * Cleans up associated images from Cloudinary and Firestore.
 * Cloudinary operations are performed OUTSIDE the transaction to avoid
 * blocking the transaction and to handle failures gracefully.
 */
export async function deleteProductWithProtection(
  productId: string
): Promise<{ success: boolean; error?: string }> {
  const productRef = adminDb.collection(collections.products).doc(productId);
  try {
    await adminDb.runTransaction(async (transaction) => {
      const [productSnap, variantsSnap, imagesSnap, reviewsSnap, orderItemsSnap] = await Promise.all([
        transaction.get(productRef),
        transaction.get(productRef.collection(collections.variants)),
        transaction.get(productRef.collection(collections.images)),
        transaction.get(adminDb.collection(collections.reviews).where('productId', '==', productId).limit(1)),
        transaction.get(adminDb.collectionGroup(collections.orderItems).where('productId', '==', productId).limit(1)),
      ]);
      if (!productSnap.exists) throw new Error('Product not found');
      if (!reviewsSnap.empty || !orderItemsSnap.empty) {
        throw new Error('Cannot delete a product referenced by reviews or order history');
      }

      const variantInventories = await Promise.all(variantsSnap.docs.map((variantDoc) => {
        const inventoryRef = adminDb.collection(collections.inventory)
          .doc(getInventoryDocId(productId, variantDoc.id));
        return transaction.get(inventoryRef).then((snap) => ({ ref: inventoryRef, snap, variantDoc }));
      }));
      if (variantInventories.some(({ snap, variantDoc }) =>
        (snap.data()?.reservedStock ?? 0) > 0 || (variantDoc.data().reservedStock ?? 0) > 0
      )) {
        throw new Error('Cannot delete a product with reserved inventory');
      }

      const productData = productSnap.data() ?? {};
      const slug = typeof productData.slug === 'string' ? productData.slug : null;
      const categoryRef = typeof productData.categoryId === 'string'
        ? adminDb.collection(collections.categories).doc(productData.categoryId)
        : null;
      const categorySnap = categoryRef ? await transaction.get(categoryRef) : null;
      const slugRef = slug ? adminDb.collection(collections.slugRegistry).doc(slug) : null;
      const slugSnap = slugRef ? await transaction.get(slugRef) : null;
      const skuRecords = [
        ...(typeof productData.sku === 'string' ? [{ sku: productData.sku, ref: skuRegistryRef(productData.sku), path: productRef.path }] : []),
        ...variantsSnap.docs.flatMap((doc) => typeof doc.data().sku === 'string'
          ? [{ sku: String(doc.data().sku), ref: skuRegistryRef(String(doc.data().sku)), path: doc.ref.path }]
          : []),
      ];
      const skuSnapshots = await Promise.all(skuRecords.map(async (item) => ({
        ...item,
        snap: await transaction.get(item.ref),
      })));

      for (const imageDoc of imagesSnap.docs) {
        const image = imageDoc.data();
        if (typeof image.publicId !== 'string' || !image.publicId) continue;
        const cleanupRef = adminDb.collection(collections.cloudinaryCleanup).doc();
        transaction.create(cleanupRef, {
          id: cleanupRef.id,
          resourceType: 'product',
          resourceId: productId,
          imageId: imageDoc.id,
          publicId: image.publicId,
          ...(typeof image.secureUrl === 'string' && { secureUrl: image.secureUrl }),
          status: 'pending',
          attempts: 0,
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
        } satisfies Omit<CloudinaryCleanupJob, 'completedAt'>);
      }
      for (const variantDoc of variantsSnap.docs) transaction.delete(variantDoc.ref);
      for (const imageDoc of imagesSnap.docs) transaction.delete(imageDoc.ref);
      for (const { ref, snap } of variantInventories) if (snap.exists) transaction.delete(ref);
      for (const item of skuSnapshots) {
        if (item.snap.exists && item.snap.data()?.resourcePath === item.path) transaction.delete(item.ref);
      }
      if (categoryRef && categorySnap?.exists) {
        transaction.update(categoryRef, {
          productCount: Math.max(0, (categorySnap.data()?.productCount ?? 0) - 1),
          updatedAt: Timestamp.now(),
        });
      }
      if (slugRef && slugSnap?.exists && slugSnap.data()?.resourceId === productId) transaction.delete(slugRef);
      transaction.delete(productRef);
    });
    return { success: true };
  } catch (error) {
    console.error('Failed to delete product:', error);
    return { 
      success: false, 
      error: error instanceof Error ? error.message : 'Failed to delete product' 
    };
  }
}

/**
 * Create a product variant.
 */
export async function createProductVariant(
  productId: string,
  variantData: Omit<ProductVariant, 'id' | 'productId' | 'images'>
): Promise<string> {
  const productRef = adminDb.collection(collections.products).doc(productId);
  const variantRef = productRef.collection(collections.variants).doc();
  const inventoryRef = adminDb.collection(collections.inventory).doc(getInventoryDocId(productId, variantRef.id));
  const now = Timestamp.now();
  await adminDb.runTransaction(async (transaction) => {
    const productSnap = await transaction.get(productRef);
    const inventorySnap = await transaction.get(inventoryRef);
    if (!productSnap.exists) throw new Error('Product not found');
    if (inventorySnap.exists) throw new Error('Inventory record already exists');
    await reserveUniqueSkus(transaction, variantData.sku
      ? [{ sku: variantData.sku, resourcePath: variantRef.path }]
      : [], now);

    const stock = Math.max(0, variantData.stock ?? 0);
    const reservedStock = Math.max(0, variantData.reservedStock ?? 0);
    transaction.create(variantRef, {
      ...variantData,
      ...(variantData.sku && { sku: normalizeSku(variantData.sku) }),
      id: variantRef.id,
      productId,
      images: [],
      stock,
      reservedStock,
      createdAt: now,
      updatedAt: now,
    });
    if (productSnap.data()?.type === 'tracked_inventory') {
      transaction.create(inventoryRef, {
        productId,
        variantId: variantRef.id,
        totalStock: stock,
        reservedStock,
        availableStock: Math.max(0, stock - reservedStock),
        lowStockThreshold: Math.max(1, variantData.lowStockThreshold ?? 5),
        lastAdjustedAt: now,
        lastAdjustedBy: 'admin',
      });
    }
  });

  return variantRef.id;
}

/**
 * Update a product variant.
 */
export async function updateProductVariant(
  productId: string,
  variantId: string,
  data: Partial<Pick<
    ProductVariant,
    'name' | 'sku' | 'price' | 'salePrice' | 'stock' | 'lowStockThreshold' | 'sortOrder' | 'isActive' | 'leadTimeDays'
  >>,
  updatedBy: string
): Promise<void> {
  const productRef = adminDb.collection(collections.products).doc(productId);
  const variantRef = productRef.collection(collections.variants).doc(variantId);
  const inventoryRef = adminDb
    .collection(collections.inventory)
    .doc(getInventoryDocId(productId, variantId));
  const inventoryMovementRef = adminDb.collection(collections.inventoryMovements).doc();

  await adminDb.runTransaction(async (transaction) => {
    const productSnap = await transaction.get(productRef);
    const variantSnap = await transaction.get(variantRef);
    const inventorySnap = await transaction.get(inventoryRef);

    if (!productSnap.exists) throw new Error('Product not found');
    if (!variantSnap.exists) throw new Error('Variant not found');

    const variantData = variantSnap.data() as ProductVariant;
    const oldSku = variantData.sku;
    const normalizedNewSku = data.sku !== undefined ? normalizeSku(data.sku) : undefined;
    const oldSkuRef = typeof oldSku === 'string' ? skuRegistryRef(oldSku) : null;
    const oldSkuSnap = oldSkuRef ? await transaction.get(oldSkuRef) : null;
    const inventoryData = inventorySnap.data();
    const reservedStock = Math.max(
      variantData.reservedStock ?? 0,
      typeof inventoryData?.reservedStock === 'number' ? inventoryData.reservedStock : 0
    );

    if (data.stock !== undefined && data.stock < reservedStock) {
      throw new Error('Stock cannot be lower than reserved stock');
    }

    if (data.sku !== undefined && normalizedNewSku !== normalizeSku(oldSku ?? '')) {
      await reserveUniqueSkus(transaction, [{ sku: normalizedNewSku ?? '', resourcePath: variantRef.path }], Timestamp.now());
    }

    transaction.update(variantRef, {
      ...data,
      ...(normalizedNewSku && { sku: normalizedNewSku }),
      updatedAt: Timestamp.now(),
    });
    if (data.sku !== undefined && oldSkuRef && oldSkuSnap?.exists &&
      oldSkuSnap.data()?.resourcePath === variantRef.path &&
      normalizedNewSku !== normalizeSku(String(oldSku))) {
      transaction.delete(oldSkuRef);
    }

    const isTrackedInventory = productSnap.data()?.type === 'tracked_inventory';
    const shouldSyncInventory = isTrackedInventory && (
      data.stock !== undefined || data.lowStockThreshold !== undefined
    );

    if (shouldSyncInventory) {
      const previousStock = inventoryData?.totalStock ?? variantData.stock ?? 0;
      const totalStock = data.stock ?? previousStock;
      const syncedReservedStock = reservedStock;
      const inventoryUpdate = {
        productId,
        variantId,
        totalStock,
        reservedStock: syncedReservedStock,
        availableStock: totalStock - syncedReservedStock,
          lowStockThreshold: Math.max(1,
            data.lowStockThreshold ?? inventoryData?.lowStockThreshold ?? variantData.lowStockThreshold ?? 5
          ),
        lastAdjustedAt: Timestamp.now(),
        lastAdjustedBy: updatedBy,
      };

      if (inventorySnap.exists) {
        transaction.update(inventoryRef, inventoryUpdate);
      } else if (data.stock !== undefined || data.lowStockThreshold !== undefined) {
        transaction.set(inventoryRef, inventoryUpdate);
      }

      if (data.stock !== undefined && totalStock !== previousStock) {
        transaction.set(inventoryMovementRef, {
          id: inventoryMovementRef.id,
          productId,
          variantId,
          type: 'adjustment',
          quantity: totalStock - previousStock,
          previousStock,
          newStock: totalStock,
          referenceType: 'manual',
          note: 'Variant stock updated through admin API',
          createdBy: updatedBy,
          createdAt: Timestamp.now(),
        });
      }
    }
  });
}

/**
 * Delete a product variant.
 */
export async function deleteProductVariant(
  productId: string,
  variantId: string
): Promise<void> {
  const productRef = adminDb.collection(collections.products).doc(productId);
  const variantRef = adminDb
    .collection(collections.products)
    .doc(productId)
    .collection(collections.variants)
    .doc(variantId);
  const inventoryRef = adminDb
    .collection(collections.inventory)
    .doc(getInventoryDocId(productId, variantId));
  const linkedImagesQuery = productRef
    .collection(collections.images)
    .where('variantId', '==', variantId);

  await adminDb.runTransaction(async (transaction) => {
    const productSnap = await transaction.get(productRef);
    const variantSnap = await transaction.get(variantRef);
    const inventorySnap = await transaction.get(inventoryRef);
    const linkedImagesSnap = await transaction.get(linkedImagesQuery);

    if (!productSnap.exists) throw new Error('Product not found');
    if (!variantSnap.exists) throw new Error('Variant not found');

    const variantData = variantSnap.data() as ProductVariant;
    const variantSkuRef = variantData.sku ? skuRegistryRef(variantData.sku) : null;
    const variantSkuSnap = variantSkuRef ? await transaction.get(variantSkuRef) : null;
    const inventoryReservedStock = inventorySnap.data()?.reservedStock;
    const reservedStock = Math.max(
      variantData.reservedStock ?? 0,
      typeof inventoryReservedStock === 'number' ? inventoryReservedStock : 0
    );

    const productData = productSnap.data();
    const trackedInventoryRemaining = productData?.type === 'tracked_inventory' && (
      (typeof inventorySnap.data()?.totalStock === 'number' && inventorySnap.data()!.totalStock > 0) ||
      (variantData.stock ?? 0) > 0
    );

    if (reservedStock > 0 || trackedInventoryRemaining) {
      throw new Error('Cannot delete a variant while inventory remains');
    }

    // Preserve image records and Cloudinary assets. They may be shared or
    // referenced elsewhere, so only clear this variant association.
    for (const imageDoc of linkedImagesSnap.docs) {
      transaction.update(imageDoc.ref, { variantId: FieldValue.delete() });
    }

    if (variantSkuRef && variantSkuSnap?.exists &&
      variantSkuSnap.data()?.resourcePath === variantRef.path) {
      transaction.delete(variantSkuRef);
    }
    transaction.delete(variantRef);
    if (inventorySnap.exists) transaction.delete(inventoryRef);
  });
}

export interface ProductImageCreateData {
  publicId: string;
  secureUrl: string;
  alt?: string;
  isPrimary: boolean;
  sortOrder: number;
  width?: number;
  height?: number;
  format?: string;
  bytes?: number;
  variantId?: string;
}

export interface ProductImageUpdateData {
  alt?: string | null;
  isPrimary?: boolean;
  sortOrder?: number;
  variantId?: string | null;
}

function containsImageReference(value: unknown, publicId: string, secureUrl: string): boolean {
  if (value === publicId || value === secureUrl) return true;
  if (Array.isArray(value)) {
    return value.some((item) => containsImageReference(item, publicId, secureUrl));
  }
  if (typeof value === 'object' && value !== null) {
    const record = value as Record<string, unknown>;
    return record.publicId === publicId || record.public_id === publicId ||
      record.url === secureUrl || record.secureUrl === secureUrl ||
      Object.values(record).some((item) => containsImageReference(item, publicId, secureUrl));
  }
  return false;
}

function sortImageDocs<T extends { id: string; data: () => DocumentData | undefined }>(
  docs: T[]
): T[] {
  return [...docs].sort((left, right) => {
    const sortDifference = (left.data()?.sortOrder ?? 0) - (right.data()?.sortOrder ?? 0);
    return sortDifference || left.id.localeCompare(right.id);
  });
}

async function hasCloudinaryImageReferences(publicId: string, secureUrl?: string): Promise<boolean> {
  const [imageRefs, categoryRefs] = await Promise.all([
    adminDb.collectionGroup(collections.images).where('publicId', '==', publicId).limit(1).get(),
    adminDb.collection(collections.categories).where('imagePublicId', '==', publicId).limit(1).get(),
  ]);
  if (!imageRefs.empty || !categoryRefs.empty) return true;
  if (!secureUrl) return false;

  const [variantRefs, productRefs, reviewRefs, requestRefs, orderItemRefs] = await Promise.all([
    adminDb.collectionGroup(collections.variants).where('images', 'array-contains', secureUrl).limit(1).get(),
    adminDb.collection(collections.products).where('images', 'array-contains', secureUrl).limit(1).get(),
    adminDb.collection(collections.reviews).where('images', 'array-contains', secureUrl).limit(1).get(),
    adminDb.collection(collections.customRequests).where('referenceImages', 'array-contains', secureUrl).limit(1).get(),
    adminDb.collectionGroup(collections.orderItems).where('images', 'array-contains', secureUrl).limit(1).get(),
  ]);
  if (!variantRefs.empty || !productRefs.empty || !reviewRefs.empty || !requestRefs.empty || !orderItemRefs.empty) {
    return true;
  }

  const ordersSnap = await adminDb.collection(collections.orders).get();
  const embeddedOrderReference = secureUrl && ordersSnap.docs.some((doc) =>
    containsImageReference(doc.data().items, publicId, secureUrl)
  );
  return Boolean(embeddedOrderReference);
}

/**
 * Add product image metadata atomically and maintain one primary image.
 */
export async function addProductImage(
  productId: string,
  imageData: ProductImageCreateData
): Promise<string> {
  const productRef = adminDb.collection(collections.products).doc(productId);
  const imageRef = productRef.collection(collections.images).doc();
  const existingImagesQuery = productRef.collection(collections.images);
  const variantRef = imageData.variantId
    ? productRef.collection(collections.variants).doc(imageData.variantId)
    : null;
  const cleanupJobsQuery = adminDb
    .collection(collections.cloudinaryCleanup)
    .where('publicId', '==', imageData.publicId);

  await adminDb.runTransaction(async (transaction) => {
    const productSnap = await transaction.get(productRef);
    const existingImagesSnap = await transaction.get(existingImagesQuery);
    const cleanupJobsSnap = await transaction.get(cleanupJobsQuery);
    const variantSnap = variantRef ? await transaction.get(variantRef) : null;

    if (!productSnap.exists) throw new Error('Product not found');
    if (variantRef && !variantSnap?.exists) throw new Error('Variant not found');
    if (existingImagesSnap.docs.some((doc) => doc.data().publicId === imageData.publicId)) {
      throw new Error('Image is already associated with this product');
    }
    if (cleanupJobsSnap.docs.some((doc) => doc.data().status === 'pending')) {
      throw new Error('Image cleanup is pending');
    }

    const existingPrimaryDocs = existingImagesSnap.docs
      .filter((doc) => doc.data().isPrimary === true);
    const retainedPrimaryId = imageData.isPrimary
      ? imageRef.id
      : sortImageDocs(existingPrimaryDocs)[0]?.id ?? imageRef.id;

    for (const doc of existingImagesSnap.docs) {
      const shouldBePrimary = doc.id === retainedPrimaryId;
      if (doc.data().isPrimary !== shouldBePrimary) {
        transaction.update(doc.ref, { isPrimary: shouldBePrimary });
      }
    }

    transaction.set(imageRef, {
      ...imageData,
      id: imageRef.id,
      productId,
      url: imageData.secureUrl,
      createdAt: Timestamp.now(),
      isPrimary: retainedPrimaryId === imageRef.id,
    });
  });

  return imageRef.id;
}

/** Update image metadata and keep the primary image unique. */
export async function updateProductImage(
  productId: string,
  imageId: string,
  data: ProductImageUpdateData
): Promise<void> {
  const productRef = adminDb.collection(collections.products).doc(productId);
  const imageRef = productRef.collection(collections.images).doc(imageId);
  const imagesQuery = productRef.collection(collections.images);
  const variantRef = data.variantId
    ? productRef.collection(collections.variants).doc(data.variantId)
    : null;

  await adminDb.runTransaction(async (transaction) => {
    const productSnap = await transaction.get(productRef);
    const imageSnap = await transaction.get(imageRef);
    const imagesSnap = await transaction.get(imagesQuery);
    const variantSnap = variantRef ? await transaction.get(variantRef) : null;

    if (!productSnap.exists) throw new Error('Product not found');
    if (!imageSnap.exists) throw new Error('Image not found');
    if (variantRef && !variantSnap?.exists) throw new Error('Variant not found');

    const currentImage = imageSnap.data() ?? {};
    const docs = sortImageDocs(imagesSnap.docs);
    let primaryId: string;
    if (data.isPrimary === true) {
      primaryId = imageId;
    } else if (data.isPrimary === false && currentImage.isPrimary === true) {
      primaryId = docs.find((doc) => doc.id !== imageId)?.id ?? imageId;
    } else {
      primaryId = docs.find((doc) => doc.data().isPrimary === true)?.id ?? imageId;
    }

    const update: Record<string, unknown> = {
      updatedAt: Timestamp.now(),
      isPrimary: primaryId === imageId,
    };
    if (data.alt === null) update.alt = FieldValue.delete();
    else if (data.alt !== undefined) update.alt = data.alt;
    if (data.sortOrder !== undefined) update.sortOrder = data.sortOrder;
    if (data.variantId === null) update.variantId = FieldValue.delete();
    else if (data.variantId !== undefined) update.variantId = data.variantId;

    for (const doc of imagesSnap.docs) {
      const shouldBePrimary = doc.id === primaryId;
      if (doc.id !== imageId && doc.data().isPrimary !== shouldBePrimary) {
        transaction.update(doc.ref, { isPrimary: shouldBePrimary });
      }
    }
    transaction.update(imageRef, update);
  });
}

/** Remove the image record and create a durable cleanup job when unreferenced. */
export async function deleteProductImage(
  productId: string,
  imageId: string
): Promise<string | null> {
  const productRef = adminDb.collection(collections.products).doc(productId);
  const imageRef = productRef.collection(collections.images).doc(imageId);
  const imagesQuery = productRef.collection(collections.images);

  return adminDb.runTransaction(async (transaction) => {
    const [productSnap, imageSnap, imagesSnap] = await Promise.all([
      transaction.get(productRef),
      transaction.get(imageRef),
      transaction.get(imagesQuery),
    ]);

    if (!productSnap.exists) throw new Error('Product not found');
    if (!imageSnap.exists) throw new Error('Image not found');

    const imageData = imageSnap.data() ?? {};
    const publicId = typeof imageData.publicId === 'string' ? imageData.publicId : '';
    const secureUrl = typeof imageData.secureUrl === 'string'
      ? imageData.secureUrl
      : typeof imageData.url === 'string' ? imageData.url : '';
    const [allImageRefs, variantRefs, productRefs, categoryRefs] = await Promise.all([
      transaction.get(adminDb.collectionGroup(collections.images).where('publicId', '==', publicId)),
      secureUrl
        ? transaction.get(adminDb.collectionGroup(collections.variants).where('images', 'array-contains', secureUrl))
        : Promise.resolve(null),
      secureUrl
        ? transaction.get(adminDb.collection(collections.products).where('images', 'array-contains', secureUrl))
        : Promise.resolve(null),
      publicId
        ? transaction.get(adminDb.collection(collections.categories).where('imagePublicId', '==', publicId))
        : Promise.resolve(null),
    ]);

    const otherImageReferences = allImageRefs.docs.some((doc) => doc.ref.path !== imageRef.path);
    const hasKnownReference = otherImageReferences || Boolean(variantRefs && !variantRefs.empty) ||
      Boolean(productRefs && !productRefs.empty) || Boolean(categoryRefs && !categoryRefs.empty) ||
      containsImageReference(productSnap.data()?.images, publicId, secureUrl);

    const remainingImages = sortImageDocs(imagesSnap.docs.filter((doc) => doc.id !== imageId));
    const currentPrimary = remainingImages.find((doc) => doc.data().isPrimary === true);
    const nextPrimaryId = remainingImages.length === 0
      ? null
      : (currentPrimary ?? remainingImages[0]).id;

    for (const doc of remainingImages) {
      const shouldBePrimary = doc.id === nextPrimaryId;
      if (doc.data().isPrimary !== shouldBePrimary) {
        transaction.update(doc.ref, { isPrimary: shouldBePrimary });
      }
    }

    let cleanupJobId: string | null = null;
    if (!hasKnownReference && publicId && secureUrl) {
      const cleanupRef = adminDb.collection(collections.cloudinaryCleanup).doc();
      cleanupJobId = cleanupRef.id;
      transaction.set(cleanupRef, {
        id: cleanupRef.id,
        resourceType: 'product',
        resourceId: productId,
        imageId,
        publicId,
        secureUrl,
        status: 'pending',
        attempts: 0,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      } satisfies Omit<CloudinaryCleanupJob, 'completedAt'>);
    }

    transaction.delete(imageRef);
    return cleanupJobId;
  });
}

/** Associate a verified Cloudinary asset with a category and queue old assets. */
export async function setCategoryImage(
  categoryId: string,
  imageUrl: string,
  imagePublicId: string
): Promise<string | null> {
  const categoryRef = adminDb.collection(collections.categories).doc(categoryId);
  const cleanupJobsQuery = adminDb
    .collection(collections.cloudinaryCleanup)
    .where('publicId', '==', imagePublicId);

  return adminDb.runTransaction(async (transaction) => {
    const categorySnap = await transaction.get(categoryRef);
    const cleanupJobsSnap = await transaction.get(cleanupJobsQuery);
    if (!categorySnap.exists) throw new Error('Category not found');
    if (cleanupJobsSnap.docs.some((doc) => doc.data().status === 'pending')) {
      throw new Error('Image cleanup is pending');
    }

    const categoryData = categorySnap.data() ?? {};
    const oldPublicId = typeof categoryData.imagePublicId === 'string' ? categoryData.imagePublicId : null;
    const oldImageUrl = typeof categoryData.imageUrl === 'string' ? categoryData.imageUrl : undefined;
    if (oldPublicId === imagePublicId && oldImageUrl === imageUrl) return null;

    let cleanupJobId: string | null = null;
    if (oldPublicId && oldPublicId !== imagePublicId) {
      const cleanupRef = adminDb.collection(collections.cloudinaryCleanup).doc();
      cleanupJobId = cleanupRef.id;
      transaction.set(cleanupRef, {
        id: cleanupRef.id,
        resourceType: 'category',
        resourceId: categoryId,
        publicId: oldPublicId,
        ...(oldImageUrl && { secureUrl: oldImageUrl }),
        status: 'pending',
        attempts: 0,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      } satisfies Omit<CloudinaryCleanupJob, 'completedAt' | 'imageId'>);
    }

    transaction.update(categoryRef, {
      imageUrl,
      imagePublicId,
      updatedAt: Timestamp.now(),
    });
    return cleanupJobId;
  });
}

/** Remove the category image association and queue its asset for safe cleanup. */
export async function removeCategoryImage(categoryId: string): Promise<string | null> {
  const categoryRef = adminDb.collection(collections.categories).doc(categoryId);
  return adminDb.runTransaction(async (transaction) => {
    const categorySnap = await transaction.get(categoryRef);
    if (!categorySnap.exists) throw new Error('Category not found');

    const categoryData = categorySnap.data() ?? {};
    const oldPublicId = typeof categoryData.imagePublicId === 'string' ? categoryData.imagePublicId : null;
    const oldImageUrl = typeof categoryData.imageUrl === 'string' ? categoryData.imageUrl : undefined;
    let cleanupJobId: string | null = null;

    if (oldPublicId) {
      const cleanupRef = adminDb.collection(collections.cloudinaryCleanup).doc();
      cleanupJobId = cleanupRef.id;
      transaction.set(cleanupRef, {
        id: cleanupRef.id,
        resourceType: 'category',
        resourceId: categoryId,
        publicId: oldPublicId,
        ...(oldImageUrl && { secureUrl: oldImageUrl }),
        status: 'pending',
        attempts: 0,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      } satisfies Omit<CloudinaryCleanupJob, 'completedAt' | 'imageId'>);
    }

    transaction.update(categoryRef, {
      imageUrl: FieldValue.delete(),
      imagePublicId: FieldValue.delete(),
      updatedAt: Timestamp.now(),
    });
    return cleanupJobId;
  });
}

export type CloudinaryCleanupResult = 'completed' | 'retained' | 'pending' | 'missing';

/** Process one durable Cloudinary cleanup job outside a Firestore transaction. */
export async function processCloudinaryCleanupJob(jobId: string): Promise<CloudinaryCleanupResult> {
  const jobRef = adminDb.collection(collections.cloudinaryCleanup).doc(jobId);
  const jobSnap = await jobRef.get();
  if (!jobSnap.exists) return 'missing';

  const job = jobSnap.data() as CloudinaryCleanupJob;
  if (job.status !== 'pending') return job.status;

  if (await hasCloudinaryImageReferences(job.publicId, job.secureUrl)) {
    await jobRef.update({ status: 'retained', updatedAt: Timestamp.now() });
    return 'retained';
  }

  try {
    await deleteImage(job.publicId);
    await jobRef.update({
      status: 'completed',
      attempts: FieldValue.increment(1),
      updatedAt: Timestamp.now(),
      completedAt: Timestamp.now(),
    });
    return 'completed';
  } catch (error) {
    console.error('Cloudinary image cleanup failed; job remains pending:', error);
    await jobRef.update({
      attempts: FieldValue.increment(1),
      updatedAt: Timestamp.now(),
    });
    return 'pending';
  }
}

export async function retryPendingCloudinaryCleanup(limit = 20): Promise<{
  completed: number;
  retained: number;
  pending: number;
}> {
  const jobs = await adminDb
    .collection(collections.cloudinaryCleanup)
    .where('status', '==', 'pending')
    .limit(limit)
    .get();

  const counts = { completed: 0, retained: 0, pending: 0 };
  for (const job of jobs.docs) {
    const result = await processCloudinaryCleanupJob(job.id);
    if (result === 'completed' || result === 'retained' || result === 'pending') {
      counts[result] += 1;
    }
  }
  return counts;
}

/**
 * Set primary image for a product.
 */
export async function setPrimaryProductImage(
  productId: string,
  imageId: string
): Promise<void> {
  await updateProductImage(productId, imageId, { isPrimary: true });
}

/**
 * Update product variant stock (for inventory management).
 */
export async function updateVariantStock(
  productId: string,
  variantId: string,
  quantityChange: number,
  updatedBy = 'system'
): Promise<void> {
  const productRef = adminDb.collection(collections.products).doc(productId);
  const variantRef = adminDb
    .collection(collections.products).doc(productId).collection(collections.variants).doc(variantId);
  const inventoryRef = adminDb.collection(collections.inventory).doc(getInventoryDocId(productId, variantId));
  const movementRef = adminDb.collection(collections.inventoryMovements).doc();

  await adminDb.runTransaction(async (transaction) => {
    const productSnap = await transaction.get(productRef);
    const variantSnap = await transaction.get(variantRef);
    const inventorySnap = await transaction.get(inventoryRef);
    if (!productSnap.exists) throw new Error('Product not found');
    if (!variantSnap.exists) {
      throw new Error('Variant not found');
    }

    const variantData = variantSnap.data() ?? {};
    const inventoryData = inventorySnap.data();
    const currentStock = inventoryData?.totalStock ?? variantData.stock ?? 0;
    const reservedStock = Math.max(
      variantData.reservedStock ?? 0,
      typeof inventoryData?.reservedStock === 'number' ? inventoryData.reservedStock : 0
    );
    const newStock = currentStock + quantityChange;

    if (newStock < reservedStock) {
      throw new Error('Stock cannot be lower than reserved stock');
    }

    transaction.update(variantRef, {
      stock: newStock,
      reservedStock,
      updatedAt: Timestamp.now(),
    });
    if (productSnap.data()?.type === 'tracked_inventory') {
      transaction.set(inventoryRef, {
        productId,
        variantId,
        totalStock: newStock,
        reservedStock,
        availableStock: newStock - reservedStock,
        lowStockThreshold: Math.max(1, inventoryData?.lowStockThreshold ?? variantData.lowStockThreshold ?? 5),
        lastAdjustedAt: Timestamp.now(),
        lastAdjustedBy: updatedBy,
      });
      transaction.create(movementRef, {
        id: movementRef.id,
        productId,
        variantId,
        type: 'adjustment',
        quantity: quantityChange,
        previousStock: currentStock,
        newStock,
        referenceType: 'manual',
        createdBy: updatedBy,
        createdAt: Timestamp.now(),
      });
    }
  });
}

function aggregateStockItems(
  items: Array<{ productId: string; variantId: string; quantity: number }>
): Array<{ productId: string; variantId: string; quantity: number }> {
  const quantities = new Map<string, { productId: string; variantId: string; quantity: number }>();
  for (const item of items) {
    if (!item.productId || !item.variantId || !Number.isSafeInteger(item.quantity) || item.quantity <= 0) {
      throw new Error('Invalid stock reservation item');
    }
    const key = `${item.productId}/${item.variantId}`;
    const current = quantities.get(key);
    quantities.set(key, {
      productId: item.productId,
      variantId: item.variantId,
      quantity: (current?.quantity ?? 0) + item.quantity,
    });
  }
  return [...quantities.values()];
}

/**
 * Reserve stock for an order (transaction-safe).
 */
export async function reserveStockForOrder(
  items: Array<{ productId: string; variantId: string; quantity: number }>
): Promise<void> {
  await adminDb.runTransaction(async (transaction) => {
    const quantities = aggregateStockItems(items);
    const states = await Promise.all(quantities.map(async (item) => {
      const productRef = adminDb.collection(collections.products).doc(item.productId);
      const variantRef = productRef.collection(collections.variants).doc(item.variantId);
      const inventoryRef = adminDb.collection(collections.inventory).doc(getInventoryDocId(item.productId, item.variantId));
      const [productSnap, variantSnap, inventorySnap] = await Promise.all([
        transaction.get(productRef), transaction.get(variantRef), transaction.get(inventoryRef),
      ]);
      return {
        item,
        productSnap,
        variantRef,
        variantSnap,
        inventoryRef,
        inventorySnap,
        shouldSync: productSnap.data()?.type === 'tracked_inventory' || inventorySnap.exists,
      };
    }));

    for (const state of states) {
      if (!state.productSnap.exists || !state.variantSnap.exists) {
        throw new Error(`Variant ${state.item.variantId} not found`);
      }
      if (!state.shouldSync) continue;
      const variantData = state.variantSnap.data() ?? {};
      const inventoryData = state.inventorySnap.data();
      const totalStock = inventoryData?.totalStock ?? variantData.stock ?? 0;
      const reservedStock = inventoryData?.reservedStock ?? variantData.reservedStock ?? 0;
      if (totalStock - reservedStock < state.item.quantity) {
        throw new Error(`Insufficient stock for variant ${state.item.variantId}`);
      }
      const newReserved = reservedStock + state.item.quantity;
      const now = Timestamp.now();
      transaction.update(state.variantRef, { stock: totalStock, reservedStock: newReserved, updatedAt: now });
      transaction.set(state.inventoryRef, {
        productId: state.item.productId,
        variantId: state.item.variantId,
        totalStock,
        reservedStock: newReserved,
        availableStock: totalStock - newReserved,
        lowStockThreshold: Math.max(1, inventoryData?.lowStockThreshold ?? variantData.lowStockThreshold ?? 5),
        lastAdjustedAt: now,
        lastAdjustedBy: 'system',
      });
    }
  });
}

/**
 * Release reserved stock (e.g., order cancellation).
 */
export async function releaseReservedStock(
  items: Array<{ productId: string; variantId: string; quantity: number }>
): Promise<void> {
  await adminDb.runTransaction(async (transaction) => {
    const quantities = aggregateStockItems(items);
    const states = await Promise.all(quantities.map(async (item) => {
      const productRef = adminDb.collection(collections.products).doc(item.productId);
      const variantRef = productRef.collection(collections.variants).doc(item.variantId);
      const inventoryRef = adminDb.collection(collections.inventory).doc(getInventoryDocId(item.productId, item.variantId));
      const [productSnap, variantSnap, inventorySnap] = await Promise.all([
        transaction.get(productRef), transaction.get(variantRef), transaction.get(inventoryRef),
      ]);
      return { item, productSnap, variantRef, variantSnap, inventoryRef, inventorySnap };
    }));

    for (const state of states) {
      if (!state.variantSnap.exists) continue;
      const variantData = state.variantSnap.data() ?? {};
      const inventoryData = state.inventorySnap.data();
      const totalStock = inventoryData?.totalStock ?? variantData.stock ?? 0;
      const reservedStock = inventoryData?.reservedStock ?? variantData.reservedStock ?? 0;
      const released = Math.min(state.item.quantity, reservedStock);
      const newReserved = reservedStock - released;
      const now = Timestamp.now();
      transaction.update(state.variantRef, { stock: totalStock, reservedStock: newReserved, updatedAt: now });
      if (state.productSnap.data()?.type === 'tracked_inventory' || state.inventorySnap.exists) {
        transaction.set(state.inventoryRef, {
          productId: state.item.productId,
          variantId: state.item.variantId,
          totalStock,
          reservedStock: newReserved,
          availableStock: totalStock - newReserved,
          lowStockThreshold: Math.max(1, inventoryData?.lowStockThreshold ?? variantData.lowStockThreshold ?? 5),
          lastAdjustedAt: now,
          lastAdjustedBy: 'system',
        });
      }
    }
  });
}

/**
 * Confirm reserved stock (order confirmed).
 */
export async function confirmReservedStock(
  items: Array<{ productId: string; variantId: string; quantity: number }>
): Promise<void> {
  const transactionHandler = async function(transaction: Transaction) {
    const quantities = aggregateStockItems(items);
    const states = await Promise.all(quantities.map(async (item) => {
      const productRef = adminDb.collection(collections.products).doc(item.productId);
      const variantRef = productRef.collection(collections.variants).doc(item.variantId);
      const inventoryRef = adminDb.collection(collections.inventory).doc(getInventoryDocId(item.productId, item.variantId));
      const [productSnap, variantSnap, inventorySnap] = await Promise.all([
        transaction.get(productRef), transaction.get(variantRef), transaction.get(inventoryRef),
      ]);
      return { item, productSnap, variantRef, variantSnap, inventoryRef, inventorySnap };
    }));

    for (const state of states) {
      if (!state.variantSnap.exists) continue;
      const variantData = state.variantSnap.data() ?? {};
      const inventoryData = state.inventorySnap.data();
      const stock = inventoryData?.totalStock ?? variantData.stock ?? 0;
      const reservedStock = inventoryData?.reservedStock ?? variantData.reservedStock ?? 0;
      if (reservedStock < state.item.quantity) {
        throw new Error(`Insufficient reserved stock for variant ${state.item.variantId}`);
      }
      const totalStock = stock - state.item.quantity;
      const nextReservedStock = reservedStock - state.item.quantity;
      const now = Timestamp.now();
      transaction.update(state.variantRef, {
        stock: totalStock,
        reservedStock: nextReservedStock,
        updatedAt: now,
      });
      if (state.productSnap.data()?.type === 'tracked_inventory' || state.inventorySnap.exists) {
        transaction.set(state.inventoryRef, {
          productId: state.item.productId,
          variantId: state.item.variantId,
          totalStock,
          reservedStock: nextReservedStock,
          availableStock: totalStock - nextReservedStock,
          lowStockThreshold: Math.max(1, inventoryData?.lowStockThreshold ?? variantData.lowStockThreshold ?? 5),
          lastAdjustedAt: now,
          lastAdjustedBy: 'system',
        });
      }
    }
  };

  await adminDb.runTransaction(transactionHandler);
}
