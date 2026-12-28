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

const SELFIE_TARGET_MAX_DATA_URL_LENGTH = 220_000; // ~165 KB binary, lightweight inside Firestore docs

/**
 * Compresses a front-camera selfie File into a small JPEG Data URL so attendance
 * submissions stay fast and lightweight inside Firestore.
 */
export async function compressSelfieFileToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('File selfie harus berupa gambar (JPG, PNG, WebP).');
  }
  if (file.size > MAX_SOURCE_BYTES) {
    throw new Error('Ukuran foto terlalu besar (maksimal 8 MB).');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca foto selfie.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca foto selfie.'));
    reader.readAsDataURL(file);
  });

  const img = await loadImageElement(rawDataUrl);

  const attempts: Array<{ maxDim: number; quality: number }> = [
    { maxDim: 520, quality: 0.68 },
    { maxDim: 440, quality: 0.6 },
    { maxDim: 380, quality: 0.54 },
    { maxDim: 320, quality: 0.48 },
  ];

  let compressed = rawDataUrl;
  for (const attempt of attempts) {
    compressed = renderResizedJpeg(img, attempt.maxDim, attempt.quality);
    if (compressed.length <= SELFIE_TARGET_MAX_DATA_URL_LENGTH) {
      return compressed;
    }
  }

  if (compressed.length > 380_000) {
    throw new Error('Foto selfie terlalu besar. Coba ambil ulang dengan pencahayaan lebih merata.');
  }
  return compressed;
}

/**
 * Captures a mirrored frame from an active front-camera <video> element and
 * compresses it into a lightweight JPEG Data URL.
 */
export function captureSelfieFromVideo(video: HTMLVideoElement): string {
  const srcW = video.videoWidth || 640;
  const srcH = video.videoHeight || 480;
  const attempts: Array<{ maxDim: number; quality: number }> = [
    { maxDim: 520, quality: 0.68 },
    { maxDim: 420, quality: 0.58 },
    { maxDim: 340, quality: 0.5 },
  ];

  let lastDataUrl = '';
  for (const attempt of attempts) {
    const scale = Math.min(1, attempt.maxDim / Math.max(srcW, srcH));
    const width = Math.max(1, Math.round(srcW * scale));
    const height = Math.max(1, Math.round(srcH * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas kamera tidak tersedia di browser ini.');
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, width, height);
    lastDataUrl = canvas.toDataURL('image/jpeg', attempt.quality);
    if (lastDataUrl.length <= SELFIE_TARGET_MAX_DATA_URL_LENGTH) {
      return lastDataUrl;
    }
  }
  return lastDataUrl;
}

const AVATAR_TARGET_MAX_DATA_URL_LENGTH = 110_000; // ~80 KB binary, lightweight inside users/{uid}

/**
 * Crops an uploaded image File into a centered square avatar and compresses it
 * into a lightweight JPEG Data URL suitable for storing inside users/{uid}.
 */
export async function compressAvatarFileToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('File foto profil harus berupa gambar (JPG, PNG, atau WebP).');
  }
  if (file.size > MAX_SOURCE_BYTES) {
    throw new Error('Ukuran file foto terlalu besar (maksimal 8 MB).');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca file foto profil.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca file foto profil.'));
    reader.readAsDataURL(file);
  });

  const img = await loadImageElement(rawDataUrl);
  const srcSize = Math.min(img.width, img.height);
  const sx = Math.max(0, Math.floor((img.width - srcSize) / 2));
  const sy = Math.max(0, Math.floor((img.height - srcSize) / 2));

  const attempts: Array<{ size: number; quality: number }> = [
    { size: 320, quality: 0.72 },
    { size: 256, quality: 0.7 },
    { size: 224, quality: 0.64 },
    { size: 180, quality: 0.56 },
  ];

  let compressed = '';
  for (const attempt of attempts) {
    const canvas = document.createElement('canvas');
    canvas.width = attempt.size;
    canvas.height = attempt.size;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas tidak tersedia di browser ini.');
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, attempt.size, attempt.size);
    ctx.drawImage(img, sx, sy, srcSize, srcSize, 0, 0, attempt.size, attempt.size);
    compressed = canvas.toDataURL('image/jpeg', attempt.quality);
    if (compressed.length <= AVATAR_TARGET_MAX_DATA_URL_LENGTH) {
      return compressed;
    }
  }

  if (compressed.length > 190_000) {
    throw new Error('Foto profil terlalu besar setelah kompresi. Gunakan gambar lain yang lebih ringan.');
  }
  return compressed;
}
