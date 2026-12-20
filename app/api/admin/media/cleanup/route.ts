import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/firebase/auth";
import { retryPendingCloudinaryCleanup } from "@/lib/db/firestore";
import { z } from "zod";

const cleanupQuerySchema = z.object({
  limit: z.coerce.number().int().positive().max(50).default(20),
}).strict();

export async function POST(request: NextRequest) {
  try {
    await requireAdmin();
    const query = cleanupQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams));
    const result = await retryPendingCloudinaryCleanup(query.limit);
    return NextResponse.json({ success: true, data: result });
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
    console.error("Admin Cloudinary cleanup retry error:", error);
    return NextResponse.json({ error: "Failed to retry image cleanup" }, { status: 500 });
  }
}
