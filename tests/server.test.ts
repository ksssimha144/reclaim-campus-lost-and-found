import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Server } from 'node:http';
import { createApp } from '../server.ts';

// Minimal valid 1x1 PNG binary encoded in base64
const VALID_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe('RECLAIM Express API', () => {
  let server: Server;
  let baseUrl: string;
  const originalKey = process.env.GEMINI_API_KEY;
  const createdFiles: string[] = [];

  beforeAll(async () => {
    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  afterAll(async () => {
    process.env.GEMINI_API_KEY = originalKey;
    for (const filePath of createdFiles) {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('responds on /api/health', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(typeof body.aiConfigured).toBe('boolean');
  });

  it('accepts valid PNG uploads, serves them with nosniff, and rejects spoofed bytes', async () => {
    const badRes = await fetch(`${baseUrl}/api/uploads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageBase64: Buffer.from('not-a-real-png-payload').toString('base64'),
        mimeType: 'image/png',
      }),
    });
    expect(badRes.status).toBe(400);

    const goodRes = await fetch(`${baseUrl}/api/uploads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageBase64: VALID_PNG_BASE64,
        mimeType: 'image/png',
      }),
    });
    expect(goodRes.status).toBe(201);
    const uploaded = await goodRes.json();
    expect(uploaded.imageUrl).toMatch(/^\/api\/uploads\/[a-f0-9-]+\.png$/);
    const filename = uploaded.imageUrl.split('/').pop();
    if (filename) {
      createdFiles.push(path.resolve(process.cwd(), 'data', 'uploads', filename));
    }

    const fetched = await fetch(`${baseUrl}${uploaded.imageUrl}`);
    expect(fetched.status).toBe(200);
    expect(fetched.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('blocks path traversal attempts on /api/uploads/:filename', async () => {
    const res = await fetch(`${baseUrl}/api/uploads/..%2Fpackage.json`);
    expect([400, 403, 404]).toContain(res.status);
  });

  it('returns a graceful manual fallback response when Gemini API key is unavailable', async () => {
    process.env.GEMINI_API_KEY = '';
    const res = await fetch(`${baseUrl}/api/analyze-image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageBase64: VALID_PNG_BASE64,
        mimeType: 'image/png',
      }),
    });
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.available).toBe(false);
    expect(typeof body.error).toBe('string');
  });
});
