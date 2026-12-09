import 'server-only';

let initialized = false;
let cloudinaryInstance: any = null;

interface CloudinaryConfig {
  cloud_name: string;
  api_key: string;
  api_secret: string;
  secure?: boolean;
}

interface CloudinaryUploadResult {
  public_id: string;
  secure_url: string;
  width: number;
  height: number;
  format: string;
  bytes: number;
  resource_type: string;
  created_at: string;
}

export async function getCloudinary(): Promise<any> {
  if (initialized) return cloudinaryInstance;

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error('Cloudinary config missing. Check CLOUDINARY_* env vars.');
  }

  // Dynamic import to avoid build-time dependency
  const { v2: cloudinary } = await import('cloudinary');

  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });

  cloudinaryInstance = cloudinary;
  initialized = true;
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
  const resourceType = 'image';

  // Server-defined restrictions - these are SIGNED and cannot be modified by client
  const maxFileSize = 10 * 1024 * 1024; // 10 MB
  const allowedFormats = 'jpg,jpeg,png,webp,avif';

  // Build transformation string (server-defined, NOT signed - Cloudinary limitation)
  // But we control it server-side
  const transformation = 'q_auto,f_auto,w_2000,h_2000,c_limit';

  // Build the params to sign - ALL security-sensitive params are signed
  const paramsToSign: Record<string, any> = {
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
    api_key: cloudinary.config().api_key!,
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

export async function deleteImagesByPrefix(prefix: string): Promise<number> {
  const cloudinary = await getCloudinary();
  let deletedCount = 0;
  let nextCursor: string | undefined;

  do {
    const result = await cloudinary.api.resources({
      type: 'upload',
      prefix,
      max_results: 500,
      next_cursor: nextCursor,
    });

    if (result.resources && result.resources.length > 0) {
      const publicIds = result.resources.map((r: any) => r.public_id);
      await cloudinary.api.delete_resources(publicIds);
      deletedCount += publicIds.length;
    }

    nextCursor = result.next_cursor;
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