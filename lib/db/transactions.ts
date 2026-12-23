import "server-only";
import { adminDb, runTransaction, getDocRef, serverTimestamp, increment, fromDate } from "./firestore";
import { collections, getInventoryDocId } from "./schemas";
import {
  InventoryItem,
  InventoryMovement,
  Order,
  OrderStatus,
  OrderStatusHistory,
  Category,
  Product,
} from "@/lib/types";

export interface StockReservation {
  productId: string;
  variantId: string;
  quantity: number;
}

export interface StockRelease {
  productId: string;
  variantId: string;
  quantity: number;
}

function aggregateStockItems(
  items: Array<{ productId: string; variantId: string; quantity: number }>
): Array<{ productId: string; variantId: string; quantity: number }> {
  const result = new Map<string, { productId: string; variantId: string; quantity: number }>();
  for (const item of items) {
    if (!item.productId || !item.variantId || !Number.isSafeInteger(item.quantity) || item.quantity <= 0) {
      throw new Error('Invalid stock item');
    }
    const key = `${item.productId}/${item.variantId}`;
    const previous = result.get(key);
    result.set(key, {
      productId: item.productId,
      variantId: item.variantId,
      quantity: (previous?.quantity ?? 0) + item.quantity,
    });
  }
  return [...result.values()];
}

export async function reserveStockForOrder(
  items: Array<{ productId: string; variantId: string; quantity: number }>
): Promise<void> {
  await runTransaction(async (transaction) => {
    const states = await Promise.all(aggregateStockItems(items).map(async (item) => {
      const inventoryDocId = getInventoryDocId(item.productId, item.variantId);
      const inventoryRef = getDocRef(collections.inventory, inventoryDocId);
      const variantRef = adminDb.collection(collections.products).doc(item.productId)
        .collection(collections.variants).doc(item.variantId);
      const [inventorySnap, variantSnap] = await Promise.all([
        transaction.get(inventoryRef), transaction.get(variantRef),
      ]);
      return { item, inventoryRef, inventorySnap, variantRef, variantSnap };
    }));

    for (const { item, inventorySnap, variantSnap } of states) {
      if (!inventorySnap.exists) {
        throw new Error(`Inventory not found for product ${item.productId}, variant ${item.variantId}`);
      }
      if (!variantSnap.exists) throw new Error(`Variant ${item.variantId} not found`);

      const inventory = inventorySnap.data() as InventoryItem;
      if (inventory.availableStock < item.quantity) {
        throw new Error(`Insufficient stock for product ${item.productId}, variant ${item.variantId}`);
      }
    }

    for (const { item, inventoryRef, inventorySnap, variantRef } of states) {
      const inventory = inventorySnap.data() as InventoryItem;
      transaction.update(inventoryRef, {
        availableStock: increment(-item.quantity),
        reservedStock: increment(item.quantity),
        lastAdjustedAt: serverTimestamp(),
      });
      transaction.update(variantRef, {
        stock: inventory.totalStock,
        reservedStock: increment(item.quantity),
        updatedAt: serverTimestamp(),
      });
    }
  });
}

export async function releaseReservedStock(
  items: Array<{ productId: string; variantId: string; quantity: number }>
): Promise<void> {
  await runTransaction(async (transaction) => {
    const states = await Promise.all(aggregateStockItems(items).map(async (item) => {
      const inventoryDocId = getInventoryDocId(item.productId, item.variantId);
      const inventoryRef = getDocRef(collections.inventory, inventoryDocId);
      const variantRef = adminDb.collection(collections.products).doc(item.productId)
        .collection(collections.variants).doc(item.variantId);
      const [inventorySnap, variantSnap] = await Promise.all([
        transaction.get(inventoryRef), transaction.get(variantRef),
      ]);
      return { item, inventoryRef, inventorySnap, variantRef, variantSnap };
    }));
    for (const { item, inventoryRef, inventorySnap, variantRef, variantSnap } of states) {
      if (!inventorySnap.exists || !variantSnap.exists) continue;
      const inventory = inventorySnap.data() as InventoryItem;
      const releaseQty = Math.min(item.quantity, inventory.reservedStock);

      transaction.update(inventoryRef, {
        availableStock: increment(releaseQty),
        reservedStock: increment(-releaseQty),
        lastAdjustedAt: serverTimestamp(),
      });
      transaction.update(variantRef, {
        stock: inventory.totalStock,
        reservedStock: inventory.reservedStock - releaseQty,
        updatedAt: serverTimestamp(),
      });
    }
  });
}

export async function confirmStockReservation(
  items: Array<{ productId: string; variantId: string; quantity: number }>
): Promise<void> {
  await runTransaction(async (transaction) => {
    const states = await Promise.all(aggregateStockItems(items).map(async (item) => {
      const inventoryDocId = getInventoryDocId(item.productId, item.variantId);
      const inventoryRef = getDocRef(collections.inventory, inventoryDocId);
      const variantRef = adminDb.collection(collections.products).doc(item.productId)
        .collection(collections.variants).doc(item.variantId);
      const [inventorySnap, variantSnap] = await Promise.all([
        transaction.get(inventoryRef), transaction.get(variantRef),
      ]);
      return { item, inventoryRef, inventorySnap, variantRef, variantSnap };
    }));
    for (const { item, inventoryRef, inventorySnap, variantRef, variantSnap } of states) {
      if (!inventorySnap.exists || !variantSnap.exists) continue;
      const inventory = inventorySnap.data() as InventoryItem;
      const confirmQty = Math.min(item.quantity, inventory.reservedStock);

      transaction.update(inventoryRef, {
        reservedStock: increment(-confirmQty),
        totalStock: increment(-confirmQty),
        lastAdjustedAt: serverTimestamp(),
      });
      transaction.update(variantRef, {
        stock: inventory.totalStock - confirmQty,
        reservedStock: inventory.reservedStock - confirmQty,
        updatedAt: serverTimestamp(),
      });
    }
  });
}

export async function adjustInventoryStock(
  productId: string,
  variantId: string,
  adjustment: number,
  type: InventoryMovement["type"],
  referenceId?: string,
  referenceType?: InventoryMovement["referenceType"],
  note?: string,
  createdBy: string = "system"
): Promise<void> {
  await runTransaction(async (transaction) => {
    const inventoryDocId = getInventoryDocId(productId, variantId);
    const inventoryRef = getDocRef(collections.inventory, inventoryDocId);
    const variantRef = adminDb.collection(collections.products).doc(productId)
      .collection(collections.variants).doc(variantId);
    const [inventorySnap, variantSnap] = await Promise.all([
      transaction.get(inventoryRef), transaction.get(variantRef),
    ]);

    if (!inventorySnap.exists || !variantSnap.exists) {
      throw new Error(`Inventory not found for product ${productId}, variant ${variantId}`);
    }

    const inventory = inventorySnap.data() as InventoryItem;
    if (!Number.isSafeInteger(adjustment) || adjustment === 0) {
      throw new Error('Inventory adjustment must be a non-zero integer');
    }
    const previousStock = inventory.totalStock;
    const newStock = previousStock + adjustment;

    if (newStock < inventory.reservedStock) {
      throw new Error('Cannot adjust stock below reserved quantity');
    }

    transaction.update(inventoryRef, {
      totalStock: newStock,
      availableStock: increment(adjustment),
      lastAdjustedAt: serverTimestamp(),
      lastAdjustedBy: createdBy,
    });
    transaction.update(variantRef, {
      stock: newStock,
      reservedStock: inventory.reservedStock,
      updatedAt: serverTimestamp(),
    });

    const movementRef = getDocRef(collections.inventoryMovements, `${inventoryDocId}_${Date.now()}`);
    transaction.set(movementRef, {
      id: movementRef.id,
      productId,
      variantId,
      type,
      quantity: adjustment,
      previousStock,
      newStock,
      referenceId,
      referenceType,
      note,
      createdBy,
      createdAt: serverTimestamp(),
    } as InventoryMovement);
  });
}

export async function createOrderWithStockValidation(
  order: Omit<Order, "id" | "createdAt" | "updatedAt"> & { id: string }
): Promise<void> {
  await runTransaction(async (transaction) => {
    const orderRef = getDocRef(collections.orders, order.id);
    const existingOrderSnap = await transaction.get(orderRef);
    if (existingOrderSnap.exists) return;

    const trackedItems = aggregateStockItems(order.items
      .filter((item) => item.productType === 'tracked_inventory')
      .map(({ productId, variantId, quantity }) => ({ productId, variantId, quantity })));
    const states = await Promise.all(trackedItems.map(async (item) => {
      const inventoryRef = getDocRef(collections.inventory, getInventoryDocId(item.productId, item.variantId));
      const variantRef = adminDb.collection(collections.products).doc(item.productId)
        .collection(collections.variants).doc(item.variantId);
      const [inventorySnap, variantSnap] = await Promise.all([
        transaction.get(inventoryRef), transaction.get(variantRef),
      ]);
      return { item, inventoryRef, inventorySnap, variantRef, variantSnap };
    }));
    for (const { item, inventorySnap, variantSnap } of states) {
      if (!inventorySnap.exists) {
        throw new Error(`Inventory not found for product ${item.productId}, variant ${item.variantId}`);
      }
      if (!variantSnap.exists) throw new Error(`Variant not found for product ${item.productId}, variant ${item.variantId}`);
      const inventory = inventorySnap.data() as InventoryItem;
      if (inventory.availableStock < item.quantity) {
        throw new Error(`Insufficient stock for product ${item.productId}, variant ${item.variantId}`);
      }
    }

    transaction.set(orderRef, {
      ...order,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const { item, inventoryRef, inventorySnap, variantRef } of states) {
      const inventory = inventorySnap.data() as InventoryItem;
      transaction.update(inventoryRef, {
        availableStock: inventory.availableStock - item.quantity,
        reservedStock: inventory.reservedStock + item.quantity,
        lastAdjustedAt: serverTimestamp(),
      });
      transaction.update(variantRef, {
        stock: inventory.totalStock,
        reservedStock: inventory.reservedStock + item.quantity,
        updatedAt: serverTimestamp(),
      });
      const movementId = `${getInventoryDocId(item.productId, item.variantId)}_${order.id}_reservation`;
      const movementRef = getDocRef(collections.inventoryMovements, movementId);
      transaction.set(movementRef, {
        id: movementRef.id,
        productId: item.productId,
        variantId: item.variantId,
        type: 'reservation',
        quantity: -item.quantity,
        previousStock: inventory.totalStock,
        newStock: inventory.totalStock,
        referenceId: order.id,
        referenceType: 'order',
        note: `Stock reserved for order ${order.id}`,
        createdBy: order.userId,
        createdAt: serverTimestamp(),
      } as InventoryMovement);
    }
  });
}

export async function updateOrderStatus(
  orderId: string,
  newStatus: OrderStatus,
  changedBy: string,
  changedByRole: "customer" | "admin",
  note?: string
): Promise<void> {
  await runTransaction(async (transaction) => {
    const orderRef = getDocRef(collections.orders, orderId);
    const orderSnap = await transaction.get(orderRef);

    if (!orderSnap.exists) {
      throw new Error(`Order ${orderId} not found`);
    }

    const order = orderSnap.data() as Order;
    const oldStatus = order.status;

    if (oldStatus === newStatus) return;

    const validTransitions: Record<OrderStatus, OrderStatus[]> = {
      pending: ["awaiting_confirmation", "cancelled"],
      awaiting_confirmation: ["confirmed", "cancelled"],
      confirmed: ["preparing", "cancelled"],
      preparing: ["ready_to_ship", "cancelled"],
      ready_to_ship: ["shipped", "cancelled"],
      shipped: ["delivered", "cancelled"],
      delivered: ["refunded"],
      cancelled: [],
      refunded: [],
    };

    if (!validTransitions[oldStatus]?.includes(newStatus)) {
      throw new Error(`Invalid status transition from ${oldStatus} to ${newStatus}`);
    }

    const shouldConfirmStock = newStatus === 'confirmed' && oldStatus === 'awaiting_confirmation';
    const shouldReleaseStock = newStatus === 'cancelled';
    const trackedItems = shouldConfirmStock || shouldReleaseStock
      ? aggregateStockItems(order.items.filter((item) => item.productType === 'tracked_inventory')
        .map(({ productId, variantId, quantity }) => ({ productId, variantId, quantity })))
      : [];
    const stockStates = await Promise.all(trackedItems.map(async (item) => {
      const inventoryRef = getDocRef(collections.inventory, getInventoryDocId(item.productId, item.variantId));
      const variantRef = adminDb.collection(collections.products).doc(item.productId)
        .collection(collections.variants).doc(item.variantId);
      const [inventorySnap, variantSnap] = await Promise.all([
        transaction.get(inventoryRef), transaction.get(variantRef),
      ]);
      return { item, inventoryRef, inventorySnap, variantRef, variantSnap };
    }));
    if (shouldConfirmStock) {
      for (const { item, inventorySnap, variantSnap } of stockStates) {
        if (!inventorySnap.exists || !variantSnap.exists) {
          throw new Error(`Inventory or variant missing for product ${item.productId}, variant ${item.variantId}`);
        }
        const inventory = inventorySnap.data() as InventoryItem;
        if (inventory.reservedStock < item.quantity) {
          throw new Error(`Insufficient reserved stock for variant ${item.variantId}`);
        }
      }
    }
    for (const { item, inventoryRef, inventorySnap, variantRef, variantSnap } of stockStates) {
      if (!inventorySnap.exists || !variantSnap.exists) continue;
      const inventory = inventorySnap.data() as InventoryItem;
      const amount = shouldConfirmStock
        ? item.quantity
        : Math.min(item.quantity, inventory.reservedStock);
      if (amount === 0) continue;
      const nextTotal = inventory.totalStock - (shouldConfirmStock ? amount : 0);
      const nextReserved = inventory.reservedStock - amount;
      const nextAvailable = inventory.availableStock + (shouldReleaseStock ? amount : 0);
      transaction.update(inventoryRef, {
        totalStock: nextTotal,
        reservedStock: nextReserved,
        availableStock: nextAvailable,
        lastAdjustedAt: serverTimestamp(),
      });
      transaction.update(variantRef, {
        stock: nextTotal,
        reservedStock: nextReserved,
        updatedAt: serverTimestamp(),
      });
      const movementKind = shouldConfirmStock ? 'sale' : 'release';
      const movementRef = getDocRef(collections.inventoryMovements,
        `${getInventoryDocId(item.productId, item.variantId)}_${orderId}_${movementKind}`);
      transaction.set(movementRef, {
        id: movementRef.id,
        productId: item.productId,
        variantId: item.variantId,
        type: movementKind,
        quantity: shouldConfirmStock ? -amount : amount,
        previousStock: inventory.totalStock,
        newStock: nextTotal,
        referenceId: orderId,
        referenceType: 'order',
        note: shouldConfirmStock ? `Stock confirmed for order ${orderId}` : `Stock released for cancelled order ${orderId}`,
        createdBy: changedBy,
        createdAt: serverTimestamp(),
      } as InventoryMovement);
    }

    transaction.update(orderRef, {
      status: newStatus,
      updatedAt: serverTimestamp(),
      ...(newStatus === "confirmed" && { confirmedAt: serverTimestamp(), confirmedBy: changedBy }),
      ...(newStatus === "shipped" && { shippedAt: serverTimestamp() }),
      ...(newStatus === "delivered" && { deliveredAt: serverTimestamp() }),
      ...(newStatus === "cancelled" && { cancelledAt: serverTimestamp(), cancellationReason: note }),
    });

    const historyRef = getDocRef(collections.orderStatusHistory, `${orderId}_${Date.now()}`);
    transaction.set(historyRef, {
      id: historyRef.id,
      orderId,
      fromStatus: oldStatus,
      toStatus: newStatus,
      changedBy,
      changedByRole,
      note,
      createdAt: serverTimestamp(),
    } as OrderStatusHistory);
  });
}

export async function createProductWithDefaults(
  product: Omit<Product, "id" | "createdAt" | "updatedAt"> & { id: string }
): Promise<void> {
  const now = fromDate(new Date());
  await adminDb.collection(collections.products).doc(product.id).set({
    ...product,
    createdAt: now,
    updatedAt: now,
  });
}

export async function createCategoryWithDefaults(
  category: Omit<Category, "id" | "createdAt" | "updatedAt"> & { id: string }
): Promise<void> {
  const now = fromDate(new Date());
  await adminDb.collection(collections.categories).doc(category.id).set({
    ...category,
    createdAt: now,
    updatedAt: now,
  });
}

export async function incrementProductCount(categoryId: string, delta: number): Promise<void> {
  const catRef = getDocRef(collections.categories, categoryId);
  await adminDb.runTransaction(async (transaction) => {
    const snap = await transaction.get(catRef);
    if (snap.exists) {
      const data = snap.data() as { productCount?: number };
      const current = data.productCount || 0;
      transaction.update(catRef, { productCount: Math.max(0, current + delta) });
    }
  });
}
