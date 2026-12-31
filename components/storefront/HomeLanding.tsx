'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState, type PointerEvent, type WheelEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Flower2,
  Grid2X2,
  Gift,
  Heart,
  MoveUpRight,
  Sparkles,
} from 'lucide-react';
import { useCart } from '@/contexts/CartContext';
import { formatPrice } from '@/lib/utils/formatting';

interface StoreProduct {
  id: string;
  slug: string;
  name: string;
  description: string;
  basePrice: number;
  variants: Array<{ id: string; name: string; price: number; salePrice?: number }>;
  images: Array<{ url: string; alt?: string; isPrimary: boolean }>;
}

function FlowerHead({
  x,
  y,
  scale,
  palette,
}: {
  x: number;
  y: number;
  scale: number;
  palette: string;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} filter="url(#flowerDepth)">
      <g className="flower-head-sway" style={{ animationDelay: `-${(x % 3) * 0.7}s` }}>
        {Array.from({ length: 10 }, (_, index) => (
          <ellipse
            key={index}
            cx="0"
            cy="-35"
            rx="13"
            ry="34"
            transform={`rotate(${index * 36})`}
            fill={palette}
            stroke="rgba(255,255,255,.45)"
            strokeWidth="1.5"
          />
        ))}
        {Array.from({ length: 7 }, (_, index) => (
          <ellipse
            key={`inner-${index}`}
            cx="0"
            cy="-18"
            rx="9"
            ry="22"
            transform={`rotate(${index * (360 / 7) + 17})`}
            fill="url(#innerPetal)"
            opacity=".9"
          />
        ))}
        <circle r="14" fill="url(#flowerHeart)" stroke="rgba(255,255,255,.6)" strokeWidth="2" />
        <circle cx="-4" cy="-4" r="3" fill="rgba(255,255,255,.76)" />
      </g>
    </g>
  );
}

function SculptedBouquet() {
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  function move(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'touch') return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: x * 8, y: y * -8 });
  }

  return (
    <div
      className="flower-stage relative mx-auto aspect-[0.95] w-full max-w-[520px]"
      onPointerMove={move}
      onPointerLeave={() => setTilt({ x: 0, y: 0 })}
    >
      <div
        aria-hidden="true"
        className="border-primary/10 bg-card absolute inset-[9%_8%_6%_5%] rotate-[-5deg] rounded-[48%_48%_37%_37%] border shadow-[0_36px_90px_-55px_color-mix(in_srgb,var(--foreground)_55%,transparent)]"
      />
      <div
        className="bouquet-card border-border bg-card absolute inset-[4%_11%_9%_2%] overflow-hidden rounded-[47%_47%_34%_34%] border p-2 shadow-[0_32px_80px_-45px_color-mix(in_srgb,var(--foreground)_48%,transparent)] sm:p-3"
        style={{ transform: `perspective(900px) rotateX(${tilt.y}deg) rotateY(${tilt.x}deg)` }}
      >
        <div className="relative h-full overflow-hidden rounded-[46%_46%_33%_33%] bg-[radial-gradient(ellipse_at_50%_35%,color-mix(in_srgb,var(--primary)_10%,var(--card))_0%,var(--card)_68%)]">
          <div className="border-primary/10 absolute inset-x-[10%] top-[14%] h-[63%] rounded-[50%] border bg-[radial-gradient(ellipse_at_50%_50%,color-mix(in_srgb,var(--secondary)_60%,transparent),transparent_68%)]" />
          <svg
            viewBox="0 0 500 520"
            role="img"
            aria-label="Sculptural bouquet of handmade flowers with layered, dimensional petals"
            className="absolute inset-0 h-full w-full drop-shadow-[0_20px_14px_rgba(51,35,40,.16)]"
          >
            <defs>
              <filter
                id="flowerDepth"
                x="-55%"
                y="-55%"
                width="210%"
                height="210%"
                colorInterpolationFilters="sRGB"
              >
                <feDropShadow
                  dx="0"
                  dy="4"
                  stdDeviation="3.5"
                  floodColor="#38272c"
                  floodOpacity=".22"
                />
                <feDropShadow
                  dx="-1"
                  dy="-1"
                  stdDeviation="1"
                  floodColor="#ffffff"
                  floodOpacity=".28"
                />
              </filter>
              <linearGradient id="petalRose" x1="0" y1="0" x2="1" y2="1">
                <stop stopColor="var(--primary)" stopOpacity=".84" />
                <stop offset=".52" stopColor="var(--primary)" />
                <stop offset="1" stopColor="var(--brand-rose-soft)" />
              </linearGradient>
              <linearGradient id="petalBlush" x1="0" y1="0" x2=".9" y2="1">
                <stop stopColor="var(--brand-rose-soft)" />
                <stop offset=".62" stopColor="var(--primary)" stopOpacity=".78" />
                <stop offset="1" stopColor="var(--primary)" />
              </linearGradient>
              <linearGradient id="petalHoney" x1="0" y1="0" x2="1" y2="1">
                <stop stopColor="var(--brand-honey)" stopOpacity=".72" />
                <stop offset=".6" stopColor="var(--brand-honey)" />
                <stop offset="1" stopColor="var(--primary)" stopOpacity=".65" />
              </linearGradient>
              <linearGradient id="innerPetal" x1="0" y1="0" x2="1" y2="1">
                <stop stopColor="white" stopOpacity=".34" />
                <stop offset="1" stopColor="var(--brand-rose-soft)" stopOpacity=".5" />
              </linearGradient>
              <radialGradient id="flowerHeart">
                <stop stopColor="var(--brand-honey)" />
                <stop offset="1" stopColor="var(--primary)" />
              </radialGradient>
              <linearGradient id="stem" x1="0" y1="0" x2="1" y2="0">
                <stop stopColor="var(--brand-sage)" />
                <stop offset=".48" stopColor="var(--accent-foreground)" />
                <stop offset="1" stopColor="var(--brand-sage)" />
              </linearGradient>
            </defs>
            <path
              d="M205 164 C209 248 222 313 255 420"
              fill="none"
              stroke="url(#stem)"
              strokeWidth="7"
              strokeLinecap="round"
            />
            <path
              d="M310 198 C302 274 287 344 257 422"
              fill="none"
              stroke="url(#stem)"
              strokeWidth="6"
              strokeLinecap="round"
            />
            <path
              d="M135 235 C165 300 198 358 252 424"
              fill="none"
              stroke="url(#stem)"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <path
              d="M201 285 C164 258 140 265 128 300 C160 309 184 306 201 285Z"
              fill="var(--brand-sage)"
              opacity=".86"
            />
            <path
              d="M293 294 C334 264 360 275 369 310 C338 315 311 311 293 294Z"
              fill="var(--accent-foreground)"
              opacity=".84"
            />
            <path
              d="M224 349 C188 327 168 338 164 367 C194 376 215 370 224 349Z"
              fill="var(--accent-foreground)"
              opacity=".86"
            />
            <path
              d="M271 339 C307 321 328 334 329 364 C298 371 278 362 271 339Z"
              fill="var(--brand-sage)"
              opacity=".9"
            />
            <FlowerHead x={205} y={156} scale={1.18} palette="url(#petalRose)" />
            <FlowerHead x={316} y={196} scale={0.92} palette="url(#petalBlush)" />
            <FlowerHead x={128} y={234} scale={0.72} palette="url(#petalHoney)" />
          </svg>
          <div
            aria-hidden="true"
            className="border-primary/10 absolute bottom-[9%] left-1/2 h-[30%] w-[52%] -translate-x-1/2 rounded-b-[45%] rounded-t-[14%] border bg-[linear-gradient(145deg,color-mix(in_srgb,var(--secondary)_92%,white),var(--secondary))] shadow-inner"
          />
          <div className="border-border bg-background/90 text-foreground absolute bottom-[17%] left-1/2 -translate-x-1/2 -rotate-[4deg] rounded-full border px-3 py-1.5 font-serif text-xs italic shadow-sm sm:px-4 sm:py-2 sm:text-sm">
            made slowly, with love
          </div>
        </div>
      </div>
      <span aria-hidden="true" className="bloom-petal bloom-petal-one" />
      <span aria-hidden="true" className="bloom-petal bloom-petal-two" />
      <span aria-hidden="true" className="bloom-petal bloom-petal-three" />
      <div className="float-note border-border bg-card text-primary absolute right-0 top-[16%] flex h-14 w-14 rotate-[11deg] items-center justify-center rounded-2xl border shadow-lg sm:right-[-1%]">
        <Heart className="h-6 w-6" aria-hidden="true" />
      </div>
      <div className="float-note border-border bg-card text-foreground absolute bottom-[8%] left-0 flex items-center gap-2 rounded-full border px-3 py-2 text-[11px] font-semibold shadow-lg sm:left-[-2%] sm:text-xs">
        <Gift className="text-primary h-4 w-4" aria-hidden="true" />A bloom that stays
      </div>
    </div>
  );
}

function ProductCarousel() {
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [view, setView] = useState<'rail' | 'grid'>('rail');
  const carousel = useRef<HTMLDivElement>(null);
  const edgeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [edge, setEdge] = useState<'start' | 'end' | null>(null);
  const { addItem } = useCart();

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/products?limit=12&sortBy=name&sortOrder=asc', {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (response) => {
        const payload = (await response.json()) as { data?: StoreProduct[]; error?: string };
        if (!response.ok) throw new Error(payload.error || 'We could not load the collection.');
        setProducts(payload.data ?? []);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setError(cause instanceof Error ? cause.message : 'We could not load the collection.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  useEffect(
    () => () => {
      if (edgeTimer.current) clearTimeout(edgeTimer.current);
    },
    []
  );

  function scroll(direction: -1 | 1) {
    if (!carousel.current) return;
    const atStart = carousel.current.scrollLeft <= 1;
    const atEnd =
      carousel.current.scrollLeft + carousel.current.clientWidth >=
      carousel.current.scrollWidth - 1;
    if ((direction < 0 && atStart) || (direction > 0 && atEnd)) {
      stretchAtEdge(direction < 0 ? 'start' : 'end');
      return;
    }
    carousel.current.scrollBy({
      left: direction * Math.min(carousel.current.clientWidth * 0.85, 560),
      behavior: 'smooth',
    });
  }

  function stretchAtEdge(direction: 'start' | 'end') {
    setEdge(null);
    if (edgeTimer.current) clearTimeout(edgeTimer.current);
    requestAnimationFrame(() => setEdge(direction));
    edgeTimer.current = setTimeout(() => setEdge(null), 280);
  }

  function handleRailWheel(event: WheelEvent<HTMLDivElement>) {
    const rail = event.currentTarget;
    const atStart = rail.scrollLeft <= 1;
    const atEnd = rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 1;
    const direction = event.deltaX || event.deltaY;
    if (direction < 0 && atStart) stretchAtEdge('start');
    if (direction > 0 && atEnd) stretchAtEdge('end');
  }

  return (
    <section
      id="the-collection"
      className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24"
    >
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4 sm:mb-9">
        <div>
          <p className="text-primary text-xs font-bold uppercase tracking-[0.2em]">
            From our little studio
          </p>
          <h2 className="text-foreground mt-2 font-serif text-3xl font-medium tracking-tight sm:text-4xl">
            A few lovely things
          </h2>
          <p className="text-muted-foreground mt-2 max-w-lg text-sm leading-6">
            Small batches, thoughtful details, and flowers made to stay.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/products"
            className="text-primary mr-1 inline-flex h-10 items-center gap-1.5 text-xs font-bold sm:mr-2 sm:text-sm"
          >
            See everything <MoveUpRight className="h-4 w-4" />
          </Link>
          <div
            role="group"
            aria-label="Choose product layout"
            className="border-border bg-card flex items-center gap-1 rounded-full border p-1"
          >
            <button
              type="button"
              aria-pressed={view === 'rail'}
              onClick={() => setView('rail')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition ${view === 'rail' ? 'bg-secondary text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
            >
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" /> Scroll
            </button>
            <button
              type="button"
              aria-pressed={view === 'grid'}
              onClick={() => setView('grid')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition ${view === 'grid' ? 'bg-secondary text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
            >
              <Grid2X2 className="h-3.5 w-3.5" aria-hidden="true" /> Grid
            </button>
          </div>
          {view === 'rail' && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => scroll(-1)}
                aria-label="Scroll products left"
                className="border-border bg-card text-foreground hover:border-primary/40 hover:text-primary flex h-9 w-9 items-center justify-center rounded-full border transition"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => scroll(1)}
                aria-label="Scroll products right"
                className="border-border bg-card text-foreground hover:border-primary/40 hover:text-primary flex h-9 w-9 items-center justify-center rounded-full border transition"
              >
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </div>
      {error && (
        <p
          role="alert"
          className="border-border bg-muted text-muted-foreground rounded-2xl border p-5 text-sm"
        >
          {error}{' '}
          <Link href="/products" className="text-primary ml-1 font-semibold">
            Browse the collection
          </Link>
        </p>
      )}
      {loading ? (
        <div
          role="status"
          className={`gap-4 ${view === 'rail' ? 'flex overflow-hidden' : 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'}`}
        >
          {[0, 1, 2, 3].map((item) => (
            <div
              key={item}
              className={`border-border bg-card animate-pulse rounded-[24px] border p-2 ${view === 'rail' ? 'min-w-[76%] sm:min-w-[calc(50%-8px)] lg:min-w-[calc(25%-12px)]' : ''}`}
            >
              <div className="bg-muted aspect-[.92] rounded-[18px]" />
              <div className="p-3">
                <div className="bg-muted h-4 w-2/3 rounded" />
                <div className="bg-muted mt-3 h-3 w-1/3 rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="border-border bg-card rounded-3xl border px-6 py-12 text-center">
          <p className="text-foreground font-serif text-2xl">
            The next little batch is taking shape.
          </p>
          <p className="text-muted-foreground mt-2 text-sm">
            Come back soon to see what’s blooming.
          </p>
        </div>
      ) : (
        <div
          ref={carousel}
          onWheel={view === 'rail' ? handleRailWheel : undefined}
          aria-label="Featured handmade flowers"
          data-edge={view === 'rail' ? (edge ?? undefined) : undefined}
          className={`gap-4 ${view === 'rail' ? 'product-rail flex snap-x snap-mandatory overflow-x-auto scroll-smooth pb-4 [scrollbar-width:thin]' : 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'}`}
        >
          {products.map((product) => {
            const variant = product.variants?.[0];
            const image = product.images?.find((entry) => entry.isPrimary) ?? product.images?.[0];
            return (
              <article
                key={product.id}
                className={`border-border bg-card group overflow-hidden rounded-[24px] border shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-lg ${view === 'rail' ? 'min-w-[78%] snap-start sm:min-w-[calc(50%-8px)] lg:min-w-[calc(25%-12px)]' : 'min-w-0'}`}
              >
                <Link href={`/products/${encodeURIComponent(product.slug)}`} className="block">
                  <div className="bg-secondary relative aspect-[.92] overflow-hidden">
                    {image?.url ? (
                      <Image
                        src={image.url}
                        alt={image.alt || product.name}
                        fill
                        sizes={
                          view === 'rail'
                            ? '(max-width: 640px) 78vw, (max-width: 1024px) 48vw, 25vw'
                            : '(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw'
                        }
                        unoptimized
                        className="object-cover transition duration-500 group-hover:scale-[1.04]"
                      />
                    ) : (
                      <div className="text-primary/50 flex h-full items-center justify-center">
                        <Flower2 className="h-16 w-16" strokeWidth={1} />
                      </div>
                    )}
                    <span className="border-border/70 bg-background/85 text-foreground absolute left-3 top-3 rounded-full border px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.14em] backdrop-blur">
                      Made by hand
                    </span>
                  </div>
                  <div className="p-4">
                    <h3 className="text-foreground line-clamp-1 font-serif text-lg">
                      {product.name}
                    </h3>
                    <p className="text-muted-foreground mt-1 line-clamp-2 min-h-10 text-xs leading-5">
                      {product.description}
                    </p>
                    <p className="text-foreground mt-3 text-sm font-bold">
                      {formatPrice(variant?.salePrice ?? variant?.price ?? product.basePrice)}
                    </p>
                  </div>
                </Link>
                {variant && (
                  <button
                    type="button"
                    onClick={() =>
                      addItem({
                        productId: product.id,
                        variantId: variant.id,
                        productName: product.name,
                        productSlug: product.slug,
                        variantName: variant.name,
                        unitPrice: variant.salePrice ?? variant.price,
                        imageUrl: image?.url,
                      })
                    }
                    className="border-primary/30 text-primary hover:bg-primary hover:text-primary-foreground mx-4 mb-4 inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-xs font-bold transition"
                  >
                    Add a little joy <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default function HomeLanding() {
  return (
    <main>
      <section className="border-border/70 relative isolate overflow-hidden border-b">
        <div
          aria-hidden="true"
          className="paper-texture pointer-events-none absolute inset-0 -z-10 opacity-50"
        />
        <div
          aria-hidden="true"
          className="bg-primary/10 absolute -right-36 top-8 -z-10 h-[32rem] w-[32rem] rounded-full blur-3xl sm:right-[-5rem]"
        />
        <div className="mx-auto grid min-h-[600px] max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 md:grid-cols-[.95fr_1.05fr] md:gap-4 lg:px-8 lg:py-16">
          <div className="relative z-10 max-w-xl md:py-8">
            <p className="border-primary/20 bg-card/75 text-primary inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-[10px] font-bold uppercase tracking-[.2em] shadow-sm">
              <Sparkles className="h-3.5 w-3.5" />A small handmade garden
            </p>
            <h1 className="text-foreground mt-7 font-serif text-[clamp(3rem,7vw,5.9rem)] font-medium leading-[.96] tracking-[-.055em]">
              Flowers for
              <br />
              the{' '}
              <span className="text-primary relative inline-block italic">
                long story.
                <svg
                  aria-hidden="true"
                  viewBox="0 0 270 18"
                  className="absolute -bottom-3 left-0 w-full overflow-visible"
                >
                  <path
                    d="M5 12 C65 2 196 2 263 9"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    opacity=".55"
                  />
                </svg>
              </span>
            </h1>
            <p className="text-muted-foreground mt-7 max-w-md text-base leading-7 sm:text-lg sm:leading-8">
              Playful, petal-by-petal flowers made by hand. A little colour for your room, or a
              keepsake for someone you love.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href="/products"
                className="bg-primary text-primary-foreground inline-flex min-h-12 items-center gap-2 rounded-full px-6 text-sm font-bold shadow-[0_9px_25px_-13px_var(--primary)] transition duration-300 hover:-translate-y-0.5 hover:brightness-95"
              >
                Shop the collection <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="text-muted-foreground mt-9 flex items-center gap-3 text-xs font-medium">
              <span className="flex -space-x-2">
                <span className="border-background bg-primary/45 h-7 w-7 rounded-full border-2" />
                <span className="border-background bg-secondary h-7 w-7 rounded-full border-2" />
                <span className="border-background bg-accent h-7 w-7 rounded-full border-2" />
              </span>
              Made in small bunches, never mass-made
            </div>
          </div>
          <SculptedBouquet />
        </div>
        <div
          aria-hidden="true"
          className="via-primary/30 absolute bottom-0 left-0 right-0 h-px bg-gradient-to-r from-transparent to-transparent"
        />
      </section>

      <section className="border-border mx-auto grid max-w-7xl gap-0 border-b px-4 sm:grid-cols-3 sm:px-6 lg:px-8">
        <div className="border-border flex items-center gap-3 border-b py-5 sm:border-b-0 sm:border-r sm:pr-6">
          <span className="bg-secondary text-primary flex h-9 w-9 items-center justify-center rounded-xl">
            <Flower2 className="h-4 w-4" />
          </span>
          <div>
            <p className="text-foreground text-xs font-bold">Petal by petal</p>
            <p className="text-muted-foreground mt-0.5 text-[11px]">Each one shaped by hand</p>
          </div>
        </div>
        <div className="border-border flex items-center gap-3 border-b py-5 sm:border-b-0 sm:border-r sm:px-6">
          <span className="bg-secondary text-primary flex h-9 w-9 items-center justify-center rounded-xl">
            <Heart className="h-4 w-4" />
          </span>
          <div>
            <p className="text-foreground text-xs font-bold">Made to be kept</p>
            <p className="text-muted-foreground mt-0.5 text-[11px]">A bloom for the long run</p>
          </div>
        </div>
        <div className="flex items-center gap-3 py-5 sm:pl-6">
          <span className="bg-secondary text-primary flex h-9 w-9 items-center justify-center rounded-xl">
            <Gift className="h-4 w-4" />
          </span>
          <div>
            <p className="text-foreground text-xs font-bold">Wrapped with care</p>
            <p className="text-muted-foreground mt-0.5 text-[11px]">For people worth celebrating</p>
          </div>
        </div>
      </section>

      <ProductCarousel />

      <section
        id="our-story"
        className="mx-auto grid max-w-7xl gap-8 px-4 pb-16 pt-4 sm:px-6 md:grid-cols-[.9fr_1.1fr] md:items-center lg:px-8 lg:pb-24"
      >
        <div className="border-border bg-secondary relative overflow-hidden rounded-[30px] border p-8 sm:p-11">
          <div
            aria-hidden="true"
            className="border-primary/20 absolute -right-8 -top-8 h-32 w-32 rounded-full border"
          />
          <div
            aria-hidden="true"
            className="border-primary/20 absolute -right-3 -top-3 h-20 w-20 rounded-full border"
          />
          <p className="text-primary text-xs font-bold uppercase tracking-[.18em]">
            A note from the studio
          </p>
          <p className="text-foreground mt-5 max-w-md font-serif text-3xl leading-snug sm:text-[2.45rem]">
            “A real flower is lovely. A handmade one knows how much you care.”
          </p>
          <p className="text-muted-foreground mt-5 text-sm leading-6">
            We make keepsakes for the moments you want to hold on to. Every colour, curve, and tiny
            detail gets a little time of its own.
          </p>
        </div>
        <div className="py-3 md:pl-10">
          <p className="text-primary text-xs font-bold uppercase tracking-[.2em]">
            A little about us
          </p>
          <h2 className="text-foreground mt-3 max-w-lg font-serif text-3xl font-medium leading-tight sm:text-4xl">
            A handmade thing carries a bit of its maker.
          </h2>
          <p className="text-muted-foreground mt-4 max-w-xl text-sm leading-7">
            Duggu Arts is a small world of colourful flowers and thoughtful gifts. Choose a piece
            from the garden, then we’ll help it find its way to you.
          </p>
          <Link
            href="/products"
            className="text-primary mt-7 inline-flex items-center gap-2 text-sm font-bold transition hover:gap-3"
          >
            Come see what’s blooming <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </main>
  );
}
