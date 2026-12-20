import 'server-only';
import { z } from 'zod';

interface CloudinaryClient {
  config(options: {
    cloud_name: string;
    api_key: string;
    api_secret: string;
    secure: boolean;
  }): void;
  utils: {
    api_sign_request(params: Record<string, string | number | boolean>, apiSecret: string): string;
  };
  api: {
    resource(publicId: string, options: { resource_type: 'image'; type: 'upload' }): Promise<unknown>;
    resources(options: {
      type: 'upload';
      prefix: string;
      max_results: number;
      next_cursor?: string;
    }): Promise<unknown>;
    delete_resources(publicIds: string[]): Promise<unknown>;
  };
  uploader: {
    destroy(publicId: string, options: { resource_type: 'image' }): Promise<unknown>;
  };
}

let cloudinaryInstance: CloudinaryClient | null = null;

const cloudinaryImageResourceSchema = z.object({
  public_id: z.string().min(1),
  secure_url: z.string().url(),
  resource_type: z.literal('image'),
  type: z.literal('upload'),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  format: z.enum(['jpg', 'jpeg', 'png', 'webp', 'avif']),
  bytes: z.number().int().positive().max(10 * 1024 * 1024),
});

export type CloudinaryImageResource = z.infer<typeof cloudinaryImageResourceSchema>;

export class CloudinaryImageNotFoundError extends Error {
  constructor() {
    super('Cloudinary image not found');
    this.name = 'CloudinaryImageNotFoundError';
  }
}

export async function getCloudinary(): Promise<CloudinaryClient> {
  if (cloudinaryInstance) return cloudinaryInstance;

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error('Cloudinary config missing. Check CLOUDINARY_* env vars.');
  }

  // Dynamic import to avoid build-time dependency
  const { v2 } = await import('cloudinary');
  const cloudinary = v2 as unknown as CloudinaryClient;

  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });

  cloudinaryInstance = cloudinary;
  return cloudinaryInstance;
}

/**
 * Generate signed upload parameters with server-enforced security.
 * 
 * The server signs ALL security-sensitive parameters including:
 * - public_id (exact destination)
 * - folder (enforced path)
 * - resource_type (image only)
 * - overwrite (false)
 * - unique_filename (false - we control naming)
 * - use_filename (false - we control naming)
 * - max_file_size (server-defined limit)
 * - allowed_formats (server-defined whitelist)
 * 
 * Transformation is NOT signed (Cloudinary limitation) but is server-defined.
 * Client receives signed params and must use exact public_id.
 */
export async function generateSignedUploadParams(
  folder: string,
  publicId: string
): Promise<{ params: Record<string, string>; folder: string }> {
  const cloudinary = await getCloudinary();
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error('Cloudinary config missing. Check CLOUDINARY_* env vars.');
  }

  const timestamp = Math.round(Date.now() / 1000);
  // Server-defined restrictions - these are SIGNED and cannot be modified by client
  const maxFileSize = 10 * 1024 * 1024; // 10 MB
  const allowedFormats = 'jpg,jpeg,png,webp,avif';

  // Build transformation string (server-defined, NOT signed - Cloudinary limitation)
  // But we control it server-side
  const transformation = 'q_auto,f_auto,w_2000,h_2000,c_limit';

  // Build the params to sign - ALL security-sensitive params are signed
  const paramsToSign: Record<string, string | number | boolean> = {
    timestamp,
    public_id: publicId,           // SIGNED - exact destination enforced
    folder,                         // SIGNED - enforced path
    resource_type: 'image',         // SIGNED - image only
    overwrite: false,               // SIGNED - no overwrites
    unique_filename: false,         // SIGNED - we control naming
    use_filename: false,            // SIGNED - we control naming
    max_file_size: maxFileSize,     // SIGNED - 10MB limit
    allowed_formats: allowedFormats, // SIGNED - format whitelist
  };

  const signature = cloudinary.utils.api_sign_request(paramsToSign, apiSecret!);

  // Return signed params that client MUST use exactly
  const params: Record<string, string> = {
    signature,
    timestamp: timestamp.toString(),
    api_key: apiKey,
    public_id: publicId,            // Client MUST use this exact public_id
    folder,
    resource_type: 'image',
    overwrite: 'false',
    unique_filename: 'false',
    use_filename: 'false',
    max_file_size: maxFileSize.toString(),
    allowed_formats: allowedFormats,
    // Transformation is server-defined but NOT signed (Cloudinary limitation)
    // Client receives it and applies it
    transformation,
  };

  return { params, folder };
}

export async function deleteImage(publicId: string): Promise<void> {
  const cloudinary = await getCloudinary();
  await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
}

/** Load and validate server-side metadata for an uploaded image asset. */
export async function getCloudinaryImageResource(
  publicId: string
): Promise<CloudinaryImageResource> {
  const cloudinary = await getCloudinary();

  try {
    const resource: unknown = await cloudinary.api.resource(publicId, {
      resource_type: 'image',
      type: 'upload',
    });
    return cloudinaryImageResourceSchema.parse(resource);
  } catch (error) {
    if (error instanceof z.ZodError) throw error;
    if (typeof error === 'object' && error !== null && 'http_code' in error && error.http_code === 404) {
      throw new CloudinaryImageNotFoundError();
    }
    throw error;
  }
}

export async function deleteImagesByPrefix(prefix: string): Promise<number> {
  const cloudinary = await getCloudinary();
  let deletedCount = 0;
  let nextCursor: string | undefined;

  do {
    const result: unknown = await cloudinary.api.resources({
      type: 'upload',
      prefix,
      max_results: 500,
      next_cursor: nextCursor,
    });

    const parsedResult = z.object({
      resources: z.array(z.object({ public_id: z.string().min(1) })).optional(),
      next_cursor: z.string().optional(),
    }).passthrough().parse(result);

    if (parsedResult.resources && parsedResult.resources.length > 0) {
      const publicIds = parsedResult.resources.map((resource) => resource.public_id);
      await cloudinary.api.delete_resources(publicIds);
      deletedCount += publicIds.length;
    }

    nextCursor = parsedResult.next_cursor;
  } while (nextCursor);

  return deletedCount;
}

export function isCloudinaryConfigured(): boolean {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
}
