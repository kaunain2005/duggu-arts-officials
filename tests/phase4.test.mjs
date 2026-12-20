import test from 'node:test';
import assert from 'node:assert/strict';
import {
  categoryDeleteSchema,
  categoryCreateSchema,
  categoryListQuerySchema,
  categoryReorderSchema,
  categoryUpdateSchema,
  productCreateSchema,
  productImageMetadataSchema,
  productUpdateSchema,
  publicProductListQuerySchema,
  publicProductSlugSchema,
} from '../lib/validation/schemas.ts';
import {
  generateSlugFromName,
  getCategoryImagePublicId,
  getProductFolderPath,
  getVariantFolderPath,
} from '../lib/cloudinary/folders.ts';

const validProduct = {
  name: 'Handmade Rose Bouquet',
  description: 'A handmade bouquet',
  categoryId: 'category-1',
  basePrice: 1500,
};

test('product creation applies defaults and rejects protected or unknown fields', () => {
  const parsed = productCreateSchema.parse(validProduct);
  assert.equal(parsed.status, 'draft');
  assert.deepEqual(parsed.variants, []);
  assert.equal(productCreateSchema.safeParse({ ...validProduct, id: 'client-id' }).success, false);
  assert.equal(productCreateSchema.safeParse({ ...validProduct, slug: '../bad' }).success, false);
});

test('product updates reject protected fields and nested variant mass assignment', () => {
  assert.equal(productUpdateSchema.safeParse({ isFeatured: true }).success, true);
  assert.equal(productUpdateSchema.safeParse({ id: 'product-2' }).success, false);
  assert.equal(productUpdateSchema.safeParse({ variants: [{ id: 'variant-2', stock: 100 }] }).success, false);
  assert.equal(productUpdateSchema.safeParse({}).success, false);
});

test('public product filters coerce query strings and constrain price sorting', () => {
  const result = publicProductListQuerySchema.parse({ isFeatured: 'false', minPrice: '100', sortBy: 'basePrice' });
  assert.equal(result.isFeatured, false);
  assert.equal(result.minPrice, 100);
  assert.equal(publicProductListQuerySchema.safeParse({ minPrice: '100' }).success, false);
  assert.equal(publicProductListQuerySchema.safeParse({ minPrice: '400', maxPrice: '100', sortBy: 'basePrice' }).success, false);
});

test('public product slugs accept safe slugs and reject path input', () => {
  assert.equal(publicProductSlugSchema.safeParse('handmade-rose-bouquet').success, true);
  assert.equal(publicProductSlugSchema.safeParse('../private').success, false);
});

test('category updates reject internal fields and category list parses booleans', () => {
  assert.equal(categoryUpdateSchema.safeParse({ name: 'Bouquets' }).success, true);
  assert.equal(categoryUpdateSchema.safeParse({ productCount: 900 }).success, false);
  assert.equal(categoryUpdateSchema.safeParse({ id: 'other-category' }).success, false);
  assert.equal(categoryCreateSchema.safeParse({ name: 'Bouquets', productCount: 900 }).success, false);
  assert.equal(categoryListQuerySchema.parse({ isActive: 'false' }).isActive, false);
});

test('category reorder rejects duplicate IDs and category delete parses product IDs', () => {
  assert.equal(categoryReorderSchema.safeParse({ categories: [{ id: 'a', sortOrder: 1 }] }).success, true);
  assert.equal(categoryReorderSchema.safeParse({ categories: [{ id: 'a', sortOrder: 1 }, { id: 'a', sortOrder: 2 }] }).success, false);
  assert.deepEqual(categoryDeleteSchema.parse({ reassignProductIds: 'p1, p2' }).reassignProductIds, ['p1', 'p2']);
});

test('image metadata requires owned upload identifiers but excludes server metadata', () => {
  const metadata = { publicId: 'duggu-arts/products/flowers/roses-c1/p1/image-a', secureUrl: 'https://res.cloudinary.com/demo/image/upload/image-a.jpg' };
  assert.equal(productImageMetadataSchema.safeParse(metadata).success, true);
  assert.equal(productImageMetadataSchema.safeParse({ ...metadata, productId: 'p2' }).success, false);
});

test('Cloudinary folder generators preserve product and variant ownership paths', () => {
  const category = { id: 'c1', slug: 'roses', type: 'flowers' };
  assert.equal(getProductFolderPath(category, 'p1'), 'duggu-arts/products/flowers/roses-c1/p1/');
  assert.equal(getVariantFolderPath(category, 'p1', 'v1'), 'duggu-arts/products/flowers/roses-c1/p1/variants/v1/');
  assert.equal(getCategoryImagePublicId('flowers', 'c1', 'front.png'), 'duggu-arts/categories/flowers/c1/front');
  assert.equal(generateSlugFromName('Handmade Rose Bouquet'), 'handmade-rose-bouquet');
});
