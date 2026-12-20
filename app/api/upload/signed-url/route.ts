import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/firebase/auth";
import { adminDb } from "@/lib/db/firestore";
import { collections } from "@/lib/db/schemas";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { Category } from "@/lib/types";
import {
  uploadCloudinaryImage,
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
  categoryId: z.string().min(1).max(150).regex(/^[^/]+$/),
  productId: z.string().min(1).max(150).regex(/^[^/]+$/).optional(),
  variantId: z.string().min(1).max(150).regex(/^[^/]+$/).optional(),
  suggestedFilename: z.string().min(1).max(100).optional(),
}).strict().superRefine((data, context) => {
  if (data.targetType === 'category' && (data.productId || data.variantId)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['targetType'], message: 'Category uploads cannot include product or variant IDs' });
  }
  if (data.targetType === 'product' && !data.productId) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['productId'], message: 'Product uploads require productId' });
  }
  if (data.targetType === 'variant' && (!data.productId || !data.variantId)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['variantId'], message: 'Variant uploads require productId and variantId' });
  }
  if (data.targetType !== 'variant' && data.variantId) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['variantId'], message: 'variantId is only valid for variant uploads' });
  }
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

    const contentLength = Number(request.headers.get('content-length') ?? 0);
    if (contentLength <= 0) {
      return NextResponse.json({ error: "Content-Length header is required" }, { status: 411 });
    }
    if (contentLength > UPLOAD_RESTRICTIONS.maxFileSize + 128 * 1024) {
      return NextResponse.json({ error: "Image exceeds the 10 MB upload limit" }, { status: 413 });
    }
    const formData = await request.formData();
    const allowedFields = new Set(['file', 'targetType', 'categoryId', 'productId', 'variantId', 'suggestedFilename']);
    for (const key of formData.keys()) {
      if (!allowedFields.has(key)) return NextResponse.json({ error: "Unexpected upload field" }, { status: 422 });
    }
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "An image file is required" }, { status: 400 });
    }
    if (file.size > UPLOAD_RESTRICTIONS.maxFileSize) {
      return NextResponse.json({ error: "Image exceeds the 10 MB upload limit" }, { status: 413 });
    }
    if (file.size === 0) {
      return NextResponse.json({ error: "Image file is empty" }, { status: 400 });
    }
    const allowedMimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);
    if (!allowedMimeTypes.has(file.type.toLowerCase())) {
      return NextResponse.json({ error: "Unsupported image type" }, { status: 415 });
    }
    const rawFields: Record<string, FormDataEntryValue | undefined> = {};
    for (const key of ['targetType', 'categoryId', 'productId', 'variantId', 'suggestedFilename']) {
      rawFields[key] = formData.get(key) ?? undefined;
    }
    const data = uploadRequestSchema.parse(rawFields);

    const { targetType, categoryId, productId, variantId } = data;
    const suggestedFilename = data.suggestedFilename
      ? data.suggestedFilename
        .replace(/\.[^.]+$/, '')
        .replace(/[^a-zA-Z0-9_-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 80) || `img_${randomUUID()}`
      : `img_${randomUUID()}`;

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

    const resource = await uploadCloudinaryImage(
      Buffer.from(await file.arrayBuffer()),
      folder,
      publicId
    );

    return NextResponse.json({
      success: true,
      data: {
        publicId: resource.public_id,
        secureUrl: resource.secure_url,
        width: resource.width,
        height: resource.height,
        format: resource.format,
        bytes: resource.bytes,
        folder,
        targetType,
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHENTICATED") {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (error instanceof Error && error.message === "FORBIDDEN") {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }
    if (error instanceof SyntaxError || error instanceof TypeError) {
      return NextResponse.json({ error: "Malformed upload request" }, { status: 400 });
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Validation failed", details: error.errors.map(e => `${e.path.join(".")}: ${e.message}`).join("; ") },
        { status: 422 }
      );
    }
    console.error("Signed upload error:", error);
    return NextResponse.json(
      { error: "Failed to upload image" },
      { status: 500 }
    );
  }
}
