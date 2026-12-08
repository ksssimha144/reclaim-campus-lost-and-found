import type { AiVisionAnalysis } from '../types/reclaim.ts';

export interface CompressedImagePayload {
  base64: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  previewDataUrl: string;
}

export async function compressImageFile(file: File): Promise<CompressedImagePayload> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Please upload a JPEG, PNG, or WebP image.');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('Image is too large. Please select an image under 12 MB.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode image.'));
    el.src = dataUrl;
  });

  const maxDim = 960;
  let { width, height } = img;
  if (width > maxDim || height > maxDim) {
    const ratio = Math.min(maxDim / width, maxDim / height);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not process image in this browser.');
  }
  ctx.drawImage(img, 0, 0, width, height);

  const outputDataUrl = canvas.toDataURL('image/jpeg', 0.82);
  const base64 = outputDataUrl.replace(/^data:image\/jpeg;base64,/, '');

  return {
    base64,
    mimeType: 'image/jpeg',
    previewDataUrl: outputDataUrl,
  };
}

export async function uploadItemImage(
  imageBase64: string,
  mimeType: string
): Promise<string> {
  const res = await fetch('/api/uploads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageBase64, mimeType }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || typeof data.imageUrl !== 'string') {
    throw new Error(data.error || 'Failed to upload image to server.');
  }
  return data.imageUrl;
}

export async function analyzeItemImage(
  imageBase64: string,
  mimeType: string
): Promise<{ available: boolean; analysis?: AiVisionAnalysis; error?: string }> {
  try {
    const res = await fetch('/api/analyze-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageBase64, mimeType }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.available || !data.analysis) {
      return {
        available: false,
        error:
          data.error ||
          'Gemini vision is currently unavailable. You can enter item details manually.',
      };
    }
    return {
      available: true,
      analysis: data.analysis as AiVisionAnalysis,
    };
  } catch {
    return {
      available: false,
      error:
        'Unable to reach the AI vision service. You can still submit your report manually.',
    };
  }
}
