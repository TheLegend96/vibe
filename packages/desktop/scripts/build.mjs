import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const desktopRoot = resolve(here, '..');
const repoRoot = resolve(desktopRoot, '../..');
const require = createRequire(join(repoRoot, 'package.json'));
const esbuild = require('esbuild');

const distDir = join(desktopRoot, 'dist');
const appDistTarget = join(desktopRoot, 'app-dist');
const appDistSource = join(repoRoot, 'packages/web/dist');

if (!existsSync(join(appDistSource, 'index.html'))) {
  throw new Error('packages/web/dist is missing. Run `npm run build` from repo root first.');
}

rmSync(distDir, { recursive: true, force: true });
mkdirSync(distDir, { recursive: true });

function loadBundledOAuthEnv() {
  const fileValues = {};
  for (const name of ['.env', '.env.local']) {
    const filePath = join(repoRoot, name);
    if (!existsSync(filePath)) continue;
    const raw = readFileSync(filePath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      const val = trimmed.slice(eqIdx + 1).trim().replace(/^(['"])(.*)\1$/, '$2');
      fileValues[key] = val;
    }
  }
  return {
    clientId: (process.env.VIBE_GOOGLE_CLIENT_ID ?? fileValues.VIBE_GOOGLE_CLIENT_ID ?? '').trim(),
    clientSecret: (process.env.VIBE_GOOGLE_CLIENT_SECRET ?? fileValues.VIBE_GOOGLE_CLIENT_SECRET ?? '').trim(),
  };
}

const bundledOAuth = loadBundledOAuthEnv();

// Bundle main process + @vibe/core + youtubei.js into dist/main.mjs
await esbuild.build({
  entryPoints: [join(desktopRoot, 'src/main.ts')],
  outfile: join(distDir, 'main.mjs'),
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  external: ['electron'],
  alias: {
    '@vibe/core': join(repoRoot, 'packages/core/src/index.ts'),
  },
  define: {
    __VIBE_BUNDLED_GOOGLE_CLIENT_ID__: JSON.stringify(bundledOAuth.clientId),
    __VIBE_BUNDLED_GOOGLE_CLIENT_SECRET__: JSON.stringify(bundledOAuth.clientSecret),
  },
  banner: {
    js: "import { createRequire as __vibeCreateRequire } from 'node:module'; const require = __vibeCreateRequire(import.meta.url);",
  },
});

// Bundle sandboxed preload script as CJS
await esbuild.build({
  entryPoints: [join(desktopRoot, 'src/preload.ts')],
  outfile: join(distDir, 'preload.cjs'),
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  external: ['electron'],
});

// Bundle browser-side WebPO BotGuard minter evaluated inside the hidden youtube.com window
await esbuild.build({
  stdin: {
    contents: `
      import { buildURL, GOOG_API_KEY } from 'bgutils-js/utils';
      import { BotGuardClient, parseChallengeData } from 'bgutils-js/botguard';
      import { WebPoMinter } from 'bgutils-js/webpo';

      let minter = null;
      let expiresAt = 0;
      let pendingInit = null;

      async function ensureMinter() {
        if (minter && Date.now() < expiresAt - 300_000) return minter;
        if (!pendingInit) {
          pendingInit = (async () => {
            const headers = {
              'content-type': 'application/json+protobuf',
              'x-goog-api-key': GOOG_API_KEY,
              'x-user-agent': 'grpc-web-javascript/0.1',
            };
            const createRes = await fetch(buildURL('Create', true), {
              method: 'POST',
              headers,
              body: JSON.stringify(['O43z0dpjhgX20SCx4KAo']),
            });
            const challenge = parseChallengeData(await createRes.json());
            const scriptText = challenge?.interpreterJavascript?.privateDoNotAccessOrElseSafeScriptWrappedValue;
            if (!challenge || !scriptText) throw new Error('BotGuard challenge missing');
            if (!document.getElementById(challenge.interpreterHash)) {
              const s = document.createElement('script');
              s.id = challenge.interpreterHash;
              s.textContent = scriptText;
              document.head.appendChild(s);
            }
            const client = await BotGuardClient.create({
              globalObject: window,
              globalName: challenge.globalName,
              program: challenge.program,
            });
            const sig = [];
            const snapshotResp = await client.snapshot({ webPoSignalOutput: sig });
            const genRes = await fetch(buildURL('GenerateIT', true), {
              method: 'POST',
              headers,
              body: JSON.stringify(['O43z0dpjhgX20SCx4KAo', snapshotResp]),
            });
            const [integrityToken, ttlSec] = await genRes.json();
            if (!integrityToken) throw new Error('No integrity token');
            minter = await WebPoMinter.create({ integrityToken }, sig);
            expiresAt = Date.now() + (typeof ttlSec === 'number' ? ttlSec * 1000 : 3600_000);
            return minter;
          })().finally(() => {
            pendingInit = null;
          });
        }
        return pendingInit;
      }

      window.__vibeMintWebPo = async (binding) => {
        const m = await ensureMinter();
        return m.mintAsWebsafeString(binding);
      };
    `,
    resolveDir: repoRoot,
    loader: 'js',
  },
  outfile: join(distDir, 'botguard-sandbox.js'),
  bundle: true,
  platform: 'browser',
  format: 'iife',
});

rmSync(appDistTarget, { recursive: true, force: true });
cpSync(appDistSource, appDistTarget, { recursive: true });

console.log(`Built @vibe/desktop -> ${distDir} & ${appDistTarget}`);
