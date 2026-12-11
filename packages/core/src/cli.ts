import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from './server.js';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '../../..');
const webDist = resolve(here, '../../web/dist');

for (const envName of ['.env', '.env.local']) {
  const candidate = resolve(repoRoot, envName);
  if (existsSync(candidate) && typeof process.loadEnvFile === 'function') {
    try {
      process.loadEnvFile(candidate);
    } catch {
      // Ignore malformed local env files in dev mode.
    }
  }
}

const port = Number(process.env.PORT || 5175);
const host = process.env.HOST || '127.0.0.1';

const { url } = await startServer({
  host,
  port,
  ...(existsSync(webDist) && { distDir: webDist }),
});

console.log(`Vibe server running at ${url}`);
