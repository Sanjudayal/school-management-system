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
  };
}

export const env = parseEnv(process.env);
