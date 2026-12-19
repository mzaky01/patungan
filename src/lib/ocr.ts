export type Progress = (ratio: number, stage: string) => void;

const MAX_PIXELS = 9_000_000;

async function loadImage(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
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

/** Rata-rata kotak cepat memakai integral image. */
function boxBlur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const integral = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += src[y * w + x];
      integral[(y + 1) * (w + 1) + x + 1] = integral[y * (w + 1) + x + 1] + row;
    }
  }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(w, x + r + 1);
      const sum =
        integral[y1 * (w + 1) + x1] -
        integral[y0 * (w + 1) + x1] -
        integral[y1 * (w + 1) + x0] +
        integral[y0 * (w + 1) + x0];
      out[y * w + x] = sum / ((x1 - x0) * (y1 - y0));
    }
  }
  return out;
}

/**
 * Menyiapkan foto untuk OCR: diperbesar, dijadikan abu-abu, lalu bayangan dan
 * pencahayaan yang tidak rata diratakan supaya tulisan kontras.
 */
export async function prepareImage(file: Blob): Promise<HTMLCanvasElement> {
  const image = await loadImage(file);
  let scale = Math.min(3, Math.max(1, 1800 / image.width));
  if (image.width * image.height * scale * scale > MAX_PIXELS) {
    scale = Math.sqrt(MAX_PIXELS / (image.width * image.height));
  }
  const w = Math.round(image.width * scale);
  const h = Math.round(image.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, w, h);
  if ('close' in image) image.close();

  const pixels = ctx.getImageData(0, 0, w, h);
  const d = pixels.data;
  const gray = new Float32Array(w * h);
  for (let i = 0; i < gray.length; i++) {
    gray[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
  }

  const background = boxBlur(gray, w, h, Math.max(8, Math.round(Math.min(w, h) / 30)));
  const low = 0.55;
  const high = 0.95;
  for (let i = 0; i < gray.length; i++) {
    const ratio = gray[i] / Math.max(1, background[i]);
    const v = Math.round(Math.min(1, Math.max(0, (ratio - low) / (high - low))) * 255);
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v;
  }
  ctx.putImageData(pixels, 0, 0);
  return canvas;
}

export async function readReceiptText(file: Blob, onProgress: Progress): Promise<string> {
  onProgress(0, 'Menyiapkan foto');
  const canvas = await prepareImage(file);

  const { createWorker, PSM } = await import('tesseract.js');
  const worker = await createWorker(['ind', 'eng'], 1, {
    logger: (m) => {
      if (m.status === 'recognizing text') onProgress(0.3 + m.progress * 0.7, 'Membaca tulisan');
      else if (m.status.startsWith('loading'))
        onProgress(Math.min(0.3, m.progress * 0.3), 'Menyiapkan pembaca');
    },
  });
  try {
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
      preserve_interword_spaces: '1',
    });
    const { data } = await worker.recognize(canvas);
    onProgress(1, 'Selesai');
    return data.text;
  } finally {
    await worker.terminate();
  }
}
