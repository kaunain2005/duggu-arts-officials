import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/firebase/auth";
import { adminDb } from "@/lib/db/firestore";
import { collections } from "@/lib/db/schemas";
import { productImageMetadataSchema } from "@/lib/validation/schemas";
import { z } from "zod";
import {
  CloudinaryImageNotFoundError,
  getCloudinaryImageResource,
  type CloudinaryImageResource,
} from "@/lib/cloudinary/server";
import { categoryTypeSchema } from "@/lib/validation/schemas";

function isOwnedProductImagePublicId(
  publicId: string,
  categoryType: string,
  categoryId: string,
  productId: string,
  variantId?: string
): boolean {
  const parts = publicId.split('/');
  if (
    parts[0] !== 'duggu-arts' ||
    parts[1] !== 'products' ||
    parts[2] !== categoryType ||
    !parts[3]?.endsWith(`-${categoryId}`) ||
    parts[4] !== productId
  ) {
    return false;
  }

  const categorySlug = parts[3].slice(0, -(categoryId.length + 1));
  if (!/^[a-z0-9-]+$/.test(categorySlug)) return false;

  if (variantId) {
    return parts.length === 8 && parts[5] === 'variants' && parts[6] === variantId && Boolean(parts[7]);
  }
  return parts.length === 6 && Boolean(parts[5]);
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();

    const { id } = await params;
    if (!id || id.includes('/')) {
      return NextResponse.json({ error: "Invalid product ID" }, { status: 400 });
    }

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
    if (error instanceof Error && error.message === "UNAUTHENTICATED") {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (error instanceof Error && error.message === "FORBIDDEN") {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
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
    if (!id || id.includes('/')) {
      return NextResponse.json({ error: "Invalid product ID" }, { status: 400 });
    }
    const body = await request.json();
    const data = productImageMetadataSchema.parse(body);

    const productSnap = await adminDb.collection(collections.products).doc(id).get();
    if (!productSnap.exists) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }
    const product = productSnap.data();
    if (!product?.categoryId) {
      return NextResponse.json({ error: "Product category is missing" }, { status: 409 });
    }

    const categorySnap = await adminDb
      .collection(collections.categories)
      .doc(product.categoryId)
      .get();
    if (!categorySnap.exists) {
      return NextResponse.json({ error: "Product category not found" }, { status: 409 });
    }
    const category = categorySnap.data();
    const categoryType = categoryTypeSchema.safeParse(category?.type);
    if (!category || !categoryType.success || !category.slug) {
      return NextResponse.json({ error: "Product category is invalid" }, { status: 409 });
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

    if (!isOwnedProductImagePublicId(
      data.publicId,
      category.type,
      product.categoryId,
      id,
      data.variantId
    )) {
      return NextResponse.json({ error: "Image does not belong to this product or variant" }, { status: 400 });
    }

    let resource: CloudinaryImageResource;
    try {
      resource = await getCloudinaryImageResource(data.publicId);
    } catch (error) {
      if (error instanceof CloudinaryImageNotFoundError) {
        return NextResponse.json({ error: "Uploaded image was not found" }, { status: 404 });
      }
      console.error("Cloudinary image verification failed:", error);
      return NextResponse.json({ error: "Unable to verify uploaded image" }, { status: 503 });
    }

    if (resource.public_id !== data.publicId || resource.secure_url !== data.secureUrl) {
      return NextResponse.json({ error: "Image metadata does not match the uploaded asset" }, { status: 400 });
    }

    const { addProductImage } = await import("@/lib/db/firestore");
    const imageId = await addProductImage(id, {
      publicId: resource.public_id,
      secureUrl: resource.secure_url,
      alt: data.alt,
      isPrimary: data.isPrimary,
      sortOrder: data.sortOrder,
      width: resource.width,
      height: resource.height,
      format: resource.format,
      bytes: resource.bytes,
      variantId: data.variantId,
    });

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
    if (error instanceof Error && error.message === "UNAUTHENTICATED") {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (error instanceof Error && error.message === "FORBIDDEN") {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }
    if (error instanceof Error && error.message === "Image is already associated with this product") {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    if (error instanceof Error && ["Product not found", "Variant not found"].includes(error.message)) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof Error && error.message === "Image cleanup is pending") {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    console.error("Admin image create error:", error);
    return NextResponse.json({ error: "Failed to create image" }, { status: 500 });
  }
}
