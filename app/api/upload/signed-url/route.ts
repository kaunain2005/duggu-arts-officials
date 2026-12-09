import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/firebase/auth";
import { adminDb } from "@/lib/db/firestore";
import { collections } from "@/lib/db/schemas";
import { z } from "zod";
import { Category } from "@/lib/types";
import {
  generateSignedUploadParams,
  isCloudinaryConfigured,
} from "@/lib/cloudinary/server";
import {
  getProductFolderPath,
  getVariantFolderPath,
  getCategoryImageFolder,
  getCategoryImagePublicId,
  getProductImagePublicId,
  getVariantImagePublicId,
} from "@/lib/cloudinary/folders";

// Server-side fixed upload restrictions - client cannot override these
const UPLOAD_RESTRICTIONS = {
  resourceType: "image" as const,
  maxFileSize: 10 * 1024 * 1024, // 10 MB
  allowedFormats: ["jpg", "jpeg", "png", "webp", "avif"] as const,
  // Fixed transformation - server-controlled, not client-controlled
  transformation: {
    quality: "auto",
    fetchFormat: "auto",
    width: 2000,
    height: 2000,
    crop: "limit" as const,
  },
} as const;

// Minimal request schema - client only identifies target, not upload parameters
const uploadRequestSchema = z.object({
  targetType: z.enum(["category", "product", "variant"]),
  categoryId: z.string().min(1),
  productId: z.string().min(1).optional(),
  variantId: z.string().min(1).optional(),
  // Client may suggest a filename for display purposes only
  // Server generates the actual public_id
  suggestedFilename: z.string().min(1).max(100).optional(),
});

export async function POST(request: NextRequest) {
  try {
    await requireAdmin();

    if (!isCloudinaryConfigured()) {
      return NextResponse.json(
        { error: "Cloudinary is not configured" },
        { status: 503 }
      );
    }

    const body = await request.json();
    const data = uploadRequestSchema.parse(body);

    const { targetType, categoryId, productId, variantId, suggestedFilename } = data;

    let folder: string;
    let publicId: string;

    switch (targetType) {
      case "category": {
        const categorySnap = await adminDb
          .collection(collections.categories)
          .doc(categoryId)
          .get();
        if (!categorySnap.exists) {
          return NextResponse.json({ error: "Category not found" }, { status: 404 });
        }
        const category = categorySnap.data() as Category;
        if (!category.isActive) {
          return NextResponse.json(
            { error: "Category is not active" },
            { status: 400 }
          );
        }
        folder = getCategoryImageFolder(category.type, categoryId);
        // Server generates exact public_id - no client control
        publicId = suggestedFilename
          ? getCategoryImagePublicId(category.type, categoryId, suggestedFilename)
          : `${folder}img_${Date.now()}`;
        break;
      }

      case "product": {
        if (!productId) {
          return NextResponse.json(
            { error: "productId is required for product uploads" },
            { status: 400 }
          );
        }
        const categorySnap = await adminDb
          .collection(collections.categories)
          .doc(categoryId)
          .get();
        if (!categorySnap.exists) {
          return NextResponse.json({ error: "Category not found" }, { status: 404 });
        }
        const category = categorySnap.data() as Category;
        if (!category.isActive) {
          return NextResponse.json(
            { error: "Category is not active" },
            { status: 400 }
          );
        }
        const productSnap = await adminDb
          .collection(collections.products)
          .doc(productId)
          .get();
        if (!productSnap.exists) {
          return NextResponse.json({ error: "Product not found" }, { status: 404 });
        }
        const product = productSnap.data();
        if (product?.categoryId !== categoryId) {
          return NextResponse.json(
            { error: "Product does not belong to the specified category" },
            { status: 400 }
          );
        }
        folder = getProductFolderPath(
          { type: category.type, slug: category.slug, id: categoryId },
          productId
        );
        // Server generates exact public_id
        publicId = suggestedFilename
          ? getProductImagePublicId(
              { type: category.type, slug: category.slug, id: categoryId },
              productId,
              suggestedFilename
            )
          : `${folder}img_${Date.now()}`;
        break;
      }

      case "variant": {
        if (!productId || !variantId) {
          return NextResponse.json(
            {
              error:
                "productId and variantId are required for variant uploads",
            },
            { status: 400 }
          );
        }
        const categorySnap = await adminDb
          .collection(collections.categories)
          .doc(categoryId)
          .get();
        if (!categorySnap.exists) {
          return NextResponse.json({ error: "Category not found" }, { status: 404 });
        }
        const category = categorySnap.data() as Category;
        if (!category.isActive) {
          return NextResponse.json(
            { error: "Category is not active" },
            { status: 400 }
          );
        }
        const productSnap = await adminDb
          .collection(collections.products)
          .doc(productId)
          .get();
        if (!productSnap.exists) {
          return NextResponse.json({ error: "Product not found" }, { status: 404 });
        }
        const product = productSnap.data();
        if (product?.categoryId !== categoryId) {
          return NextResponse.json(
            { error: "Product does not belong to the specified category" },
            { status: 400 }
          );
        }
        const variantSnap = await adminDb
          .collection(collections.products)
          .doc(productId)
          .collection(collections.variants)
          .doc(variantId)
          .get();
        if (!variantSnap.exists) {
          return NextResponse.json({ error: "Variant not found" }, { status: 404 });
        }
        folder = getVariantFolderPath(
          { type: category.type, slug: category.slug, id: categoryId },
          productId,
          variantId
        );
        // Server generates exact public_id
        publicId = suggestedFilename
          ? getVariantImagePublicId(
              { type: category.type, slug: category.slug, id: categoryId },
              productId,
              variantId,
              suggestedFilename
            )
          : `${folder}img_${Date.now()}`;
        break;
      }

      default: {
        return NextResponse.json(
          { error: "Invalid targetType" },
          { status: 400 }
        );
      }
    }

    // Generate signed upload parameters with server-enforced restrictions
    // The server signs the exact public_id and all security-sensitive parameters
    const { params } = await generateSignedUploadParams(folder, publicId);

    return NextResponse.json({
      success: true,
      data: {
        uploadUrl: `https://api.cloudinary.com/v1_1/${process.env.CLOUDINARY_CLOUD_NAME}/image/upload`,
        params,
        // Return the exact public_id that was signed - client must use this exact value
        publicId,
        folder,
        targetType,
        // Inform client of enforced restrictions (for UI validation only)
        restrictions: {
          maxFileSize: UPLOAD_RESTRICTIONS.maxFileSize,
          allowedFormats: UPLOAD_RESTRICTIONS.allowedFormats,
          resourceType: UPLOAD_RESTRICTIONS.resourceType,
        },
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Validation failed", details: error.errors.map(e => `${e.path.join(".")}: ${e.message}`).join("; ") },
        { status: 422 }
      );
    }
    console.error("Signed upload error:", error);
    return NextResponse.json(
      { error: "Failed to generate signed upload parameters" },
      { status: 500 }
    );
  }
}