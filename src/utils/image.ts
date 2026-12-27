const MAX_SOURCE_BYTES = 8 * 1024 * 1024; // 8 MB max input before compression
const TARGET_MAX_DATA_URL_LENGTH = 550_000; // ~550 KB safe cap inside Firestore 1 MB document limit

export function isSafeImageDataUrl(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith('data:image/');
}

export function estimateDataUrlSizeBytes(dataUrl: string): number {
  const base64Idx = dataUrl.indexOf(',');
  if (base64Idx === -1) return dataUrl.length;
  const base64 = dataUrl.slice(base64Idx + 1);
  return Math.round((base64.length * 3) / 4);
}

export function formatKilobytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat file gambar.'));
    img.src = src;
  });
}

function renderResizedJpeg(
  img: HTMLImageElement,
  maxDimension: number,
  quality: number
): string {
  const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas tidak tersedia di browser ini.');
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * Reads an image File and compresses it into a lightweight JPEG Base64 Data URL
 * suitable for storing directly in a Firestore document without Firebase Storage.
 */
export async function compressImageFileToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('File harus berupa gambar (JPG, PNG, WebP).');
  }
  if (file.size > MAX_SOURCE_BYTES) {
    throw new Error('Ukuran file terlalu besar (maksimal 8 MB).');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca file gambar.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });

  const img = await loadImageElement(rawDataUrl);

  const attempts: Array<{ maxDim: number; quality: number }> = [
    { maxDim: 1024, quality: 0.78 },
    { maxDim: 840, quality: 0.7 },
    { maxDim: 680, quality: 0.62 },
    { maxDim: 520, quality: 0.55 },
  ];

  let compressed = rawDataUrl;
  for (const attempt of attempts) {
    compressed = renderResizedJpeg(img, attempt.maxDim, attempt.quality);
    if (compressed.length <= TARGET_MAX_DATA_URL_LENGTH) {
      return compressed;
    }
  }

  if (compressed.length > 850_000) {
    throw new Error('Gambar terlalu kompleks untuk disimpan. Gunakan foto yang lebih ringan.');
  }
  return compressed;
}
