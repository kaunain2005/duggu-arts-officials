import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/firebase/auth";
import { adminDb, deleteProductImage, processCloudinaryCleanupJob, updateProductImage } from "@/lib/db/firestore";
import { collections } from "@/lib/db/schemas";
import { productImageUpdateSchema } from "@/lib/validation/schemas";
import { z } from "zod";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; imageId: string }> }
) {
  try {
    await requireAdmin();

    const { id, imageId } = await params;
    if (!id || id.includes('/') || !imageId || imageId.includes('/')) {
      return NextResponse.json({ error: "Invalid product or image ID" }, { status: 400 });
    }

    const data = productImageUpdateSchema.parse(await request.json());
    await updateProductImage(id, imageId, data);

    const imageSnap = await adminDb
      .collection(collections.products)
      .doc(id)
      .collection(collections.images)
      .doc(imageId)
      .get();

    return NextResponse.json({
      success: true,
      data: { id: imageSnap.id, ...imageSnap.data() },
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
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }
    if (error instanceof Error && ["Product not found", "Image not found", "Variant not found"].includes(error.message)) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    console.error("Admin product image update error:", error);
    return NextResponse.json({ error: "Failed to update product image" }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; imageId: string }> }
) {
  try {
    await requireAdmin();

    const { id, imageId } = await params;
    if (!id || id.includes('/') || !imageId || imageId.includes('/')) {
      return NextResponse.json({ error: "Invalid product or image ID" }, { status: 400 });
    }

    const cleanupJobId = await deleteProductImage(id, imageId);
    if (!cleanupJobId) {
      return NextResponse.json({ success: true, cleanup: "retained" });
    }

    const cleanup = await processCloudinaryCleanupJob(cleanupJobId);
    return NextResponse.json(
      { success: true, cleanup, cleanupJobId },
      { status: cleanup === "pending" ? 202 : 200 }
    );
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHENTICATED") {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (error instanceof Error && error.message === "FORBIDDEN") {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }
    if (error instanceof Error && ["Product not found", "Image not found"].includes(error.message)) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    console.error("Admin product image delete error:", error);
    return NextResponse.json({ error: "Failed to delete product image" }, { status: 500 });
  }
}
