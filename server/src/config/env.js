import dotenv from 'dotenv';
import { z } from 'zod';

if (process.env.NODE_ENV !== 'test') {
  dotenv.config({ quiet: true });
}

const mongoUriSchema = z
  .string()
  .trim()
  .min(1, 'MONGODB_URI cannot be empty')
  .refine(
    (value) => value.startsWith('mongodb://') || value.startsWith('mongodb+srv://'),
    'MONGODB_URI must begin with mongodb:// or mongodb+srv://'
  )
  .refine(
    (value) => /^mongodb(\+srv)?:\/\/[^/\s]+\/[^?\s/]+/.test(value),
    'MONGODB_URI must include a target database name in the URI path'
  );

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(5000),
    CLIENT_ORIGIN: z.string().trim().min(1).default('http://localhost:5173'),
    MONGODB_URI: z.string().optional(),
    SESSION_SECRET: z.string().optional(),
    SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(168).default(8),
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV !== 'test' && (!data.MONGODB_URI || data.MONGODB_URI.trim() === '')) {
      ctx.addIssue({
        code: 'custom',
        path: ['MONGODB_URI'],
        message: 'MONGODB_URI is required when NODE_ENV is not test',
      });
      return;
    }

    if (data.MONGODB_URI !== undefined && data.MONGODB_URI.trim() !== '') {
      const result = mongoUriSchema.safeParse(data.MONGODB_URI);
      if (!result.success) {
        for (const issue of result.error.issues) {
          ctx.addIssue({
            code: 'custom',
            path: ['MONGODB_URI'],
            message: issue.message,
          });
        }
      }
    }

    if (data.NODE_ENV !== 'test' && !data.SESSION_SECRET) {
      ctx.addIssue({
        code: 'custom',
        path: ['SESSION_SECRET'],
        message: 'SESSION_SECRET is required when NODE_ENV is not test',
      });
    } else if (data.SESSION_SECRET !== undefined) {
      const secretBytes = Buffer.byteLength(data.SESSION_SECRET, 'utf8');
      if (
        secretBytes < 32 ||
        new Set(data.SESSION_SECRET).size < 8 ||
        /^\s+$/.test(data.SESSION_SECRET) ||
        /placeholder|change[-_ ]?me|your[-_ ]/i.test(data.SESSION_SECRET)
      ) {
        ctx.addIssue({
          code: 'custom',
          path: ['SESSION_SECRET'],
          message:
            'SESSION_SECRET must be a non-placeholder value of at least 32 UTF-8 bytes with sufficient character variety',
        });
      }
    }
  });

/**
 * Validates environment variables without echoing sensitive values on failure.
 */
export function parseEnv(source = process.env) {
  const parsed = envSchema.safeParse(source);

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  return {
    ...parsed.data,
    MONGODB_URI: parsed.data.MONGODB_URI?.trim() || undefined,
    SESSION_SECRET: parsed.data.SESSION_SECRET || undefined,
  };
}

export const env = parseEnv(process.env);
