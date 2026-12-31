'use client';

import Image from 'next/image';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, ImagePlus, Loader2, Star, Trash2 } from 'lucide-react';
import type { ProductImage, ProductVariant } from '@/lib/types';

interface ApiPayload<T> {
  data?: T;
  error?: string;
  details?: string;
}

interface UploadedImage {
  publicId: string;
  secureUrl: string;
}

const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);
const maxFileBytes = 10 * 1024 * 1024;

export default function AdminProductImagesClient({
  productId,
  categoryId,
}: {
  productId: string;
  categoryId: string;
}) {
  const [images, setImages] = useState<ProductImage[]>([]);
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [selectedVariant, setSelectedVariant] = useState('');
  const [altText, setAltText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [busyImageId, setBusyImageId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadImages = useCallback(
    async (signal?: AbortSignal) => {
      const response = await fetch(`/api/admin/products/${encodeURIComponent(productId)}/images`, {
        cache: 'no-store',
        signal,
      });
      const payload = (await response.json()) as ApiPayload<ProductImage[]>;
      if (!response.ok || !payload.data)
        throw new Error(payload.error || 'Could not load product images.');
      setImages(payload.data);
    },
    [productId]
  );

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      loadImages(controller.signal),
      fetch(`/api/admin/products/${encodeURIComponent(productId)}/variants`, {
        cache: 'no-store',
        signal: controller.signal,
      }).then(async (response) => {
        const payload = (await response.json()) as ApiPayload<ProductVariant[]>;
        if (!response.ok || !payload.data)
          throw new Error(payload.error || 'Could not load variant options.');
        setVariants(payload.data);
      }),
    ])
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setError(cause instanceof Error ? cause.message : 'Could not load product images.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [loadImages, productId]);

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || uploading) return;
    if (file.size > maxFileBytes) {
      setError('Choose an image smaller than 10 MB.');
      return;
    }
    if (!allowedTypes.has(file.type.toLowerCase())) {
      setError('Choose a JPG, PNG, WebP, or AVIF image.');
      return;
    }
    setUploading(true);
    setError(null);
    setNotice(null);
    try {
      const uploadData = new FormData();
      uploadData.set('file', file);
      uploadData.set('targetType', selectedVariant ? 'variant' : 'product');
      uploadData.set('categoryId', categoryId);
      uploadData.set('productId', productId);
      if (selectedVariant) uploadData.set('variantId', selectedVariant);
      uploadData.set('suggestedFilename', file.name);
      const uploadResponse = await fetch('/api/upload/signed-url', {
        method: 'POST',
        body: uploadData,
      });
      const uploadPayload = (await uploadResponse.json()) as ApiPayload<UploadedImage>;
      if (!uploadResponse.ok || !uploadPayload.data)
        throw new Error(uploadPayload.error || 'Image upload failed.');

      const imageResponse = await fetch(
        `/api/admin/products/${encodeURIComponent(productId)}/images`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            publicId: uploadPayload.data.publicId,
            secureUrl: uploadPayload.data.secureUrl,
            alt: altText.trim() || undefined,
            isPrimary: images.length === 0,
            sortOrder: images.length,
            variantId: selectedVariant || undefined,
          }),
        }
      );
      const imagePayload = (await imageResponse.json()) as ApiPayload<ProductImage>;
      if (!imageResponse.ok)
        throw new Error(
          imagePayload.details || imagePayload.error || 'Could not attach the uploaded image.'
        );
      await loadImages();
      setFile(null);
      setAltText('');
      const picker = document.getElementById(
        `product-image-file-${productId}`
      ) as HTMLInputElement | null;
      if (picker) picker.value = '';
      setNotice('Image uploaded and added to this product.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Image upload failed.');
    } finally {
      setUploading(false);
    }
  }

  async function updateImage(image: ProductImage, body: Record<string, unknown>) {
    setBusyImageId(image.id);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(
        `/api/admin/products/${encodeURIComponent(productId)}/images/${encodeURIComponent(image.id)}`,
        {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        }
      );
      const payload = (await response.json()) as ApiPayload<ProductImage>;
      if (!response.ok)
        throw new Error(payload.details || payload.error || 'Could not update image.');
      await loadImages();
      setNotice('Image details saved.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update image.');
    } finally {
      setBusyImageId(null);
    }
  }

  async function deleteImage(image: ProductImage) {
    if (!window.confirm('Remove this image from the product?')) return;
    setBusyImageId(image.id);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(
        `/api/admin/products/${encodeURIComponent(productId)}/images/${encodeURIComponent(image.id)}`,
        { method: 'DELETE' }
      );
      const payload = (await response.json()) as ApiPayload<unknown>;
      if (!response.ok) throw new Error(payload.error || 'Could not remove image.');
      await loadImages();
      setNotice(
        response.status === 202
          ? 'Image removed; Cloudinary cleanup is queued for retry.'
          : 'Image removed.'
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not remove image.');
    } finally {
      setBusyImageId(null);
    }
  }

  return (
    <section className="border-border bg-card space-y-5 rounded-[26px] border p-5 shadow-sm sm:p-7">
      <div className="border-border border-b pb-4">
        <h2 className="text-foreground font-semibold">Product images</h2>
        <p className="text-muted-foreground mt-0.5 text-sm">
          Upload product or variant photos, set alt text, and choose the catalogue image.
        </p>
      </div>
      {error && (
        <div
          role="alert"
          className="border-destructive/20 bg-destructive/10 text-destructive flex items-start gap-2 rounded-2xl border p-4 text-sm"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {error}
        </div>
      )}
      {notice && (
        <p
          role="status"
          className="border-accent-foreground/20 bg-accent text-accent-foreground rounded-xl border px-4 py-3 text-sm"
        >
          {notice}
        </p>
      )}
      {loading ? (
        <div role="status" className="text-muted-foreground flex items-center gap-2 py-4 text-sm">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Loading images…
        </div>
      ) : images.length === 0 ? (
        <p className="bg-muted text-muted-foreground rounded-xl px-4 py-5 text-sm">
          No images yet. Add the first product photo below.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {images.map((image) => (
            <article
              key={image.id}
              className="border-border bg-card overflow-hidden rounded-2xl border"
            >
              <div className="bg-muted relative aspect-[4/3]">
                <Image
                  src={image.url}
                  alt={image.alt || 'Product image'}
                  fill
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                  className="object-cover"
                  unoptimized
                />
              </div>
              <div className="space-y-3 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground text-xs">
                    {image.variantId
                      ? variants.find((item) => item.id === image.variantId)?.name ||
                        'Variant image'
                      : 'Product image'}
                  </span>
                  {image.isPrimary && (
                    <span className="bg-brand-honey/10 text-foreground rounded-full px-2.5 py-1 text-xs font-semibold">
                      Primary
                    </span>
                  )}
                </div>
                <label className="block">
                  <span className="text-muted-foreground mb-1 block text-xs font-semibold">
                    Alt text
                  </span>
                  <input
                    key={`${image.id}-${image.alt ?? ''}`}
                    defaultValue={image.alt ?? ''}
                    maxLength={300}
                    aria-label={`Alt text for ${image.alt || 'product image'}`}
                    onBlur={(event) => {
                      const next = event.currentTarget.value.trim();
                      if (next !== (image.alt ?? ''))
                        void updateImage(image, { alt: next || null });
                    }}
                    className="border-border focus:border-ring focus:ring-ring/20 h-10 w-full rounded-xl border px-3 text-sm outline-none focus:ring-2"
                    placeholder="Describe the image"
                  />
                </label>
                <div className="flex gap-2">
                  {!image.isPrimary && (
                    <button
                      type="button"
                      onClick={() => void updateImage(image, { isPrimary: true })}
                      disabled={busyImageId === image.id}
                      className="border-border text-foreground hover:bg-muted inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold disabled:opacity-60"
                    >
                      <Star className="h-3.5 w-3.5" aria-hidden="true" />
                      Set primary
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void deleteImage(image)}
                    disabled={busyImageId === image.id}
                    className="border-primary/30 text-primary hover:bg-secondary inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold disabled:opacity-60"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {busyImageId === image.id ? 'Working…' : 'Remove'}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <form onSubmit={handleUpload} className="bg-muted space-y-4 rounded-2xl p-4 sm:p-5">
        <h3 className="text-foreground flex items-center gap-2 font-semibold">
          <ImagePlus className="text-primary h-4 w-4" aria-hidden="true" />
          Upload an image
        </h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-foreground mb-1.5 block text-sm font-semibold">Image file</span>
            <input
              id={`product-image-file-${productId}`}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              required
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              className="border-border bg-card text-muted-foreground file:bg-secondary file:text-primary block min-h-11 w-full rounded-xl border p-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:px-3 file:py-1.5 file:font-semibold"
            />
            <span className="text-muted-foreground mt-1 block text-xs">
              JPG, PNG, WebP, or AVIF · up to 10 MB
            </span>
          </label>
          <label className="block">
            <span className="text-foreground mb-1.5 block text-sm font-semibold">Attach to</span>
            <select
              value={selectedVariant}
              onChange={(event) => setSelectedVariant(event.target.value)}
              className="border-border bg-card focus:border-ring focus:ring-ring/20 h-11 w-full rounded-xl border px-3 text-sm outline-none focus:ring-2"
            >
              <option value="">Product</option>
              {variants.map((variant) => (
                <option key={variant.id} value={variant.id}>
                  {variant.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block sm:col-span-2">
            <span className="text-foreground mb-1.5 block text-sm font-semibold">Alt text</span>
            <input
              value={altText}
              onChange={(event) => setAltText(event.target.value)}
              maxLength={300}
              className="border-border bg-card focus:border-ring focus:ring-ring/20 h-11 w-full rounded-xl border px-3 text-sm outline-none focus:ring-2"
              placeholder="Describe the image for accessibility"
            />
          </label>
        </div>
        <button
          type="submit"
          disabled={!file || uploading}
          className="bg-primary text-primary-foreground inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold hover:brightness-95 disabled:cursor-wait disabled:opacity-60"
        >
          {uploading ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <ImagePlus className="h-4 w-4" aria-hidden="true" />
          )}
          {uploading ? 'Uploading…' : 'Upload image'}
        </button>
      </form>
    </section>
  );
}
