import os from 'os';
import path from 'path';

/**
 * Resolves a writable runtime data directory across both local development/production
 * AND read-only serverless environments such as Vercel (`/var/task` is read-only;
 * `/tmp` is writable).
 */
export function getRuntimeDataDir(): string {
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return path.join(os.tmpdir(), 'urbanix-data');
  }
  return path.join(process.cwd(), 'data');
}
