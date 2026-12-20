import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/firebase/auth";
import { adminDb } from "@/lib/db/firestore";
import { collections } from "@/lib/db/schemas";
import {
  productCreateSchema,
  productAdminListQuerySchema,
} from "@/lib/validation/schemas";
import { Query } from "firebase-admin/firestore";
import { z } from "zod";
import { Category } from "@/lib/types";

export async function GET(request: NextRequest) {
  try {
    await requireAdmin();

    const rawParams: Record<string, string | string[]> = Object.fromEntries(request.nextUrl.searchParams);
    if (typeof rawParams.tags === "string") rawParams.tags = rawParams.tags.split(",").map(tag => tag.trim()).filter(Boolean);
    const { cursor, limit, sortBy, sortOrder, categoryId, categorySlug, type, status, minPrice, maxPrice, isFeatured, tags, search } = productAdminListQuerySchema.parse(rawParams);

    let resolvedCategoryId = categoryId;
    if (categorySlug) {
      const categorySnap = await adminDb.collection(collections.categories).where("slug", "==", categorySlug).limit(1).get();
      if (categorySnap.empty) return NextResponse.json({ success: true, data: [], nextCursor: null, hasMore: false });
      resolvedCategoryId = categorySnap.docs[0].id;
    }

    let query: Query = adminDb.collection(collections.products);

    // Apply filters
    if (resolvedCategoryId) {
      query = query.where("categoryId", "==", resolvedCategoryId);
    }
    if (type) {
      query = query.where("type", "==", type);
    }
    if (status) {
      query = query.where("status", "==", status);
    }
    if (isFeatured !== undefined) {
      query = query.where("isFeatured", "==", isFeatured);
    }
    if (minPrice !== undefined) {
      query = query.where("basePrice", ">=", minPrice);
    }
    if (maxPrice !== undefined) {
      query = query.where("basePrice", "<=", maxPrice);
    }
    if (tags?.length) query = query.where("tags", "array-contains-any", tags);
    if (search) query = query.where("name", ">=", search).where("name", "<=", `${search}\uf8ff`);

    // Apply sorting
    query = query.orderBy(sortBy, sortOrder).limit(limit + 1);

    // Apply cursor for pagination
    if (cursor) {
      const cursorDoc = await adminDb.collection(collections.products).doc(cursor).get();
      if (!cursorDoc.exists) return NextResponse.json({ error: "Invalid cursor" }, { status: 400 });
      query = query.startAfter(cursorDoc);
    }

    const snap = await query.get();
    const docs = snap.docs;
    const hasMore = docs.length > limit;
    const items = hasMore ? docs.slice(0, limit) : docs;
    const nextCursor = hasMore ? items[items.length - 1].id : null;

    const products = items.map(doc => ({ id: doc.id, ...doc.data() }));

    return NextResponse.json({
      success: true,
      data: products,
      nextCursor,
      hasMore,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHENTICATED") {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (error instanceof Error && error.message === "FORBIDDEN") {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }
    if (error instanceof SyntaxError) return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Validation failed", details: error.errors.map(e => `${e.path.join(".")}: ${e.message}`).join("; ") },
        { status: 422 }
      );
    }
    console.error("Admin products list error:", error);
    return NextResponse.json({ error: "Failed to fetch products" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireAdmin();

    const body = await request.json();
    const data = productCreateSchema.parse(body);

    const { createProductWithSlug } = await import("@/lib/db/firestore");

    // Verify category exists and is active
    const categorySnap = await adminDb.collection(collections.categories).doc(data.categoryId).get();
    if (!categorySnap.exists) {
      return NextResponse.json({ error: "Category not found" }, { status: 404 });
    }
    const categoryData = categorySnap.data() as Category;
    if (!categoryData.isActive) {
      return NextResponse.json({ error: "Category is not active" }, { status: 400 });
    }

    // Prepare product data
    const productData = {
      ...data,
      categoryName: categoryData.name,
      slug: data.slug, // slug is optional - server will generate if not provided
    };

    // Create product with slug reservation (uses transaction internally)
    const productId = await createProductWithSlug(productData);

    return NextResponse.json(
      { success: true, data: { id: productId } },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHENTICATED") {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (error instanceof Error && error.message === "FORBIDDEN") {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }
    if (error instanceof SyntaxError) return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Validation failed", details: error.errors.map(e => `${e.path.join(".")}: ${e.message}`).join("; ") },
        { status: 422 }
      );
    }
    if (error instanceof Error && /slug|sku/i.test(error.message)) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    console.error("Admin product create error:", error);
    return NextResponse.json({ error: "Failed to create product" }, { status: 500 });
  }
}
