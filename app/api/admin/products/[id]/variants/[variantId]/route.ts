import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/firebase/auth";
import { adminDb } from "@/lib/db/firestore";
import { collections } from "@/lib/db/schemas";
import { productVariantUpdateSchema } from "@/lib/validation/schemas";
import { z } from "zod";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; variantId: string }> }
) {
  try {
    const admin = await requireAdmin();

    const { id, variantId } = await params;
    if (!id || id.includes('/') || !variantId || variantId.includes('/')) {
      return NextResponse.json({ error: "Invalid product or variant ID" }, { status: 400 });
    }
    const body = await request.json();
    const data = productVariantUpdateSchema.parse(body);

    const { updateProductVariant, getProductById } = await import("@/lib/db/firestore");

    // Verify product exists
    const product = await getProductById(id);
    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    // Verify variant exists and belongs to this product
    const variantSnap = await adminDb
      .collection(collections.products)
      .doc(id)
      .collection(collections.variants)
      .doc(variantId)
      .get();

    if (!variantSnap.exists) {
      return NextResponse.json({ error: "Variant not found" }, { status: 404 });
    }

    // The strict Zod schema excludes system-managed fields; the Firestore
    // helper applies the change atomically with tracked inventory updates.
    await updateProductVariant(id, variantId, data, admin.uid);

    // Return updated variant
    const updatedVariantSnap = await adminDb
      .collection(collections.products)
      .doc(id)
      .collection(collections.variants)
      .doc(variantId)
      .get();

    const variant = {
      id: updatedVariantSnap.id,
      ...updatedVariantSnap.data(),
    };

    return NextResponse.json({ success: true, data: variant });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Validation failed", details: error.errors.map(e => `${e.path.join(".")}: ${e.message}`).join("; ") },
        { status: 422 }
      );
    }
    if (error instanceof Error && error.message === "UNAUTHENTICATED") {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (error instanceof Error && error.message === "FORBIDDEN") {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }
    if (error instanceof Error && ["Product not found", "Variant not found"].includes(error.message)) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof Error && error.message === "Stock cannot be lower than reserved stock") {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    if (error instanceof Error && /SKU/i.test(error.message)) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    console.error("Admin variant update error:", error);
    return NextResponse.json({ error: "Failed to update variant" }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; variantId: string }> }
) {
  try {
    await requireAdmin();

    const { id, variantId } = await params;
    if (!id || id.includes('/') || !variantId || variantId.includes('/')) {
      return NextResponse.json({ error: "Invalid product or variant ID" }, { status: 400 });
    }

    const { deleteProductVariant, getProductById } = await import("@/lib/db/firestore");

    // Verify product exists
    const product = await getProductById(id);
    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    // Verify variant exists and belongs to this product
    const variantSnap = await adminDb
      .collection(collections.products)
      .doc(id)
      .collection(collections.variants)
      .doc(variantId)
      .get();

    if (!variantSnap.exists) {
      return NextResponse.json({ error: "Variant not found" }, { status: 404 });
    }

    // Delete atomically after inventory and image references are checked.
    await deleteProductVariant(id, variantId);

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Validation failed", details: error.errors.map(e => `${e.path.join(".")}: ${e.message}`).join("; ") },
        { status: 422 }
      );
    }
    if (error instanceof Error && error.message === "UNAUTHENTICATED") {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (error instanceof Error && error.message === "FORBIDDEN") {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }
    if (error instanceof Error && ["Product not found", "Variant not found"].includes(error.message)) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof Error && error.message === "Cannot delete a variant while inventory remains") {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    console.error("Admin variant delete error:", error);
    return NextResponse.json({ error: "Failed to delete variant" }, { status: 500 });
  }
}
