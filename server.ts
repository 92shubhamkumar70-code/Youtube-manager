import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

interface PublicSupabaseConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
}

type ConfigValidationResult =
  | { ok: true; config: PublicSupabaseConfig }
  | { ok: false };

function isLegacyAnonJwt(key: string): boolean {
  const parts = key.split('.');
  if (parts.length !== 3 || !parts[1]) {
    return false;
  }

  try {
    const normalized = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(
      normalized.length + ((4 - (normalized.length % 4)) % 4),
      '=',
    );
    const decoded: unknown = JSON.parse(
      Buffer.from(padded, 'base64').toString('utf8'),
    );
    return (
      typeof decoded === 'object' &&
      decoded !== null &&
      'role' in decoded &&
      (decoded as { role?: unknown }).role === 'anon'
    );
  } catch {
    return false;
  }
}

function isValidSupabaseUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const isLocalHost =
      parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    if (
      parsed.protocol !== 'https:' &&
      !(isLocalHost && parsed.protocol === 'http:')
    ) {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

function isAllowedPublicKey(rawKey: string): boolean {
  if (!rawKey || /\s/.test(rawKey)) {
    return false;
  }
  if (rawKey.startsWith('sb_secret_')) {
    return false;
  }
  if (rawKey.startsWith('sb_publishable_')) {
    return rawKey.length >= 20;
  }
  return isLegacyAnonJwt(rawKey);
}

function readPublicSupabaseConfig(): ConfigValidationResult {
  const rawUrl = (process.env.VITE_SUPABASE_URL ?? '').trim();
  const rawKey = (process.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

  if (!rawUrl || !rawKey) {
    return { ok: false };
  }

  const supabaseUrl = isValidSupabaseUrl(rawUrl);
  if (!supabaseUrl || !isAllowedPublicKey(rawKey)) {
    return { ok: false };
  }

  return {
    ok: true,
    config: {
      supabaseUrl,
      supabaseAnonKey: rawKey,
    },
  };
}

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(currentDir, 'dist');
const distIndexFile = path.resolve(distDir, 'index.html');
const isProduction = process.env.NODE_ENV === 'production';

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');

  // Baseline security headers; intentionally no wildcard CORS (same-origin only).
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ status: 'ok' });
  });

  app.get('/api/config/public', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const result = readPublicSupabaseConfig();
    if (!result.ok) {
      res.status(503).json({
        error: 'Public Supabase configuration is unavailable.',
      });
      return;
    }

    res.status(200).json({
      supabaseUrl: result.config.supabaseUrl,
      supabaseAnonKey: result.config.supabaseAnonKey,
    });
  });

  // Unknown API routes return JSON 404 rather than falling through to SPA HTML.
  app.use('/api', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(404).json({ error: 'Not found' });
  });

  if (isProduction) {
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir, { index: 'index.html' }));
    }

    app.get('*', (_req: Request, res: Response) => {
      if (!distIndexFile.startsWith(distDir + path.sep) || !fs.existsSync(distIndexFile)) {
        res.status(503).send('Application build not found.');
        return;
      }
      res.sendFile(distIndexFile);
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  // Generic error handler — never leak environment values or stack traces.
  app.use((_err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Server request error');
    if (res.headersSent) {
      return;
    }
    res.status(500).json({ error: 'Internal server error' });
  });

  const port = Number.parseInt(process.env.PORT ?? '3000', 10) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on port ${port} (${isProduction ? 'production' : 'development'})`);
  });
}

startServer().catch(() => {
  console.error('Failed to start server');
  process.exit(1);
});
