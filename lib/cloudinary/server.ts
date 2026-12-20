import 'server-only';
import { z } from 'zod';
import { Readable } from 'node:stream';

interface CloudinaryClient {
  config(options: {
    cloud_name: string;
    api_key: string;
    api_secret: string;
    secure: boolean;
  }): void;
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
    upload_stream(
      options: {
        resource_type: 'image';
        public_id: string;
        asset_folder: string;
        allowed_formats: string[];
        overwrite: false;
        transformation: string;
      },
      callback: (error: Error | null, result?: unknown) => void
    ): NodeJS.WritableStream;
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

export async function deleteImage(publicId: string): Promise<void> {
  const cloudinary = await getCloudinary();
  await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
}

/** Upload a validated file through the server so size and resource type are enforced. */
export async function uploadCloudinaryImage(
  bytes: Buffer,
  folder: string,
  publicId: string
): Promise<CloudinaryImageResource> {
  const cloudinary = await getCloudinary();
  const result = await new Promise<unknown>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({
      resource_type: 'image',
      public_id: publicId,
      asset_folder: folder,
      allowed_formats: ['jpg', 'jpeg', 'png', 'webp', 'avif'],
      overwrite: false,
      transformation: 'q_auto,f_auto,w_2000,h_2000,c_limit',
    }, (error, uploadResult) => {
      if (error) reject(error);
      else resolve(uploadResult);
    });
    Readable.from([bytes]).pipe(stream);
  });
  try {
    return cloudinaryImageResourceSchema.parse(result);
  } catch (error) {
    try {
      await deleteImage(publicId);
    } catch (cleanupError) {
      console.error('Could not remove invalid Cloudinary upload:', cleanupError);
    }
    throw error;
  }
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
