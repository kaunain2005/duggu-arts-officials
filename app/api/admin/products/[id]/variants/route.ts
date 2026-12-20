import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/firebase/auth";
import { adminDb } from "@/lib/db/firestore";
import { collections } from "@/lib/db/schemas";
import { productVariantCreateSchema } from "@/lib/validation/schemas";
import { z } from "zod";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();

    const { id } = await params;

    // Verify product exists
    const productSnap = await adminDb.collection(collections.products).doc(id).get();
    if (!productSnap.exists) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    // Fetch variants from subcollection
    const variantsSnap = await adminDb
      .collection(collections.products)
      .doc(id)
      .collection(collections.variants)
      .orderBy("sortOrder", "asc")
      .get();

    const variants = variantsSnap.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));

    return NextResponse.json({
      success: true,
      data: variants,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHENTICATED") {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (error instanceof Error && error.message === "FORBIDDEN") {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Validation failed", details: error.errors.map(e => `${e.path.join(".")}: ${e.message}`).join("; ") },
        { status: 422 }
      );
    }
    console.error("Admin variants list error:", error);
    return NextResponse.json({ error: "Failed to fetch variants" }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();

    const { id } = await params;
    const body = await request.json();
    const data = productVariantCreateSchema.parse(body);

    const { createProductVariant, getProductById } = await import("@/lib/db/firestore");

    // Verify product exists
    const product = await getProductById(id);
    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    // Prepare variant data - strip any client-supplied protected fields
    const protectedFields = ["id", "productId", "createdAt", "updatedAt", "reservedStock"];
    const variantData: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(data)) {
      if (!protectedFields.includes(key)) {
        variantData[key] = value;
      }
    }
    variantData.images = [];

    // Create variant - server generates ID
    const variantId = await createProductVariant(id, variantData);

    // Return the created variant
    const variantSnap = await adminDb
      .collection(collections.products)
      .doc(id)
      .collection(collections.variants)
      .doc(variantId)
      .get();

    const variant = {
      id: variantSnap.id,
      ...variantSnap.data(),
    };

    return NextResponse.json(
      { success: true, data: variant },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHENTICATED") {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (error instanceof Error && error.message === "FORBIDDEN") {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Validation failed", details: error.errors.map(e => `${e.path.join(".")}: ${e.message}`).join("; ") },
        { status: 422 }
      );
    }
    console.error("Admin variant create error:", error);
    return NextResponse.json({ error: "Failed to create variant" }, { status: 500 });
  }
}
