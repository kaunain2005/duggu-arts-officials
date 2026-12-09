import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/firebase/auth";
import { adminDb } from "@/lib/db/firestore";
import { collections } from "@/lib/db/schemas";
import { productImageMetadataSchema } from "@/lib/validation/schemas";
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

    // Fetch images from subcollection
    const imagesSnap = await adminDb
      .collection(collections.products)
      .doc(id)
      .collection(collections.images)
      .orderBy("sortOrder", "asc")
      .get();

    const images = imagesSnap.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));

    return NextResponse.json({
      success: true,
      data: images,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Validation failed", details: error.errors.map(e => `${e.path.join(".")}: ${e.message}`).join("; ") },
        { status: 422 }
      );
    }
    console.error("Admin images list error:", error);
    return NextResponse.json({ error: "Failed to fetch images" }, { status: 500 });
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
    const data = productImageMetadataSchema.parse(body);

    const { addProductImage, getProductById } = await import("@/lib/db/firestore");

    // Verify product exists
    const product = await getProductById(id);
    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    // Verify variant exists if variantId provided
    if (data.variantId) {
      const variantSnap = await adminDb
        .collection(collections.products)
        .doc(id)
        .collection(collections.variants)
        .doc(data.variantId)
        .get();
      if (!variantSnap.exists) {
        return NextResponse.json({ error: "Variant not found" }, { status: 404 });
      }
    }

    // Prepare image data - strip protected fields
    const protectedFields = ["id", "productId", "createdAt"];
    const imageData: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(data)) {
      if (!protectedFields.includes(key)) {
        imageData[key] = value;
      }
    }
    // Ensure productId is set from route parameter
    imageData.productId = id;

    // Create image - server generates ID
    const imageId = await addProductImage(id, imageData);

    // Return the created image
    const imageSnap = await adminDb
      .collection(collections.products)
      .doc(id)
      .collection(collections.images)
      .doc(imageId)
      .get();

    const image = {
      id: imageSnap.id,
      ...imageSnap.data(),
    };

    return NextResponse.json(
      { success: true, data: image },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Validation failed", details: error.errors.map(e => `${e.path.join(".")}: ${e.message}`).join("; ") },
        { status: 422 }
      );
    }
    console.error("Admin image create error:", error);
    return NextResponse.json({ error: "Failed to create image" }, { status: 500 });
  }
}