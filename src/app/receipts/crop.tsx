"use client";

import { CropIcon, RotateCcwIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

// Corners in image-relative 0–1 coords: top-left, top-right, bottom-right, bottom-left
export type Point = { x: number; y: number };
export type Quad = [Point, Point, Point, Point];

const INSET = 0.08;
const DEFAULT_QUAD: Quad = [
  { x: INSET, y: INSET },
  { x: 1 - INSET, y: INSET },
  { x: 1 - INSET, y: 1 - INSET },
  { x: INSET, y: 1 - INSET },
];
const LOUPE_SIZE = 112;
const LOUPE_ZOOM = 3;

// Projective map from the unit square onto quad `q` (Heckbert's square-to-quad)
function squareToQuad(q: Quad) {
  const [p0, p1, p2, p3] = q;
  const dx1 = p1.x - p2.x,
    dx2 = p3.x - p2.x,
    dx3 = p0.x - p1.x + p2.x - p3.x;
  const dy1 = p1.y - p2.y,
    dy2 = p3.y - p2.y,
    dy3 = p0.y - p1.y + p2.y - p3.y;
  let g = 0,
    h = 0;
  if (Math.abs(dx3) > 1e-9 || Math.abs(dy3) > 1e-9) {
    const den = dx1 * dy2 - dx2 * dy1;
    g = (dx3 * dy2 - dx2 * dy3) / den;
    h = (dx1 * dy3 - dx3 * dy1) / den;
  }
  const a = p1.x - p0.x + g * p1.x,
    b = p3.x - p0.x + h * p3.x,
    c = p0.x;
  const d = p1.y - p0.y + g * p1.y,
    e = p3.y - p0.y + h * p3.y,
    f = p0.y;
  return (u: number, v: number): [number, number] => {
    const w = g * u + h * v + 1;
    return [(a * u + b * v + c) / w, (d * u + e * v + f) / w];
  };
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

// Flattens the quad region of `src` into an upright rectangle, bilinear sampled
export function warp(src: HTMLCanvasElement, quad: Quad): HTMLCanvasElement {
  const sw = src.width,
    sh = src.height;
  const px = quad.map((p) => ({ x: p.x * sw, y: p.y * sh })) as Quad;
  const width = Math.max(1, Math.round(Math.max(dist(px[0], px[1]), dist(px[3], px[2]))));
  const height = Math.max(1, Math.round(Math.max(dist(px[0], px[3]), dist(px[1], px[2]))));

  const input = src.getContext("2d")!.getImageData(0, 0, sw, sh).data;
  const out = new ImageData(width, height);
  const map = squareToQuad(px);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [fx, fy] = map((x + 0.5) / width, (y + 0.5) / height);
      const sx = Math.min(sw - 1, Math.max(0, fx - 0.5));
      const sy = Math.min(sh - 1, Math.max(0, fy - 0.5));
      const x0 = Math.floor(sx),
        y0 = Math.floor(sy);
      const x1 = Math.min(sw - 1, x0 + 1),
        y1 = Math.min(sh - 1, y0 + 1);
      const tx = sx - x0,
        ty = sy - y0;
      const i00 = (y0 * sw + x0) * 4,
        i10 = (y0 * sw + x1) * 4;
      const i01 = (y1 * sw + x0) * 4,
        i11 = (y1 * sw + x1) * 4;
      const o = (y * width + x) * 4;
      for (let k = 0; k < 3; k++) {
        const top = input[i00 + k] * (1 - tx) + input[i10 + k] * tx;
        const bottom = input[i01 + k] * (1 - tx) + input[i11 + k] * tx;
        out.data[o + k] = top * (1 - ty) + bottom * ty;
      }
      out.data[o + 3] = 255;
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")!.putImageData(out, 0, 0);
  return canvas;
}

export function Cropper({
  imageUrl,
  initialQuad = DEFAULT_QUAD,
  label,
  onConfirm,
  onSkip,
  onCancel,
}: {
  imageUrl: string;
  initialQuad?: Quad;
  label?: string;
  onConfirm: (quad: Quad) => void;
  onSkip: () => void;
  onCancel: () => void;
}) {
  const [quad, setQuad] = useState<Quad>(initialQuad);
  const [active, setActive] = useState<number | null>(null);
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  const grab = useRef({ dx: 0, dy: 0 });

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) =>
      setBox({ width: entry.contentRect.width, height: entry.contentRect.height }),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  const toRelative = (e: React.PointerEvent) => {
    const rect = frame.current!.getBoundingClientRect();
    return { x: (e.clientX - rect.left) / rect.width, y: (e.clientY - rect.top) / rect.height };
  };

  const polygon = quad.map((p) => `${p.x * 100},${p.y * 100}`).join(" ");
  const point = active !== null ? quad[active] : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Crop receipt"
      // `dark` switches the shadcn tokens inside to the dark theme over the black backdrop
      className="dark fixed inset-0 z-50 flex flex-col items-center gap-3 bg-black/85 p-4 text-foreground"
    >
      <p className="text-sm text-muted-foreground">
        Drag the dots onto the receipt&apos;s corners{label ? ` · ${label}` : ""}
      </p>

      <div className="flex min-h-0 w-full flex-1 items-center justify-center">
        <div ref={frame} className="relative touch-none select-none">
          {/* eslint-disable-next-line @next/next/no-img-element -- local blob URL */}
          <img
            src={imageUrl}
            alt="Receipt to crop"
            draggable={false}
            className="block max-h-[calc(100dvh-9rem)] max-w-full"
          />
          <svg
            className="pointer-events-none absolute inset-0 h-full w-full"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
          >
            <path
              d={`M0,0H100V100H0Z M${polygon.replaceAll(" ", " L")}Z`}
              fillRule="evenodd"
              fill="rgb(0 0 0 / 0.5)"
            />
            <polygon
              points={polygon}
              fill="none"
              stroke="#38bdf8"
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
            />
          </svg>

          {quad.map((p, i) => (
            <button
              key={i}
              type="button"
              aria-label={["Top-left", "Top-right", "Bottom-right", "Bottom-left"][i] + " corner"}
              className="absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 cursor-grab items-center justify-center active:cursor-grabbing"
              style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                const r = toRelative(e);
                grab.current = { dx: p.x - r.x, dy: p.y - r.y };
                setActive(i);
              }}
              onPointerMove={(e) => {
                if (active !== i) return;
                const r = toRelative(e);
                const next = [...quad] as Quad;
                next[i] = {
                  x: Math.min(1, Math.max(0, r.x + grab.current.dx)),
                  y: Math.min(1, Math.max(0, r.y + grab.current.dy)),
                };
                setQuad(next);
              }}
              onPointerUp={() => setActive(null)}
              onPointerCancel={() => setActive(null)}
            >
              <span className="h-5 w-5 rounded-full border-2 border-white bg-sky-400 shadow" />
            </button>
          ))}

          {/* Magnified view of the corner under the finger */}
          {point && box && (
            <div
              className="pointer-events-none absolute top-2 overflow-hidden rounded-full border-2 border-white shadow-lg"
              style={{
                width: LOUPE_SIZE,
                height: LOUPE_SIZE,
                ...(point.x < 0.5 && point.y < 0.4 ? { right: 8 } : { left: 8 }),
                backgroundImage: `url(${imageUrl})`,
                backgroundRepeat: "no-repeat",
                backgroundSize: `${box.width * LOUPE_ZOOM}px ${box.height * LOUPE_ZOOM}px`,
                backgroundPosition: `${LOUPE_SIZE / 2 - point.x * box.width * LOUPE_ZOOM}px ${LOUPE_SIZE / 2 - point.y * box.height * LOUPE_ZOOM}px`,
              }}
            >
              <span className="absolute top-1/2 left-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-sky-400" />
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap justify-center gap-2">
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="button" variant="ghost" onClick={() => setQuad(initialQuad)}>
          <RotateCcwIcon data-icon="inline-start" />
          Reset
        </Button>
        <Button type="button" variant="ghost" onClick={onSkip}>
          Use whole image
        </Button>
        <Button type="button" onClick={() => onConfirm(quad)}>
          <CropIcon data-icon="inline-start" />
          Crop &amp; upload
        </Button>
      </div>
    </div>
  );
}
