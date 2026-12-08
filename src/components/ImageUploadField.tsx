import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Loader2,
  ScanEye,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  analyzeItemImage,
  compressImageFile,
  uploadItemImage,
} from '../services/api.ts';
import type { AiVisionAnalysis } from '../types/reclaim.ts';

interface ImageUploadFieldProps {
  imageUrl: string;
  onImageUploaded: (url: string) => void;
  onAiAnalysis: (analysis: AiVisionAnalysis) => void;
}

export function ImageUploadField({
  imageUrl,
  onImageUploaded,
  onAiAnalysis,
}: ImageUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>(imageUrl);
  const [cachedBase64, setCachedBase64] = useState<{
    base64: string;
    mimeType: string;
  } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [aiNotice, setAiNotice] = useState<{
    kind: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);

  async function runGeminiAnalysis(base64: string, mimeType: string) {
    setAnalyzing(true);
    setAiNotice(null);
    const result = await analyzeItemImage(base64, mimeType);
    setAnalyzing(false);

    if (result.available && result.analysis) {
      onAiAnalysis(result.analysis);
      setAiNotice({
        kind: 'success',
        text: `Gemini extracted ${result.analysis.category} · ${result.analysis.color || 'color noted'} · ${result.analysis.brand || 'unbranded'}. Review or edit fields below.`,
      });
    } else {
      setAiNotice({
        kind: 'warning',
        text:
          result.error ||
          'Gemini vision is currently unavailable. Please complete the fields manually.',
      });
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setAiNotice(null);
    try {
      const compressed = await compressImageFile(file);
      setPreviewUrl(compressed.previewDataUrl);
      setCachedBase64({
        base64: compressed.base64,
        mimeType: compressed.mimeType,
      });

      const uploadedUrl = await uploadItemImage(
        compressed.base64,
        compressed.mimeType
      );
      onImageUploaded(uploadedUrl);
      setUploading(false);

      // Automatically trigger server-side Gemini visual extraction
      await runGeminiAnalysis(compressed.base64, compressed.mimeType);
    } catch (err) {
      setUploading(false);
      setAiNotice({
        kind: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Could not upload image. You can continue reporting without a photo.',
      });
    }
  }

  function clearImage() {
    setPreviewUrl('');
    setCachedBase64(null);
    setAiNotice(null);
    onImageUploaded('');
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-4">
        <label className="text-sm font-semibold text-[#0F172A]">
          Item Photograph
        </label>
        <span className="text-xs text-slate-500">
          JPEG, PNG, or WebP · Optional
        </span>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileSelect}
        className="sr-only"
        id="reclaim-item-photo-input"
      />

      {!previewUrl ? (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading || analyzing}
          className="w-full border border-dashed border-slate-300 hover:border-indigo-500 bg-slate-50/70 hover:bg-indigo-50/30 rounded-xl p-6 transition-colors flex flex-col items-center justify-center text-center gap-2 min-h-[148px]"
        >
          <div className="w-10 h-10 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-indigo-600">
            {uploading ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Camera className="w-5 h-5" />
            )}
          </div>
          <div className="space-y-0.5">
            <p className="text-sm font-semibold text-[#0F172A]">
              {uploading
                ? 'Uploading photograph...'
                : 'Upload photo for Gemini AI feature extraction'}
            </p>
            <p className="text-xs text-slate-500">
              Automatically identifies category, color, brand, and distinguishing marks
            </p>
          </div>
        </button>
      ) : (
        <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
          <div className="grid grid-cols-1 sm:grid-cols-[200px_1fr]">
            <div className="aspect-[4/3] sm:aspect-auto sm:h-full bg-slate-100 overflow-hidden">
              <img
                src={previewUrl}
                alt="Uploaded item preview"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-4 flex flex-col justify-between gap-3">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[#0F172A]">
                  Photo attached
                </p>
                <p className="text-xs text-slate-500">
                  {analyzing
                    ? 'Running server-side Gemini vision analysis...'
                    : 'You can re-run AI extraction or replace this image anytime.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {cachedBase64 && (
                  <button
                    type="button"
                    disabled={analyzing || uploading}
                    onClick={() =>
                      runGeminiAnalysis(
                        cachedBase64.base64,
                        cachedBase64.mimeType
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    {analyzing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ScanEye className="w-3.5 h-3.5" />
                    )}
                    {analyzing ? 'Analyzing...' : 'Re-analyze Photo'}
                  </button>
                )}
                <button
                  type="button"
                  disabled={analyzing || uploading}
                  onClick={() => inputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Replace
                </button>
                <button
                  type="button"
                  disabled={analyzing || uploading}
                  onClick={clearImage}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {aiNotice && (
        <div
          role="status"
          className={`flex items-start gap-2.5 p-3 rounded-lg border text-xs leading-relaxed ${
            aiNotice.kind === 'success'
              ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
              : aiNotice.kind === 'warning'
              ? 'bg-amber-50/70 border-amber-200 text-amber-900'
              : 'bg-red-50/70 border-red-200 text-red-900'
          }`}
        >
          {aiNotice.kind === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{aiNotice.text}</span>
        </div>
      )}
    </div>
  );
}
