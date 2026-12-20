import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/firebase/auth";
import { adminDb, processCloudinaryCleanupJob, removeCategoryImage, setCategoryImage } from "@/lib/db/firestore";
import { collections } from "@/lib/db/schemas";
import {
  CloudinaryImageNotFoundError,
  getCloudinaryImageResource,
  type CloudinaryImageResource,
} from "@/lib/cloudinary/server";
import { categoryImageAssociationSchema, categoryTypeSchema } from "@/lib/validation/schemas";
import { z } from "zod";

function isOwnedCategoryImagePublicId(publicId: string, categoryType: string, categoryId: string): boolean {
  const parts = publicId.split('/');
  return parts.length === 5 &&
    parts[0] === 'duggu-arts' &&
    parts[1] === 'categories' &&
    parts[2] === categoryType &&
    parts[3] === categoryId &&
    Boolean(parts[4]);
}

function authErrorResponse(error: unknown): NextResponse | null {
  if (error instanceof Error && error.message === 'UNAUTHENTICATED') {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }
  if (error instanceof Error && error.message === 'FORBIDDEN') {
    return NextResponse.json({ error: 'Access denied' }, { status: 403 });
  }
  return null;
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();

    const { id } = await params;
    if (!id || id.includes('/')) {
      return NextResponse.json({ error: 'Invalid category ID' }, { status: 400 });
    }
    const data = categoryImageAssociationSchema.parse(await request.json());

    const categoryRef = adminDb.collection(collections.categories).doc(id);
    const categorySnap = await categoryRef.get();
    if (!categorySnap.exists) {
      return NextResponse.json({ error: 'Category not found' }, { status: 404 });
    }
    const category = categorySnap.data();
    const categoryType = categoryTypeSchema.safeParse(category?.type);
    if (!category || !categoryType.success) {
      return NextResponse.json({ error: 'Category is invalid' }, { status: 409 });
    }
    if (!isOwnedCategoryImagePublicId(data.publicId, category.type, id)) {
      return NextResponse.json({ error: 'Image does not belong to this category' }, { status: 400 });
    }

    let resource: CloudinaryImageResource;
    try {
      resource = await getCloudinaryImageResource(data.publicId);
    } catch (error) {
      if (error instanceof CloudinaryImageNotFoundError) {
        return NextResponse.json({ error: 'Uploaded image was not found' }, { status: 404 });
      }
      console.error('Cloudinary category image verification failed:', error);
      return NextResponse.json({ error: 'Unable to verify uploaded image' }, { status: 503 });
    }

    if (resource.public_id !== data.publicId || resource.secure_url !== data.secureUrl) {
      return NextResponse.json({ error: 'Image metadata does not match the uploaded asset' }, { status: 400 });
    }

    const cleanupJobId = await setCategoryImage(id, resource.secure_url, resource.public_id);
    const cleanup = cleanupJobId
      ? await processCloudinaryCleanupJob(cleanupJobId)
      : null;

    return NextResponse.json(
      {
        success: true,
        data: { categoryId: id, imageUrl: resource.secure_url, imagePublicId: resource.public_id },
        ...(cleanup && { cleanup, cleanupJobId }),
      },
      { status: cleanup === 'pending' ? 202 : 200 }
    );
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation failed', details: error.errors.map((e) => `${e.path.join('.')}: ${e.message}`).join('; ') },
        { status: 422 }
      );
    }
    const authResponse = authErrorResponse(error);
    if (authResponse) return authResponse;
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }
    if (error instanceof Error && error.message === 'Category not found') {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof Error && error.message === 'Image cleanup is pending') {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    console.error('Admin category image update error:', error);
    return NextResponse.json({ error: 'Failed to update category image' }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();

    const { id } = await params;
    if (!id || id.includes('/')) {
      return NextResponse.json({ error: 'Invalid category ID' }, { status: 400 });
    }

    const cleanupJobId = await removeCategoryImage(id);
    if (!cleanupJobId) {
      return NextResponse.json({ success: true, cleanup: 'retained' });
    }

    const cleanup = await processCloudinaryCleanupJob(cleanupJobId);
    return NextResponse.json(
      { success: true, cleanup, cleanupJobId },
      { status: cleanup === 'pending' ? 202 : 200 }
    );
  } catch (error) {
    const authResponse = authErrorResponse(error);
    if (authResponse) return authResponse;
    if (error instanceof Error && error.message === 'Category not found') {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    console.error('Admin category image delete error:', error);
    return NextResponse.json({ error: 'Failed to remove category image' }, { status: 500 });
  }
}
