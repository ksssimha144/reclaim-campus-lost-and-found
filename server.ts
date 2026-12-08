import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { GoogleGenAI, Type } from '@google/genai';
import { ITEM_CATEGORIES } from './src/shared/constants.ts';

const PORT = Number(process.env.PORT) || 3000;
const ROOT_DIR = process.cwd();
const UPLOAD_DIR = path.resolve(ROOT_DIR, 'data', 'uploads');

const ALLOWED_MIME_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

function hasValidImageSignature(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 12) return false;
  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', (_req, res) => {
    const ai = getGeminiClient();
    res.json({
      ok: true,
      aiConfigured: Boolean(ai),
    });
  });

  // Upload and persist an image safely on the server so Firestore documents stay compact
  app.post('/api/uploads', (req, res) => {
    try {
      const { imageBase64, mimeType } = req.body ?? {};
      if (typeof imageBase64 !== 'string' || typeof mimeType !== 'string') {
        res.status(400).json({ error: 'Invalid upload payload.' });
        return;
      }

      const ext = ALLOWED_MIME_TYPES[mimeType];
      if (!ext) {
        res.status(400).json({ error: 'Only JPEG, PNG, and WebP images are supported.' });
        return;
      }

      const cleanedBase64 = imageBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, '');
      const buffer = Buffer.from(cleanedBase64, 'base64');

      if (buffer.length === 0 || buffer.length > 3 * 1024 * 1024) {
        res.status(400).json({ error: 'Image must be between 1 byte and 3 MB.' });
        return;
      }

      if (!hasValidImageSignature(buffer, mimeType)) {
        res.status(400).json({ error: 'Uploaded file does not match the declared image format.' });
        return;
      }

      const filename = `${crypto.randomUUID()}.${ext}`;
      const targetPath = path.resolve(UPLOAD_DIR, filename);
      if (!targetPath.startsWith(UPLOAD_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid file destination.' });
        return;
      }

      fs.mkdirSync(UPLOAD_DIR, { recursive: true });
      fs.writeFileSync(targetPath, buffer);
      res.status(201).json({ imageUrl: `/api/uploads/${filename}` });
    } catch (error) {
      console.error('Upload error:', error);
      res.status(500).json({ error: 'Could not save uploaded image.' });
    }
  });

  app.get('/api/uploads/:filename', (req, res) => {
    const filename = req.params.filename;
    if (!/^[a-f0-9-]+\.(jpg|png|webp)$/.test(filename)) {
      res.status(400).json({ error: 'Invalid filename.' });
      return;
    }

    const resolvedPath = path.resolve(UPLOAD_DIR, filename);
    if (!resolvedPath.startsWith(UPLOAD_DIR + path.sep)) {
      res.status(403).json({ error: 'Forbidden path.' });
      return;
    }

    if (!fs.existsSync(resolvedPath)) {
      res.status(404).json({ error: 'Image not found.' });
      return;
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(resolvedPath);
  });

  // Server-side Gemini vision extraction for uploaded lost/found item photos
  app.post('/api/analyze-image', async (req, res) => {
    const { imageBase64, mimeType } = req.body ?? {};
    if (typeof imageBase64 !== 'string' || typeof mimeType !== 'string') {
      res.status(400).json({ available: false, error: 'Please provide an image to analyze.' });
      return;
    }

    if (!ALLOWED_MIME_TYPES[mimeType]) {
      res.status(400).json({ available: false, error: 'Unsupported image format. Use JPEG, PNG, or WebP.' });
      return;
    }

    const cleanedBase64 = imageBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, '');
    const buffer = Buffer.from(cleanedBase64, 'base64');
    if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
      res.status(400).json({ available: false, error: 'Image size must be under 5 MB.' });
      return;
    }

    if (!hasValidImageSignature(buffer, mimeType)) {
      res.status(400).json({ available: false, error: 'Invalid image file data.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        available: false,
        error: 'Gemini vision is currently unavailable in this environment. You can fill in the item details manually.',
      });
      return;
    }

    try {
      const prompt = [
        'Analyze this photo of a campus lost-and-found item.',
        `Classify its category strictly as one of: ${ITEM_CATEGORIES.join(', ')}.`,
        'Extract its primary color, brand (or "Unbranded" if not visible), 3 to 6 concise visual features useful for matching, a crisp factual 1-2 sentence public description, a concise item title, and 2 short non-revealing ownership verification questions an owner could ask a claimant.',
        'Do not invent sensitive personal data like ID numbers or names.',
      ].join(' ');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: cleanedBase64,
              },
            },
            { text: prompt },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              suggestedTitle: { type: Type.STRING },
              category: { type: Type.STRING },
              color: { type: Type.STRING },
              brand: { type: Type.STRING },
              features: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              description: { type: Type.STRING },
              suggestedVerificationPrompts: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: [
              'suggestedTitle',
              'category',
              'color',
              'brand',
              'features',
              'description',
              'suggestedVerificationPrompts',
            ],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      const parsed = JSON.parse(rawText);
      const validCategory = ITEM_CATEGORIES.includes(parsed.category)
        ? parsed.category
        : 'Other';

      res.json({
        available: true,
        analysis: {
          suggestedTitle: String(parsed.suggestedTitle ?? '').slice(0, 120),
          category: validCategory,
          color: String(parsed.color ?? '').slice(0, 60),
          brand: String(parsed.brand ?? 'Unbranded').slice(0, 80),
          features: Array.isArray(parsed.features)
            ? parsed.features.map((f: unknown) => String(f).slice(0, 80)).filter(Boolean).slice(0, 6)
            : [],
          description: String(parsed.description ?? '').slice(0, 600),
          suggestedVerificationPrompts: Array.isArray(parsed.suggestedVerificationPrompts)
            ? parsed.suggestedVerificationPrompts.map((q: unknown) => String(q).slice(0, 200)).filter(Boolean).slice(0, 3)
            : [],
        },
      });
    } catch (error) {
      console.error('Gemini vision analysis failed:', error);
      res.status(503).json({
        available: false,
        error: 'Gemini vision analysis could not be completed right now. You can continue reporting manually.',
      });
    }
  });

  return app;
}

async function startServer() {
  const app = createApp();
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RECLAIM server running on http://0.0.0.0:${PORT}`);
  });
}

if (process.env.VITEST !== 'true') {
  startServer().catch((err) => {
    console.error('Failed to start RECLAIM server:', err);
    process.exit(1);
  });
}
