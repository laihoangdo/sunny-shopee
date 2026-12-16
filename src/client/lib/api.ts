export class ApiError extends Error {
  status: number;
  code?: string;
  data?: Record<string, any>;
  constructor(message: string, status: number, code?: string, data?: Record<string, any>) {
    super(message);
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

export async function apiFetch<T = any>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const isFormData = options.body instanceof FormData;
  const headers: Record<string, string> = isFormData
    ? {}
    : { 'Content-Type': 'application/json' };

  const res = await fetch(url, {
    ...options,
    credentials: 'include',
    headers: {
      ...headers,
      ...(options.headers as Record<string, string> | undefined),
    },
  });

  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      data?.message || data?.error || `Lỗi kết nối (${res.status})`,
      res.status,
      data?.code,
      data
    );
  }
  return data as T;
}

/**
 * Compress an image File to WebP on the client before uploading to Cloudflare R2
 * to maximize the 10GB free tier storage quota.
 */
export async function compressImageToWebp(
  file: File,
  maxWidth = 1200,
  quality = 0.8
): Promise<File> {
  if (!file.type.startsWith('image/')) return file;
  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const scale = Math.min(1, maxWidth / Math.max(img.width, 1));
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          const webpName = file.name.replace(/\.[^.]+$/, '') + '.webp';
          resolve(new File([blob], webpName, { type: 'image/webp' }));
        },
        'image/webp',
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

export async function uploadImageToR2(file: File, folder = 'products'): Promise<string> {
  const compressed = await compressImageToWebp(file);
  const form = new FormData();
  form.append('file', compressed);
  form.append('folder', folder);
  const res = await apiFetch<{ url: string }>('/api/upload', {
    method: 'POST',
    body: form,
  });
  return res.url;
}

export async function uploadAudioToR2(blob: Blob, folder = 'voice'): Promise<string> {
  const file = new File([blob], `voice-${Date.now()}.webm`, {
    type: blob.type || 'audio/webm',
  });
  const form = new FormData();
  form.append('file', file);
  form.append('folder', folder);
  const res = await apiFetch<{ url: string }>('/api/upload', {
    method: 'POST',
    body: form,
  });
  return res.url;
}
