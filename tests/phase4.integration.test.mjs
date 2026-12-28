import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { registerHooks } from 'node:module';
import { NextRequest } from 'next/server.js';
import { Writable } from 'node:stream';

// Keep route integration tests isolated from developer and production credentials.
process.env.NODE_ENV = 'test';
process.env.WHATSAPP_BUSINESS_NUMBER = '15550001111';

const projectRoot = path.resolve(import.meta.dirname, '..');
const resolveTsPath = (basePath) => {
  const filePath = `${basePath}.ts`;
  if (fs.existsSync(filePath)) return filePath;
  const indexPath = path.join(basePath, 'index.ts');
  if (fs.existsSync(indexPath)) return indexPath;
  throw new Error(`Cannot resolve TypeScript test import: ${basePath}`);
};
const withoutConsoleError = async (callback) => {
  const original = console.error;
  console.error = () => {};
  try {
    return await callback();
  } finally {
    console.error = original;
  }
};

class MemorySnapshot {
  constructor(ref, value) {
    this.ref = ref;
    this.id = ref.id;
    this.value = value;
    this.exists = value !== undefined;
  }
  data() {
    return this.value === undefined ? undefined : structuredClone(this.value);
  }
}

class MemoryQuery {
  constructor(
    db,
    collectionPath,
    collectionGroupName = null,
    filters = [],
    max = Infinity,
    sort = null,
    cursor = null
  ) {
    Object.assign(this, { db, collectionPath, collectionGroupName, filters, max, sort, cursor });
  }
  where(field, operator, value) {
    return new MemoryQuery(
      this.db,
      this.collectionPath,
      this.collectionGroupName,
      [...this.filters, [field, operator, value]],
      this.max,
      this.sort,
      this.cursor
    );
  }
  limit(max) {
    return new MemoryQuery(
      this.db,
      this.collectionPath,
      this.collectionGroupName,
      this.filters,
      max,
      this.sort,
      this.cursor
    );
  }
  orderBy(field, direction = 'asc') {
    return new MemoryQuery(
      this.db,
      this.collectionPath,
      this.collectionGroupName,
      this.filters,
      this.max,
      [field, direction],
      this.cursor
    );
  }
  startAfter(snapshot) {
    return new MemoryQuery(
      this.db,
      this.collectionPath,
      this.collectionGroupName,
      this.filters,
      this.max,
      this.sort,
      snapshot.id
    );
  }
  async get() {
    const matches = [];
    for (const [docPath, data] of this.db.documents) {
      const segments = docPath.split('/');
      const inCollection = this.collectionGroupName
        ? segments.at(-2) === this.collectionGroupName
        : docPath.startsWith(`${this.collectionPath}/`) &&
          segments.length === this.collectionPath.split('/').length + 1;
      if (!inCollection) continue;
      const accepted = this.filters.every(([field, operator, value]) => {
        const actual = data[field];
        if (operator === '==') return actual === value;
        if (operator === 'array-contains') return Array.isArray(actual) && actual.includes(value);
        if (operator === 'array-contains-any')
          return Array.isArray(actual) && value.some((item) => actual.includes(item));
        if (operator === '>=') return actual >= value;
        if (operator === '<=') return actual <= value;
        if (operator === '>') return actual > value;
        if (operator === '<') return actual < value;
        return false;
      });
      if (!accepted) continue;
      const ref = new MemoryDocumentReference(this.db, docPath);
      matches.push(new MemorySnapshot(ref, data));
    }
    if (this.sort) {
      const [field, direction] = this.sort;
      matches.sort(
        (left, right) =>
          (left.data()[field] > right.data()[field]
            ? 1
            : left.data()[field] < right.data()[field]
              ? -1
              : 0) * (direction === 'desc' ? -1 : 1)
      );
    }
    const cursorIndex = this.cursor
      ? matches.findIndex((snapshot) => snapshot.id === this.cursor)
      : -1;
    const docs =
      this.cursor && cursorIndex >= 0
        ? matches.slice(cursorIndex + 1, cursorIndex + 1 + this.max)
        : matches.slice(0, this.max);
    return { docs, empty: docs.length === 0, size: docs.length };
  }
}

class MemoryDocumentReference {
  constructor(db, docPath) {
    this.db = db;
    this.path = docPath;
    this.id = docPath.split('/').at(-1);
  }
  collection(name) {
    return new MemoryCollectionReference(this.db, `${this.path}/${name}`);
  }
  async get() {
    return new MemorySnapshot(this, this.db.documents.get(this.path));
  }
  async update(data) {
    this.db.apply('update', this, data);
  }
  async set(data) {
    this.db.apply('set', this, data);
  }
  async delete() {
    this.db.apply('delete', this);
  }
}

class MemoryCollectionReference extends MemoryQuery {
  constructor(db, collectionPath) {
    super(db, collectionPath);
    this.path = collectionPath;
  }
  doc(id = `generated-${++this.db.nextId}`) {
    return new MemoryDocumentReference(this.db, `${this.path}/${id}`);
  }
}

class MemoryFirestore {
  constructor() {
    this.documents = new Map();
    this.nextId = 0;
  }
  collection(name) {
    return new MemoryCollectionReference(this, name);
  }
  collectionGroup(name) {
    return new MemoryQuery(this, null, name);
  }
  seed(docPath, value) {
    this.documents.set(docPath, structuredClone(value));
  }
  apply(operation, ref, data) {
    if (operation === 'delete') {
      this.documents.delete(ref.path);
      return;
    }
    if (operation === 'create' && this.documents.has(ref.path))
      throw new Error('Document already exists');
    if (operation === 'update' && !this.documents.has(ref.path))
      throw new Error('Document does not exist');
    this.documents.set(
      ref.path,
      operation === 'update' || operation === 'set'
        ? { ...(this.documents.get(ref.path) ?? {}), ...structuredClone(data) }
        : structuredClone(data)
    );
  }
  async runTransaction(callback) {
    const writes = [];
    const transaction = {
      get: async (target) =>
        target instanceof MemoryDocumentReference ? target.get() : target.get(),
      create: (ref, data) => writes.push(['create', ref, data]),
      set: (ref, data) => writes.push(['set', ref, data]),
      update: (ref, data) => writes.push(['update', ref, data]),
      delete: (ref) => writes.push(['delete', ref]),
    };
    const result = await callback(transaction);
    for (const [operation, ref, data] of writes) this.apply(operation, ref, data);
    return result;
  }
  batch() {
    const writes = [];
    return {
      update: (ref, data) => writes.push([ref, data]),
      commit: async () => {
        for (const [ref, data] of writes) this.apply('update', ref, data);
      },
    };
  }
}

const adminDbProxy = {
  collection: (...args) => globalThis.__phase4Mocks.db.collection(...args),
  collectionGroup: (...args) => globalThis.__phase4Mocks.db.collectionGroup(...args),
  runTransaction: (...args) => globalThis.__phase4Mocks.db.runTransaction(...args),
  batch: (...args) => globalThis.__phase4Mocks.db.batch(...args),
};

globalThis.__phase4Mocks = {
  db: new MemoryFirestore(),
  adminDb: adminDbProxy,
  requireAdmin: async () => ({ uid: 'admin-test', role: 'admin' }),
  requireAuth: async () => ({ uid: 'customer-test', role: 'customer' }),
  cloudinaryConfigured: true,
  uploadCloudinaryImage: async (_bytes, folder, publicId) => ({
    public_id: publicId,
    secure_url: `https://res.cloudinary.com/test/image/upload/${publicId}.png`,
    resource_type: 'image',
    type: 'upload',
    width: 100,
    height: 100,
    format: 'png',
    bytes: 512,
    folder,
  }),
  getCloudinaryImageResource: async (publicId) => ({
    public_id: publicId,
    secure_url: `https://res.cloudinary.com/test/image/upload/${publicId}.png`,
    resource_type: 'image',
    type: 'upload',
    width: 100,
    height: 100,
    format: 'png',
    bytes: 512,
  }),
  deleteImage: async () => {},
  cloudinaryV2: {
    config() {},
    uploader: {
      upload_stream: () => {
        throw new Error('Cloudinary stream mock not configured');
      },
      destroy: async () => ({ result: 'ok' }),
    },
    api: {
      resource: async () => ({}),
      resources: async () => ({ resources: [] }),
      delete_resources: async () => ({}),
    },
  },
};

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'next/server') return nextResolve('next/server.js', context);
    if (specifier === 'server-only') {
      return { url: 'data:text/javascript,', shortCircuit: true };
    }
    if (specifier === 'firebase-admin/firestore') {
      return {
        url: `data:text/javascript,${encodeURIComponent(`
          export class Timestamp { static now() { return new Date(); } static fromDate(value) { return value; } static fromMillis(value) { return new Date(value); } }
          export const FieldValue = { serverTimestamp: () => new Date(), increment: (value) => ({ __increment: value }), arrayUnion: (...values) => values, arrayRemove: (...values) => values, delete: () => ({ __delete: true }) };
          export const CollectionReference = undefined;
          export const DocumentReference = undefined;
          export const DocumentSnapshot = undefined;
          export const Query = undefined;
          export const WriteBatch = undefined;
          export const WithFieldValue = undefined;
          export const DocumentData = undefined;
          export const WhereFilterOp = undefined;
          export const Transaction = undefined;
        `)}`,
        shortCircuit: true,
      };
    }
    if (specifier === 'cloudinary') {
      return {
        url: `data:text/javascript,${encodeURIComponent('export const v2 = globalThis.__phase4Mocks.cloudinaryV2;')}`,
        shortCircuit: true,
      };
    }
    if (specifier === '@/lib/firebase/auth') {
      return {
        url: `data:text/javascript,${encodeURIComponent(`
          export const requireAdmin = (...args) => globalThis.__phase4Mocks.requireAdmin(...args);
          export const requireAuth = (...args) => globalThis.__phase4Mocks.requireAuth(...args);
        `)}`,
        shortCircuit: true,
      };
    }
    if (specifier === '@/lib/firebase/admin') {
      return {
        url: `data:text/javascript,${encodeURIComponent(`
          export const getAdminDb = () => globalThis.__phase4Mocks.adminDb;
          export const getAdminAuth = () => globalThis.__phase4Mocks.adminAuth;
        `)}`,
        shortCircuit: true,
      };
    }
    if (specifier === '@/lib/types') {
      return {
        url: `data:text/javascript,${encodeURIComponent(`
          export const Category = undefined;
          export const Product = undefined;
          export const ProductVariant = undefined;
          export const ProductImage = undefined;
          export const InventoryItem = undefined;
          export const InventoryMovement = undefined;
          export const Order = undefined;
          export const OrderStatus = undefined;
          export const OrderStatusHistory = undefined;
        `)}`,
        shortCircuit: true,
      };
    }
    if (specifier === '@/lib/cloudinary/server') {
      return {
        url: `data:text/javascript,${encodeURIComponent(`
          export const isCloudinaryConfigured = () => globalThis.__phase4Mocks.cloudinaryConfigured;
          export const uploadCloudinaryImage = (...args) => globalThis.__phase4Mocks.uploadCloudinaryImage(...args);
          export const getCloudinaryImageResource = (...args) => globalThis.__phase4Mocks.getCloudinaryImageResource(...args);
          export const deleteImage = (...args) => globalThis.__phase4Mocks.deleteImage(...args);
          export class CloudinaryImageNotFoundError extends Error {}
        `)}`,
        shortCircuit: true,
      };
    }
    if (specifier.startsWith('@/')) {
      return nextResolve(
        pathToFileURL(resolveTsPath(path.join(projectRoot, specifier.slice(2)))).href,
        context
      );
    }
    if ((specifier.startsWith('./') || specifier.startsWith('../')) && !path.extname(specifier)) {
      const parentPath = fileURLToPath(context.parentURL);
      return nextResolve(
        pathToFileURL(resolveTsPath(path.resolve(path.dirname(parentPath), specifier))).href,
        context
      );
    }
    return nextResolve(specifier, context);
  },
});

test('real category route enforces authentication and schema validation', async () => {
  const route = await import('../app/api/admin/categories/route.ts');
  globalThis.__phase4Mocks.requireAdmin = async () => {
    throw new Error('UNAUTHENTICATED');
  };
  const denied = await route.POST(
    new NextRequest('http://localhost/api/admin/categories', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Flowers' }),
    })
  );
  assert.equal(denied.status, 401);

  globalThis.__phase4Mocks.requireAdmin = async () => ({ uid: 'admin-test', role: 'admin' });
  const invalid = await route.POST(
    new NextRequest('http://localhost/api/admin/categories', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Flowers', productCount: 99 }),
    })
  );
  assert.equal(invalid.status, 422);

  globalThis.__phase4Mocks.db = new MemoryFirestore();
  const created = await route.POST(
    new NextRequest('http://localhost/api/admin/categories', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Flowers', type: 'flowers' }),
    })
  );
  assert.equal(created.status, 201);
  const payload = await created.json();
  assert.ok(globalThis.__phase4Mocks.db.documents.has(`categories/${payload.data.id}`));
  assert.equal(
    globalThis.__phase4Mocks.db.documents.get(`categories/${payload.data.id}`).productCount,
    0
  );
  const categoryId = payload.data.id;
  const categoryList = await route.GET(
    new NextRequest('http://localhost/api/admin/categories?limit=10')
  );
  assert.equal(categoryList.status, 200);
  assert.equal((await categoryList.json()).data.length, 1);
  globalThis.__phase4Mocks.db.seed('categories/c2', {
    id: 'c2',
    name: 'Crafts',
    slug: 'crafts',
    type: 'crafts',
    isActive: true,
    productCount: 0,
    sortOrder: 1,
  });
  const reorder = await (
    await import('../app/api/admin/categories/reorder/route.ts')
  ).POST(
    new NextRequest('http://localhost/api/admin/categories/reorder', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        categories: [
          { id: categoryId, sortOrder: 4 },
          { id: 'c2', sortOrder: 3 },
        ],
      }),
    })
  );
  assert.equal(reorder.status, 200);
  assert.equal(globalThis.__phase4Mocks.db.documents.get(`categories/${categoryId}`).sortOrder, 4);
  const categoryRoute = await import('../app/api/admin/categories/[id]/route.ts');
  const renamed = await categoryRoute.PATCH(
    new NextRequest(`http://localhost/api/admin/categories/${categoryId}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ newSlug: 'flower-gifts' }),
    }),
    { params: Promise.resolve({ id: categoryId }) }
  );
  assert.equal(renamed.status, 200);
  assert.equal(
    globalThis.__phase4Mocks.db.documents.get(`categories/${categoryId}`).slug,
    'flower-gifts'
  );
  const deleted = await categoryRoute.DELETE(
    new NextRequest(`http://localhost/api/admin/categories/${categoryId}`, { method: 'DELETE' }),
    {
      params: Promise.resolve({ id: categoryId }),
    }
  );
  assert.equal(deleted.status, 200);
});

test('all Phase 4 admin handlers reject unauthenticated or non-admin requests', async () => {
  const handlers = [
    ['../app/api/admin/categories/route.ts', 'GET'],
    ['../app/api/admin/categories/route.ts', 'POST'],
    ['../app/api/admin/categories/[id]/route.ts', 'PATCH'],
    ['../app/api/admin/categories/[id]/route.ts', 'DELETE'],
    ['../app/api/admin/categories/reorder/route.ts', 'POST'],
    ['../app/api/admin/categories/[id]/image/route.ts', 'PUT'],
    ['../app/api/admin/categories/[id]/image/route.ts', 'DELETE'],
    ['../app/api/admin/products/route.ts', 'GET'],
    ['../app/api/admin/products/route.ts', 'POST'],
    ['../app/api/admin/products/[id]/route.ts', 'GET'],
    ['../app/api/admin/products/[id]/route.ts', 'PATCH'],
    ['../app/api/admin/products/[id]/route.ts', 'DELETE'],
    ['../app/api/admin/products/[id]/variants/route.ts', 'GET'],
    ['../app/api/admin/products/[id]/variants/route.ts', 'POST'],
    ['../app/api/admin/products/[id]/variants/[variantId]/route.ts', 'PATCH'],
    ['../app/api/admin/products/[id]/variants/[variantId]/route.ts', 'DELETE'],
    ['../app/api/admin/products/[id]/images/route.ts', 'GET'],
    ['../app/api/admin/products/[id]/images/route.ts', 'POST'],
    ['../app/api/admin/products/[id]/images/[imageId]/route.ts', 'PATCH'],
    ['../app/api/admin/products/[id]/images/[imageId]/route.ts', 'DELETE'],
    ['../app/api/admin/media/cleanup/route.ts', 'POST'],
    ['../app/api/upload/signed-url/route.ts', 'POST'],
    ['../app/api/admin/orders/route.ts', 'GET'],
    ['../app/api/admin/orders/[id]/route.ts', 'PATCH'],
  ];
  globalThis.__phase4Mocks.requireAdmin = async () => {
    throw new Error('UNAUTHENTICATED');
  };
  for (const [modulePath, method] of handlers) {
    const route = await import(modulePath);
    const request = new NextRequest(
      `http://localhost${modulePath.includes('/upload/') ? '/api/upload/signed-url' : '/api/test'}`,
      { method }
    );
    const context = { params: Promise.resolve({ id: 'p1', imageId: 'i1', variantId: 'v1' }) };
    const response = await route[method](request, context);
    assert.equal(response.status, 401, `${method} ${modulePath}`);
  }
  globalThis.__phase4Mocks.requireAdmin = async () => {
    throw new Error('FORBIDDEN');
  };
  for (const [modulePath, method] of handlers) {
    const route = await import(modulePath);
    const request = new NextRequest(
      `http://localhost${modulePath.includes('/upload/') ? '/api/upload/signed-url' : '/api/test'}`,
      { method }
    );
    const context = { params: Promise.resolve({ id: 'p1', imageId: 'i1', variantId: 'v1' }) };
    const response = await route[method](request, context);
    assert.equal(response.status, 403, `${method} ${modulePath}`);
  }
});

test('Phase 4 handlers reject invalid query and body inputs before database writes', async () => {
  globalThis.__phase4Mocks.requireAdmin = async () => ({ uid: 'admin-test', role: 'admin' });
  const invalidCases = [
    [
      '../app/api/admin/categories/route.ts',
      'GET',
      'http://localhost/api/admin/categories?limit=0',
    ],
    [
      '../app/api/admin/categories/route.ts',
      'POST',
      'http://localhost/api/admin/categories',
      { name: 'Flowers', productCount: 7 },
    ],
    [
      '../app/api/admin/categories/reorder/route.ts',
      'POST',
      'http://localhost/api/admin/categories/reorder',
      {
        categories: [
          { id: 'c1', sortOrder: 1 },
          { id: 'c1', sortOrder: 2 },
        ],
      },
    ],
    ['../app/api/admin/products/route.ts', 'GET', 'http://localhost/api/admin/products?limit=0'],
    ['../app/api/admin/products/route.ts', 'POST', 'http://localhost/api/admin/products', {}],
    [
      '../app/api/admin/products/[id]/route.ts',
      'PATCH',
      'http://localhost/api/admin/products/p1',
      {},
    ],
    [
      '../app/api/admin/products/[id]/variants/route.ts',
      'POST',
      'http://localhost/api/admin/products/p1/variants',
      {},
    ],
    [
      '../app/api/admin/products/[id]/variants/[variantId]/route.ts',
      'PATCH',
      'http://localhost/api/admin/products/p1/variants/v1',
      {},
    ],
    [
      '../app/api/admin/products/[id]/images/route.ts',
      'POST',
      'http://localhost/api/admin/products/p1/images',
      {},
    ],
    [
      '../app/api/admin/categories/[id]/image/route.ts',
      'PUT',
      'http://localhost/api/admin/categories/c1/image',
      {},
    ],
    [
      '../app/api/admin/media/cleanup/route.ts',
      'POST',
      'http://localhost/api/admin/media/cleanup?limit=0',
    ],
    ['../app/api/admin/orders/route.ts', 'GET', 'http://localhost/api/admin/orders?limit=0'],
    ['../app/api/admin/orders/[id]/route.ts', 'PATCH', 'http://localhost/api/admin/orders/o1', {}],
  ];
  for (const [modulePath, method, url, body] of invalidCases) {
    const route = await import(modulePath);
    const hasBody = body !== undefined;
    const request = new NextRequest(url, {
      method,
      ...(hasBody && {
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
    });
    const response = await route[method](request, {
      params: Promise.resolve({ id: 'p1', variantId: 'v1' }),
    });
    assert.ok([400, 422].includes(response.status), `${method} ${modulePath}: ${response.status}`);
  }
  globalThis.__phase4Mocks.requireAuth = async () => ({
    uid: 'customer-test',
    email: 'customer@example.test',
    role: 'customer',
  });
  const customerOrders = await import('../app/api/orders/route.ts');
  const invalidOrder = await customerOrders.POST(
    new NextRequest('http://localhost/api/orders', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ items: [], idempotencyKey: '' }),
    })
  );
  assert.equal(invalidOrder.status, 422);
});

test('WhatsApp checkout creates an idempotent unpaid order using server product pricing', async () => {
  const previousNumber = process.env.WHATSAPP_BUSINESS_NUMBER;
  process.env.WHATSAPP_BUSINESS_NUMBER = '15550001111';
  try {
    const db = new MemoryFirestore();
    globalThis.__phase4Mocks.db = db;
    globalThis.__phase4Mocks.requireAuth = async () => ({
      uid: 'customer-test',
      email: 'customer@example.test',
      role: 'customer',
    });
    db.seed('products/p1', {
      id: 'p1',
      name: 'Rose Gift',
      slug: 'rose-gift',
      status: 'published',
      type: 'made_to_order',
      basePrice: 999,
    });
    db.seed('products/p1/variants/v1', { id: 'v1', name: 'Single', isActive: true, price: 1200 });
    const route = await import('../app/api/orders/route.ts');
    const request = () =>
      new NextRequest('http://localhost/api/orders', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          items: [{ productId: 'p1', variantId: 'v1', quantity: 2 }],
          idempotencyKey: 'checkout-key-1',
          shippingAddress: {
            label: 'home',
            fullName: 'Test Customer',
            phone: '+919876543210',
            addressLine1: '1 Test Lane',
            city: 'Pune',
            state: 'Maharashtra',
            pincode: '411001',
            country: 'India',
          },
        }),
      });
    const created = await route.POST(request());
    assert.equal(created.status, 201);
    const payload = await created.json();
    assert.equal(payload.data.status, 'pending');
    assert.equal(payload.data.paymentStatus, 'pending');
    assert.match(payload.data.whatsappUrl, /^https:\/\/wa\.me\/15550001111\?/);
    const order = db.documents.get(`orders/${payload.data.orderId}`);
    assert.equal(order.total, 2400);
    assert.equal(order.items[0].unitPrice, 1200);
    db.seed('orders/wa_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', {
      id: 'wa_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      userId: 'another-customer',
      status: 'pending',
      paymentStatus: 'pending',
      total: 500,
    });
    globalThis.__phase4Mocks.requireAuth = async () => ({ uid: 'customer-test', role: 'customer' });
    const customerOrders = await route.GET(new NextRequest('http://localhost/api/orders?limit=10'));
    assert.equal(customerOrders.status, 200);
    assert.deepEqual(
      (await customerOrders.json()).data.map((item) => item.id),
      [payload.data.orderId]
    );
    const customerOrderRoute = await import('../app/api/orders/[id]/route.ts');
    const ownOrder = await customerOrderRoute.GET(
      new NextRequest(`http://localhost/api/orders/${payload.data.orderId}`),
      {
        params: Promise.resolve({ id: payload.data.orderId }),
      }
    );
    assert.equal(ownOrder.status, 200);
    const someoneElseOrder = await customerOrderRoute.GET(
      new NextRequest('http://localhost/api/orders/wa_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'),
      {
        params: Promise.resolve({ id: 'wa_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' }),
      }
    );
    assert.equal(someoneElseOrder.status, 404);
    globalThis.__phase4Mocks.requireAdmin = async () => ({ uid: 'admin-test', role: 'admin' });
    const adminRoute = await import('../app/api/admin/orders/[id]/route.ts');
    const paymentUpdate = await adminRoute.PATCH(
      new NextRequest(`http://localhost/api/admin/orders/${payload.data.orderId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ paymentStatus: 'paid' }),
      }),
      { params: Promise.resolve({ id: payload.data.orderId }) }
    );
    assert.equal(paymentUpdate.status, 200);
    assert.equal(db.documents.get(`orders/${payload.data.orderId}`).paymentStatus, 'paid');
    assert.equal(db.documents.get(`orders/${payload.data.orderId}`).status, 'pending');
    const progressUpdate = await adminRoute.PATCH(
      new NextRequest(`http://localhost/api/admin/orders/${payload.data.orderId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ progress: 'in_progress' }),
      }),
      { params: Promise.resolve({ id: payload.data.orderId }) }
    );
    assert.equal(progressUpdate.status, 200);
    assert.equal(db.documents.get(`orders/${payload.data.orderId}`).status, 'preparing');
    assert.equal(db.documents.get(`orders/${payload.data.orderId}`).paymentStatus, 'paid');
    const retried = await route.POST(request());
    assert.equal(retried.status, 200);
    assert.equal(
      [...db.documents.entries()].filter(
        ([key, value]) => key.startsWith('orders/') && value.idempotencyKey === 'checkout-key-1'
      ).length,
      1
    );
  } finally {
    if (previousNumber === undefined) delete process.env.WHATSAPP_BUSINESS_NUMBER;
    else process.env.WHATSAPP_BUSINESS_NUMBER = previousNumber;
  }
});

test('product and variant APIs persist product state and enforce inventory-backed deletion safeguards', async () => {
  globalThis.__phase4Mocks.requireAdmin = async () => ({ uid: 'admin-test', role: 'admin' });
  const db = new MemoryFirestore();
  globalThis.__phase4Mocks.db = db;
  db.seed('categories/c1', {
    id: 'c1',
    name: 'Flowers',
    type: 'flowers',
    slug: 'flowers',
    isActive: true,
    productCount: 0,
  });
  const products = await import('../app/api/admin/products/route.ts');
  const productRoute = await import('../app/api/admin/products/[id]/route.ts');
  const variants = await import('../app/api/admin/products/[id]/variants/route.ts');
  const variantRoute = await import('../app/api/admin/products/[id]/variants/[variantId]/route.ts');

  const created = await products.POST(
    new NextRequest('http://localhost/api/admin/products', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Rose Gift',
        description: 'Handmade roses',
        categoryId: 'c1',
        type: 'tracked_inventory',
        basePrice: 500,
        sku: 'api-product',
        variants: [{ name: 'Small', price: 500, stock: 4, sku: 'api-small' }],
      }),
    })
  );
  assert.equal(created.status, 201);
  const productId = (await created.json()).data.id;
  assert.equal(db.documents.get('categories/c1').productCount, 1);
  const productList = await products.GET(new NextRequest('http://localhost/api/admin/products'));
  assert.equal(productList.status, 200);
  assert.equal((await productList.json()).data.length, 1);

  const productGet = await productRoute.GET(
    new NextRequest(`http://localhost/api/admin/products/${productId}`),
    { params: Promise.resolve({ id: productId }) }
  );
  assert.equal(productGet.status, 200);
  assert.equal((await productGet.json()).data.variants.length, 1);
  const productPatch = await productRoute.PATCH(
    new NextRequest(`http://localhost/api/admin/products/${productId}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Rose Gift Updated', newSlug: 'rose-gift-updated' }),
    }),
    { params: Promise.resolve({ id: productId }) }
  );
  assert.equal(productPatch.status, 200);
  assert.equal(db.documents.get(`products/${productId}`).slug, 'rose-gift-updated');
  db.seed('categories/c2', {
    id: 'c2',
    name: 'Bouquets',
    type: 'bouquets',
    slug: 'bouquets',
    isActive: true,
    productCount: 0,
  });
  const moved = await productRoute.PATCH(
    new NextRequest(`http://localhost/api/admin/products/${productId}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ categoryId: 'c2' }),
    }),
    { params: Promise.resolve({ id: productId }) }
  );
  assert.equal(moved.status, 200);
  assert.equal(db.documents.get('categories/c1').productCount, 0);
  assert.equal(db.documents.get('categories/c2').productCount, 1);

  const variantCreated = await variants.POST(
    new NextRequest(`http://localhost/api/admin/products/${productId}/variants`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Large', price: 900, stock: 6, sku: 'api-large' }),
    }),
    { params: Promise.resolve({ id: productId }) }
  );
  assert.equal(variantCreated.status, 201);
  const variantId = (await variantCreated.json()).data.id;
  const variantPatch = await variantRoute.PATCH(
    new NextRequest(`http://localhost/api/admin/products/${productId}/variants/${variantId}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ stock: 7, sku: 'api-large-updated' }),
    }),
    { params: Promise.resolve({ id: productId, variantId }) }
  );
  assert.equal(variantPatch.status, 200);
  assert.equal(
    db.documents.get(`products/${productId}/variants/${variantId}`).sku,
    'API-LARGE-UPDATED'
  );
  const variantDeleteBlocked = await variantRoute.DELETE(
    new NextRequest(`http://localhost/api/admin/products/${productId}/variants/${variantId}`, {
      method: 'DELETE',
    }),
    {
      params: Promise.resolve({ id: productId, variantId }),
    }
  );
  assert.equal(variantDeleteBlocked.status, 409);
  const variantList = await variants.GET(
    new NextRequest(`http://localhost/api/admin/products/${productId}/variants`),
    { params: Promise.resolve({ id: productId }) }
  );
  assert.equal((await variantList.json()).data.length, 2);
  const deleted = await productRoute.DELETE(
    new NextRequest(`http://localhost/api/admin/products/${productId}`, { method: 'DELETE' }),
    {
      params: Promise.resolve({ id: productId }),
    }
  );
  assert.equal(deleted.status, 200);
  assert.equal(db.documents.has(`products/${productId}`), false);
  assert.equal(db.documents.get('categories/c2').productCount, 0);
  assert.equal(db.documents.has('slugRegistry/rose-gift-updated'), false);
  assert.equal(db.documents.has('skuRegistry/API-PRODUCT'), false);
});

test('multipart uploads enforce request size, file size, MIME type, and Cloudinary failures', async () => {
  const route = await import('../app/api/upload/signed-url/route.ts');
  globalThis.__phase4Mocks.requireAdmin = async () => ({ uid: 'admin-test', role: 'admin' });

  const missingLength = await route.POST(
    new NextRequest('http://localhost/api/upload/signed-url', { method: 'POST' })
  );
  assert.equal(missingLength.status, 411);

  const invalidForm = new FormData();
  invalidForm.set('file', new File(['bad'], 'bad.txt', { type: 'text/plain' }));
  invalidForm.set('targetType', 'category');
  invalidForm.set('categoryId', 'c1');
  const invalidType = await route.POST(
    new NextRequest('http://localhost/api/upload/signed-url', {
      method: 'POST',
      body: invalidForm,
      headers: { 'content-length': '1000' },
    })
  );
  assert.equal(invalidType.status, 415);

  const tooLargeForm = new FormData();
  tooLargeForm.set(
    'file',
    new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'big.png', { type: 'image/png' })
  );
  tooLargeForm.set('targetType', 'category');
  tooLargeForm.set('categoryId', 'c1');
  const tooLarge = await route.POST(
    new NextRequest('http://localhost/api/upload/signed-url', {
      method: 'POST',
      body: tooLargeForm,
      headers: { 'content-length': String(10 * 1024 * 1024 + 2000) },
    })
  );
  assert.equal(tooLarge.status, 413);

  globalThis.__phase4Mocks.db = new MemoryFirestore();
  globalThis.__phase4Mocks.db.seed('categories/c1', {
    type: 'flowers',
    slug: 'roses',
    isActive: true,
  });
  globalThis.__phase4Mocks.uploadCloudinaryImage = async () => {
    throw new Error('mock Cloudinary unavailable');
  };
  const uploadForm = new FormData();
  uploadForm.set('file', new File(['image'], 'rose.png', { type: 'image/png' }));
  uploadForm.set('targetType', 'category');
  uploadForm.set('categoryId', 'c1');
  const uploadFailure = await withoutConsoleError(() =>
    route.POST(
      new NextRequest('http://localhost/api/upload/signed-url', {
        method: 'POST',
        body: uploadForm,
        headers: { 'content-length': '1000' },
      })
    )
  );
  assert.equal(uploadFailure.status, 500);

  globalThis.__phase4Mocks.uploadCloudinaryImage = async (_bytes, folder, publicId) => ({
    public_id: publicId,
    secure_url: `https://res.cloudinary.com/test/image/upload/${publicId}.png`,
    resource_type: 'image',
    type: 'upload',
    width: 80,
    height: 80,
    format: 'png',
    bytes: 5,
    folder,
  });
  const successForm = new FormData();
  successForm.set('file', new File(['image'], 'rose.png', { type: 'image/png' }));
  successForm.set('targetType', 'category');
  successForm.set('categoryId', 'c1');
  const uploadSuccess = await route.POST(
    new NextRequest('http://localhost/api/upload/signed-url', {
      method: 'POST',
      body: successForm,
      headers: { 'content-length': '1000' },
    })
  );
  assert.equal(uploadSuccess.status, 200);
  assert.equal((await uploadSuccess.json()).data.targetType, 'category');
});

test('Cloudinary server helper streams fixed image options and cleans up invalid returned metadata', async () => {
  process.env.CLOUDINARY_CLOUD_NAME = 'audit-test-cloud';
  process.env.CLOUDINARY_API_KEY = 'audit-test-key';
  process.env.CLOUDINARY_API_SECRET = 'audit-test-secret';
  const { uploadCloudinaryImage } = await import('../lib/cloudinary/server.ts');
  let receivedOptions;
  let streamed = Buffer.alloc(0);
  let destroyCalls = 0;
  globalThis.__phase4Mocks.cloudinaryV2.uploader.upload_stream = (options, callback) => {
    receivedOptions = options;
    const stream = new Writable({
      write(chunk, _encoding, done) {
        streamed = Buffer.concat([streamed, chunk]);
        done();
      },
    });
    stream.on('finish', () =>
      callback(null, {
        public_id: options.public_id,
        secure_url: `https://res.cloudinary.com/test/image/upload/${options.public_id}.png`,
        resource_type: 'image',
        type: 'upload',
        width: 50,
        height: 60,
        format: 'png',
        bytes: 4,
      })
    );
    return stream;
  };
  globalThis.__phase4Mocks.cloudinaryV2.uploader.destroy = async () => {
    destroyCalls += 1;
    return { result: 'ok' };
  };
  const valid = await uploadCloudinaryImage(
    Buffer.from('test'),
    'duggu-arts/categories/flowers/c1/',
    'duggu-arts/categories/flowers/c1/front'
  );
  assert.equal(valid.public_id, receivedOptions.public_id);
  assert.equal(receivedOptions.resource_type, 'image');
  assert.deepEqual(receivedOptions.allowed_formats, ['jpg', 'jpeg', 'png', 'webp', 'avif']);
  assert.equal(receivedOptions.overwrite, false);
  assert.equal(streamed.toString(), 'test');

  globalThis.__phase4Mocks.cloudinaryV2.uploader.upload_stream = (options, callback) => {
    const stream = new Writable({
      write(_chunk, _encoding, done) {
        done();
      },
    });
    stream.on('finish', () =>
      callback(null, {
        public_id: options.public_id,
        secure_url: `https://res.cloudinary.com/test/image/upload/${options.public_id}.png`,
        resource_type: 'image',
        type: 'upload',
        width: 50,
        height: 60,
        format: 'png',
        bytes: 11 * 1024 * 1024,
      })
    );
    return stream;
  };
  await assert.rejects(
    () => uploadCloudinaryImage(Buffer.from('test'), 'folder', 'folder/invalid'),
    /bytes/
  );
  assert.equal(destroyCalls, 1);
});

test('proxy blocks cross-origin mutations and allows same-origin mutations', async () => {
  const { proxy } = await import('../proxy.ts');
  const denied = proxy(
    new NextRequest('http://localhost/api/admin/products', {
      method: 'POST',
      headers: { origin: 'https://attacker.invalid' },
    })
  );
  assert.equal(denied.status, 403);
  const allowed = proxy(
    new NextRequest('http://localhost/api/admin/products', {
      method: 'POST',
      headers: { origin: 'http://localhost' },
    })
  );
  assert.equal(allowed.status, 200);
});

test('public catalogue serves only published products and active owned images', async () => {
  const listRoute = await import('../app/api/products/route.ts');
  const slugRoute = await import('../app/api/products/[slug]/route.ts');
  const db = new MemoryFirestore();
  globalThis.__phase4Mocks.db = db;
  db.seed('products/published-1', {
    id: 'published-1',
    slug: 'rose-bouquet',
    name: 'Rose Bouquet',
    description: 'Handmade',
    categoryId: 'c1',
    categoryName: 'Flowers',
    type: 'tracked_inventory',
    status: 'published',
    basePrice: 500,
    tags: ['rose'],
    isFeatured: true,
  });
  db.seed('products/draft-1', { id: 'draft-1', slug: 'draft', status: 'draft' });
  db.seed('products/published-1/variants/v1', {
    name: 'Small',
    price: 500,
    stock: 5,
    reservedStock: 2,
    isActive: true,
    sortOrder: 1,
  });
  db.seed('products/published-1/variants/v2', {
    name: 'Inactive',
    price: 1,
    isActive: false,
    sortOrder: 2,
  });
  db.seed('products/published-1/images/i1', {
    url: 'https://images.example/rose.jpg',
    sortOrder: 1,
    isPrimary: true,
  });
  db.seed('products/published-1/images/i2', {
    url: 'https://images.example/hidden.jpg',
    variantId: 'v2',
    sortOrder: 2,
  });

  const listed = await listRoute.GET(new NextRequest('http://localhost/api/products'));
  assert.equal(listed.status, 200);
  const listPayload = await listed.json();
  assert.deepEqual(
    listPayload.data.map((product) => product.id),
    ['published-1']
  );
  assert.equal(listPayload.data[0].variants.length, 1);
  assert.equal(listPayload.data[0].variants[0].availableStock, 3);
  assert.equal(listPayload.data[0].images.length, 1);

  const bySlug = await slugRoute.GET(
    new NextRequest('http://localhost/api/products/rose-bouquet'),
    {
      params: Promise.resolve({ slug: 'rose-bouquet' }),
    }
  );
  assert.equal(bySlug.status, 200);
  assert.equal((await bySlug.json()).data.slug, 'rose-bouquet');
});

test('product and category image APIs verify Cloudinary ownership and preserve cleanup lifecycle', async () => {
  globalThis.__phase4Mocks.requireAdmin = async () => ({ uid: 'admin-test', role: 'admin' });
  const db = new MemoryFirestore();
  globalThis.__phase4Mocks.db = db;
  db.seed('categories/c1', { id: 'c1', type: 'flowers', slug: 'roses', isActive: true });
  db.seed('products/p1', { id: 'p1', categoryId: 'c1', images: [] });

  const productImages = await import('../app/api/admin/products/[id]/images/route.ts');
  const productImage = await import('../app/api/admin/products/[id]/images/[imageId]/route.ts');
  const publicId = 'duggu-arts/products/flowers/roses-c1/p1/front';
  const secureUrl = `https://res.cloudinary.com/test/image/upload/${publicId}.png`;
  const added = await productImages.POST(
    new NextRequest('http://localhost/api/admin/products/p1/images', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        publicId,
        secureUrl,
        alt: 'Front view',
        isPrimary: true,
        sortOrder: 0,
      }),
    }),
    { params: Promise.resolve({ id: 'p1' }) }
  );
  assert.equal(added.status, 201);
  const addedImage = (await added.json()).data;
  assert.equal(addedImage.publicId, publicId);
  const listed = await productImages.GET(
    new NextRequest('http://localhost/api/admin/products/p1/images'),
    {
      params: Promise.resolve({ id: 'p1' }),
    }
  );
  assert.equal((await listed.json()).data.length, 1);
  const updated = await productImage.PATCH(
    new NextRequest(`http://localhost/api/admin/products/p1/images/${addedImage.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ alt: 'Updated view' }),
    }),
    { params: Promise.resolve({ id: 'p1', imageId: addedImage.id }) }
  );
  assert.equal(updated.status, 200);
  assert.equal((await updated.json()).data.alt, 'Updated view');
  const removed = await productImage.DELETE(
    new NextRequest(`http://localhost/api/admin/products/p1/images/${addedImage.id}`, {
      method: 'DELETE',
    }),
    { params: Promise.resolve({ id: 'p1', imageId: addedImage.id }) }
  );
  assert.equal(removed.status, 200);
  assert.equal((await removed.json()).cleanup, 'completed');

  const categoryImage = await import('../app/api/admin/categories/[id]/image/route.ts');
  const categoryPublicId = 'duggu-arts/categories/flowers/c1/front';
  const categoryUrl = `https://res.cloudinary.com/test/image/upload/${categoryPublicId}.png`;
  const associated = await categoryImage.PUT(
    new NextRequest('http://localhost/api/admin/categories/c1/image', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ publicId: categoryPublicId, secureUrl: categoryUrl }),
    }),
    { params: Promise.resolve({ id: 'c1' }) }
  );
  assert.equal(associated.status, 200);
  assert.equal(db.documents.get('categories/c1').imagePublicId, categoryPublicId);
  const removedCategoryImage = await categoryImage.DELETE(
    new NextRequest('http://localhost/api/admin/categories/c1/image', { method: 'DELETE' }),
    {
      params: Promise.resolve({ id: 'c1' }),
    }
  );
  assert.equal(removedCategoryImage.status, 200);
  assert.equal((await removedCategoryImage.json()).cleanup, 'completed');
});

test('Firestore transactions keep category slug, product slug, SKU, inventory, and count consistent', async () => {
  const db = new MemoryFirestore();
  globalThis.__phase4Mocks.db = db;
  const firestore = await import('../lib/db/firestore.ts');
  db.seed('slugRegistry/rose-bouquet', {
    slug: 'rose-bouquet',
    type: 'category',
    resourceId: 'existing-category',
  });
  const categoryId = await firestore.createCategoryWithSlug({
    name: 'Rose Bouquet',
    slug: 'rose-bouquet',
    type: 'flowers',
    isActive: true,
  });
  assert.equal(db.documents.get(`categories/${categoryId}`).slug, 'rose-bouquet-1');
  assert.equal(db.documents.get('slugRegistry/rose-bouquet-1').resourceId, categoryId);
  db.seed('categories/c1', {
    id: 'c1',
    name: 'Flowers',
    slug: 'flowers',
    isActive: true,
    productCount: 0,
  });

  const productId = await firestore.createProductWithSlug({
    name: 'Garden Roses',
    categoryId: 'c1',
    type: 'tracked_inventory',
    status: 'draft',
    basePrice: 700,
    sku: 'prod-rose',
    tags: [],
    isFeatured: false,
    sortOrder: 0,
    variants: [
      {
        name: 'Single stem',
        price: 700,
        sku: 'var-stem',
        stock: 8,
        lowStockThreshold: 2,
        images: [],
        sortOrder: 0,
        isActive: true,
      },
    ],
  });
  const product = db.documents.get(`products/${productId}`);
  assert.equal(product.sku, 'PROD-ROSE');
  assert.equal(db.documents.get('categories/c1').productCount, 1);
  assert.equal(db.documents.get(`skuRegistry/PROD-ROSE`).resourcePath, `products/${productId}`);
  const variantId = [...db.documents.keys()]
    .find((key) => key.startsWith(`products/${productId}/variants/`))
    .split('/')
    .at(-1);
  const inventory = db.documents.get(`inventory/${productId}_${variantId}`);
  assert.equal(inventory.totalStock, 8);
  assert.equal(inventory.availableStock, 8);

  await assert.rejects(
    () =>
      firestore.createProductWithSlug({
        name: 'Second Roses',
        categoryId: 'c1',
        type: 'made_to_order',
        status: 'draft',
        basePrice: 200,
        sku: 'prod-rose',
        tags: [],
        isFeatured: false,
        sortOrder: 0,
        variants: [],
      }),
    /already in use/
  );
  assert.equal(db.documents.get('categories/c1').productCount, 1);
  const blockedCategoryDelete = await firestore.deleteCategoryWithProtection('c1');
  assert.equal(blockedCategoryDelete.success, false);
  assert.match(blockedCategoryDelete.error, /assigned products/);
  const deletedUnusedCategory = await firestore.deleteCategoryWithProtection(categoryId);
  assert.equal(deletedUnusedCategory.success, true);
  assert.equal(db.documents.has('slugRegistry/rose-bouquet-1'), false);
});

test('variant transactions enforce reserved stock and sync inventory and SKU ownership', async () => {
  const db = new MemoryFirestore();
  globalThis.__phase4Mocks.db = db;
  const firestore = await import('../lib/db/firestore.ts');
  db.seed('products/p1', { id: 'p1', type: 'tracked_inventory' });
  db.seed('products/p1/variants/v1', {
    id: 'v1',
    productId: 'p1',
    name: 'Small',
    sku: 'SMALL-OLD',
    stock: 5,
    reservedStock: 2,
    lowStockThreshold: 2,
  });
  db.seed('skuRegistry/SMALL-OLD', { sku: 'SMALL-OLD', resourcePath: 'products/p1/variants/v1' });
  db.seed('inventory/p1_v1', {
    productId: 'p1',
    variantId: 'v1',
    totalStock: 5,
    reservedStock: 2,
    availableStock: 3,
    lowStockThreshold: 2,
  });
  await assert.rejects(
    () => firestore.updateProductVariant('p1', 'v1', { stock: 1 }, 'admin-test'),
    /lower than reserved/
  );
  await firestore.updateProductVariant('p1', 'v1', { stock: 8, sku: 'small-new' }, 'admin-test');
  assert.equal(db.documents.get('products/p1/variants/v1').sku, 'SMALL-NEW');
  assert.equal(db.documents.get('inventory/p1_v1').availableStock, 6);
  assert.equal(db.documents.has('skuRegistry/SMALL-OLD'), false);
  assert.equal(db.documents.get('skuRegistry/SMALL-NEW').resourcePath, 'products/p1/variants/v1');
  await assert.rejects(() => firestore.deleteProductVariant('p1', 'v1'), /inventory remains/);
});

test('Firestore deletion safeguards protect references and enqueue Cloudinary cleanup atomically', async () => {
  const db = new MemoryFirestore();
  globalThis.__phase4Mocks.db = db;
  const firestore = await import('../lib/db/firestore.ts');
  db.seed('categories/c1', { id: 'c1', slug: 'flowers', productCount: 1 });
  db.seed('products/p1', { id: 'p1', slug: 'rose', categoryId: 'c1', sku: 'ROSE' });
  db.seed('products/p1/images/i1', {
    publicId: 'duggu-arts/products/flowers/flowers-c1/p1/i1',
    secureUrl: 'https://images.example/i1.png',
  });
  db.seed('reviews/r1', { productId: 'p1' });
  const blocked = await withoutConsoleError(() => firestore.deleteProductWithProtection('p1'));
  assert.equal(blocked.success, false);
  assert.match(blocked.error, /referenced by reviews/);
  assert.ok(db.documents.has('products/p1'));

  db.documents.delete('reviews/r1');
  const deleted = await firestore.deleteProductWithProtection('p1');
  assert.equal(deleted.success, true);
  assert.equal(db.documents.has('products/p1'), false);
  assert.equal(db.documents.get('categories/c1').productCount, 0);
  const cleanupJob = [...db.documents.entries()].find(([key]) =>
    key.startsWith('cloudinaryCleanup/')
  )?.[1];
  assert.equal(cleanupJob.status, 'pending');
  let deletedPublicId = null;
  globalThis.__phase4Mocks.deleteImage = async (publicId) => {
    deletedPublicId = publicId;
  };
  const result = await firestore.processCloudinaryCleanupJob(cleanupJob.id);
  assert.equal(result, 'completed');
  assert.equal(deletedPublicId, cleanupJob.publicId);
  assert.equal(db.documents.get(`cloudinaryCleanup/${cleanupJob.id}`).status, 'completed');
});

test('admin media cleanup API retries pending jobs and reports outcomes', async () => {
  globalThis.__phase4Mocks.requireAdmin = async () => ({ uid: 'admin-test', role: 'admin' });
  const db = new MemoryFirestore();
  globalThis.__phase4Mocks.db = db;
  db.seed('cloudinaryCleanup/job1', {
    id: 'job1',
    resourceType: 'category',
    resourceId: 'c1',
    publicId: 'duggu-arts/categories/flowers/c1/old',
    status: 'pending',
    attempts: 0,
  });
  let deletedPublicId = null;
  globalThis.__phase4Mocks.deleteImage = async (publicId) => {
    deletedPublicId = publicId;
  };
  const route = await import('../app/api/admin/media/cleanup/route.ts');
  const response = await route.POST(
    new NextRequest('http://localhost/api/admin/media/cleanup?limit=1', { method: 'POST' })
  );
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).data, { completed: 1, retained: 0, pending: 0 });
  assert.equal(deletedPublicId, 'duggu-arts/categories/flowers/c1/old');
});
