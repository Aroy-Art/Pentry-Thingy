import type { Point, Quad } from "./crop";

// Detection runs on a small copy; corners only need to be close enough to drag
const DETECT_EDGE = 320;
const BLUR_RADIUS = 2;
const MIN_AREA = 0.05;
// A blob this big is almost always the background (e.g. receipt on a white table)
const MAX_AREA = 0.92;

// Receipt paper is bright and unsaturated, so score pixels by their darkest channel
function whiteness(data: Uint8ClampedArray, n: number) {
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = Math.min(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
  }
  return out;
}

// Separable box blur; washes printed text out of the paper
function blur(src: Float32Array, w: number, h: number, r: number) {
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0,
        count = 0;
      for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++, count++)
        sum += src[y * w + k];
      tmp[y * w + x] = sum / count;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0,
        count = 0;
      for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++, count++)
        sum += tmp[k * w + x];
      out[y * w + x] = sum / count;
    }
  }
  return out;
}

function otsu(values: Float32Array) {
  const hist = new Array<number>(256).fill(0);
  for (const v of values) hist[Math.min(255, Math.round(v))]++;
  const total = values.length;
  let sumAll = 0;
  for (let i = 0; i < 256; i++) sumAll += i * hist[i];
  let sumBg = 0,
    weightBg = 0,
    best = 0,
    threshold = 128;
  for (let t = 0; t < 256; t++) {
    weightBg += hist[t];
    if (weightBg === 0) continue;
    const weightFg = total - weightBg;
    if (weightFg === 0) break;
    sumBg += t * hist[t];
    const meanBg = sumBg / weightBg;
    const meanFg = (sumAll - sumBg) / weightFg;
    const between = weightBg * weightFg * (meanBg - meanFg) ** 2;
    if (between > best) {
      best = between;
      threshold = t;
    }
  }
  return threshold;
}

// Pixel indices of the largest 4-connected region of `mask`
function largestComponent(mask: Uint8Array, w: number, h: number) {
  const seen = new Uint8Array(mask.length);
  const stack = new Int32Array(mask.length);
  let best: number[] = [];
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || seen[start]) continue;
    const pixels: number[] = [];
    let top = 0;
    const visit = (j: number) => {
      if (!mask[j] || seen[j]) return;
      seen[j] = 1;
      stack[top++] = j;
    };
    visit(start);
    while (top > 0) {
      const i = stack[--top];
      pixels.push(i);
      const x = i % w,
        y = (i - x) / w;
      if (x > 0) visit(i - 1);
      if (x < w - 1) visit(i + 1);
      if (y > 0) visit(i - w);
      if (y < h - 1) visit(i + w);
    }
    if (pixels.length > best.length) best = pixels;
  }
  return best;
}

const cross = (o: Point, a: Point, b: Point) =>
  (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

function isConvex(q: Quad) {
  const signs = q.map((p, i) => Math.sign(cross(p, q[(i + 1) % 4], q[(i + 2) % 4])));
  return signs.every((s) => s === signs[0] && s !== 0);
}

// Best-guess receipt corners in 0–1 image coords, or null if nothing plausible
export function detectQuad(source: HTMLCanvasElement): Quad | null {
  const scale = Math.min(1, DETECT_EDGE / Math.max(source.width, source.height));
  const w = Math.max(1, Math.round(source.width * scale));
  const h = Math.max(1, Math.round(source.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(source, 0, 0, w, h);
  const n = w * h;

  const values = blur(whiteness(ctx.getImageData(0, 0, w, h).data, n), w, h, BLUR_RADIUS);
  const threshold = otsu(values);
  const mask = new Uint8Array(n);
  for (let i = 0; i < n; i++) mask[i] = values[i] > threshold ? 1 : 0;

  const pixels = largestComponent(mask, w, h);
  if (pixels.length < MIN_AREA * n || pixels.length > MAX_AREA * n) return null;

  // Orientation from second moments, so tilted receipts get real corners
  let cx = 0,
    cy = 0;
  for (const i of pixels) {
    cx += i % w;
    cy += Math.floor(i / w);
  }
  cx /= pixels.length;
  cy /= pixels.length;
  let mxx = 0,
    myy = 0,
    mxy = 0;
  for (const i of pixels) {
    const dx = (i % w) - cx,
      dy = Math.floor(i / w) - cy;
    mxx += dx * dx;
    myy += dy * dy;
    mxy += dx * dy;
  }
  const angle = 0.5 * Math.atan2(2 * mxy, mxx - myy);
  const cos = Math.cos(angle),
    sin = Math.sin(angle);

  // In the blob's own frame, corners are the extremes along both diagonals
  const extremes = [-Infinity, -Infinity, -Infinity, -Infinity];
  const corners: Point[] = [];
  for (const i of pixels) {
    const x = (i % w) + 0.5,
      y = Math.floor(i / w) + 0.5;
    const s = (x - cx) * cos + (y - cy) * sin;
    const t = -(x - cx) * sin + (y - cy) * cos;
    const scores = [s + t, s - t, -s - t, -s + t];
    for (let k = 0; k < 4; k++) {
      if (scores[k] > extremes[k]) {
        extremes[k] = scores[k];
        corners[k] = { x, y };
      }
    }
  }

  // Order clockwise from the top-left in image space
  const ordered = corners
    .map((p) => ({ x: p.x / w, y: p.y / h }))
    .sort(
      (a, b) => Math.atan2(a.y - cy / h, a.x - cx / w) - Math.atan2(b.y - cy / h, b.x - cx / w),
    );
  const first = ordered.reduce(
    (best, p, i) => (p.x + p.y < ordered[best].x + ordered[best].y ? i : best),
    0,
  );
  const quad = [0, 1, 2, 3].map((k) => ordered[(first + k) % 4]) as Quad;

  return isConvex(quad) ? quad : null;
}
