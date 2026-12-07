import jpeg from "jpeg-js";

export type RawImage = { width: number; height: number; data: Uint8Array };

export function decodeJpeg(bytes: Uint8Array): RawImage {
  const { width, height, data } = jpeg.decode(bytes, {
    useTArray: true,
    formatAsRGBA: true,
    maxMemoryUsageInMB: 1024,
  });
  return { width, height, data };
}

export function encodeJpeg(image: RawImage, quality = 90): Uint8Array {
  return new Uint8Array(jpeg.encode(image, quality).data);
}

export function crop(
  image: RawImage,
  x: number,
  y: number,
  width: number,
  height: number,
): RawImage {
  const data = new Uint8Array(width * height * 4);
  for (let row = 0; row < height; row++) {
    const start = ((y + row) * image.width + x) * 4;
    data.set(image.data.subarray(start, start + width * 4), row * width * 4);
  }
  return { width, height, data };
}

// Box-filter downscale; averaging keeps thin receipt text legible, unlike nearest-neighbour
export function downscale(image: RawImage, scale: number): RawImage {
  if (scale >= 1) return image;
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const y0 = Math.floor(y / scale);
    const y1 = Math.min(image.height, Math.max(y0 + 1, Math.floor((y + 1) / scale)));
    for (let x = 0; x < width; x++) {
      const x0 = Math.floor(x / scale);
      const x1 = Math.min(image.width, Math.max(x0 + 1, Math.floor((x + 1) / scale)));
      const sum = [0, 0, 0, 0];
      for (let sy = y0; sy < y1; sy++) {
        for (let sx = x0; sx < x1; sx++) {
          const i = (sy * image.width + sx) * 4;
          sum[0] += image.data[i];
          sum[1] += image.data[i + 1];
          sum[2] += image.data[i + 2];
          sum[3] += image.data[i + 3];
        }
      }
      const n = (y1 - y0) * (x1 - x0);
      const o = (y * width + x) * 4;
      for (let c = 0; c < 4; c++) data[o + c] = sum[c] / n;
    }
  }
  return { width, height, data };
}

// Bilinear; gives small receipt text more of the model's 32 px image tokens
export function upscale(image: RawImage, scale: number): RawImage {
  if (scale <= 1) return image;
  const width = Math.round(image.width * scale);
  const height = Math.round(image.height * scale);
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const sy = Math.min(image.height - 1, Math.max(0, (y + 0.5) / scale - 0.5));
    const y0 = Math.floor(sy);
    const y1 = Math.min(image.height - 1, y0 + 1);
    const fy = sy - y0;
    for (let x = 0; x < width; x++) {
      const sx = Math.min(image.width - 1, Math.max(0, (x + 0.5) / scale - 0.5));
      const x0 = Math.floor(sx);
      const x1 = Math.min(image.width - 1, x0 + 1);
      const fx = sx - x0;
      const a = (y0 * image.width + x0) * 4;
      const b = (y0 * image.width + x1) * 4;
      const c = (y1 * image.width + x0) * 4;
      const d = (y1 * image.width + x1) * 4;
      const o = (y * width + x) * 4;
      for (let k = 0; k < 4; k++) {
        const top = image.data[a + k] * (1 - fx) + image.data[b + k] * fx;
        const bottom = image.data[c + k] * (1 - fx) + image.data[d + k] * fx;
        data[o + k] = top * (1 - fy) + bottom * fy;
      }
    }
  }
  return { width, height, data };
}

// Scale up or down to roughly `pixels`, upscaling at most `maxUpscale`×
export function fitPixels(image: RawImage, pixels: number, maxUpscale = 1): RawImage {
  const scale = Math.sqrt(pixels / (image.width * image.height));
  return scale < 1 ? downscale(image, scale) : upscale(image, Math.min(scale, maxUpscale));
}
