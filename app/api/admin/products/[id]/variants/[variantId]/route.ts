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
    await requireAdmin();

    const { id, variantId } = await params;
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

    // Strip protected fields
    const protectedFields = ["id", "productId", "createdAt", "updatedAt", "reservedStock"];
    const updateData: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(data)) {
      if (!protectedFields.includes(key)) {
        updateData[key] = value;
      }
    }

    // Update variant
    await updateProductVariant(id, variantId, updateData);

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

    // Delete variant (includes Cloudinary cleanup)
    await deleteProductVariant(id, variantId);

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Validation failed", details: error.errors.map(e => `${e.path.join(".")}: ${e.message}`).join("; ") },
        { status: 422 }
      );
    }
    console.error("Admin variant delete error:", error);
    return NextResponse.json({ error: "Failed to delete variant" }, { status: 500 });
  }
}