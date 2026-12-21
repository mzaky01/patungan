async function decode(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

function draw(image: ImageBitmap | HTMLImageElement, maxSide: number) {
  const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return { canvas, ctx };
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Foto gagal diproses'))), type, quality),
  );

/** Memperkecil foto sebelum dikirim, supaya hemat kuota dan cepat. */
export async function shrinkPhoto(file: Blob, maxSide = 1600, maxBytes = 850_000): Promise<Blob> {
  const image = await decode(file);
  try {
    let side = maxSide;
    for (let attempt = 0; attempt < 4; attempt++, side = Math.round(side * 0.8)) {
      const { canvas } = draw(image, side);
      const blob = await toBlob(canvas, 'image/jpeg', 0.82);
      if (blob.size <= maxBytes) return blob;
    }
    throw new Error('Foto terlalu besar');
  } finally {
    if ('close' in image) image.close();
  }
}

/**
 * Mengukur ketajaman foto dengan varians Laplacian pada lebar 512 px.
 * Ambang 25 dikalibrasi dengan foto struk uji: foto jelas di atas 60, foto buram di bawah 15.
 */
export async function sharpness(file: Blob): Promise<number> {
  const image = await decode(file);
  try {
    const { canvas, ctx } = draw(image, 512 * Math.max(1, image.height / image.width));
    const { width: w, height: h } = canvas;
    const d = ctx.getImageData(0, 0, w, h).data;
    const g = new Float32Array(w * h);
    for (let i = 0; i < g.length; i++) g[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
    let sum = 0;
    let sumSq = 0;
    let n = 0;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        const lap = g[i - 1] + g[i + 1] + g[i - w] + g[i + w] - 4 * g[i];
        sum += lap;
        sumSq += lap * lap;
        n++;
      }
    }
    return n ? sumSq / n - (sum / n) ** 2 : 0;
  } finally {
    if ('close' in image) image.close();
  }
}

export const BLUR_THRESHOLD = 25;
