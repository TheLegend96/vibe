import https from 'node:https';
import { Readable } from 'node:stream';

const IPV4_UNAVAILABLE_CODES = new Set([
  'ENETUNREACH',
  'EHOSTUNREACH',
  'EADDRNOTAVAIL',
  'EAFNOSUPPORT',
  'EAI_AGAIN',
  'ENOTFOUND',
]);

const MAX_HEADER_SIZE = 131_072;
const MAX_REDIRECTS = 5;

function toBuffer(body: unknown): Buffer | string | undefined {
  if (body === undefined || body === null) return undefined;
  if (typeof body === 'string') return body;
  if (Buffer.isBuffer(body)) return body;
  if (body instanceof ArrayBuffer) return Buffer.from(body);
  if (ArrayBuffer.isView(body)) {
    return Buffer.from(body.buffer, body.byteOffset, body.byteLength);
  }
  return String(body);
}

export function isIpv4NetworkFallbackError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: unknown }).code;
  return typeof code === 'string' && IPV4_UNAVAILABLE_CODES.has(code);
}

/**
 * Creates a streaming `fetch` wrapper that prefers IPv4 (`family: 4`) for HTTPS
 * requests so dual-stack macOS networks avoid ISP IPv6 bot-gate challenges on
 * YouTube InnerTube and match `&ip=` tokens inside `/proxy/stream`. Automatically
 * falls back to `fallbackFetch` on IPv6-only networks.
 */
export function createIpv4PreferredFetch(
  fallbackFetch: typeof globalThis.fetch = globalThis.fetch,
): typeof globalThis.fetch {
  const agent = new https.Agent({ keepAlive: true, maxSockets: 32 });

  const requestIpv4 = async (
    urlStr: string,
    method: string,
    headersObj: Record<string, string>,
    bodyBuf: Buffer | string | undefined,
    signal: AbortSignal | undefined,
    hops: number,
  ): Promise<Response> => {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== 'https:') {
      return fallbackFetch(urlStr, {
        method,
        headers: headersObj,
        ...(bodyBuf !== undefined && method !== 'GET' && method !== 'HEAD'
          ? { body: typeof bodyBuf === 'string' ? bodyBuf : new Uint8Array(bodyBuf) }
          : {}),
        ...(signal ? { signal } : {}),
      });
    }

    return new Promise<Response>((resolve, reject) => {
      if (signal?.aborted) {
        reject(signal.reason instanceof Error ? signal.reason : new Error('Request aborted'));
        return;
      }

      let settled = false;
      const req = https.request(
        parsed,
        {
          method,
          headers: headersObj,
          family: 4,
          maxHeaderSize: MAX_HEADER_SIZE,
          agent,
        },
        (res) => {
          const status = res.statusCode ?? 200;
          const location = res.headers.location;
          if (status >= 300 && status < 400 && location && hops < MAX_REDIRECTS) {
            res.resume();
            const nextUrl = new URL(location, parsed).toString();
            const nextMethod = status === 303 || ((status === 301 || status === 302) && method === 'POST') ? 'GET' : method;
            const nextBody = nextMethod === 'GET' ? undefined : bodyBuf;
            const nextHeaders = { ...headersObj };
            delete nextHeaders.host;
            delete nextHeaders.Host;
            settled = true;
            requestIpv4(nextUrl, nextMethod, nextHeaders, nextBody, signal, hops + 1).then(resolve, reject);
            return;
          }

          const outHeaders = new Headers();
          for (const [key, val] of Object.entries(res.headers)) {
            if (val === undefined || key.toLowerCase() === 'set-cookie') continue;
            if (Array.isArray(val)) {
              for (const v of val) outHeaders.append(key, v);
            } else {
              outHeaders.set(key, String(val));
            }
          }

          const isNullBody = status === 204 || status === 205 || status === 304 || method === 'HEAD';
          const webStream = isNullBody ? null : (Readable.toWeb(res) as unknown as BodyInit);
          const response = new Response(webStream, {
            status,
            statusText: res.statusMessage,
            headers: outHeaders,
          });
          if (!response.url) {
            Object.defineProperty(response, 'url', { value: urlStr });
          }

          if (signal) {
            const onResAbort = () => {
              if (!res.destroyed) res.destroy();
            };
            signal.addEventListener('abort', onResAbort, { once: true });
            res.once('close', () => signal.removeEventListener('abort', onResAbort));
          }

          settled = true;
          resolve(response);
        },
      );

      const onAbort = () => {
        if (!settled) {
          settled = true;
          reject(signal?.reason instanceof Error ? signal.reason : new Error('Request aborted'));
        }
        if (!req.destroyed) req.destroy();
      };
      if (signal) {
        signal.addEventListener('abort', onAbort, { once: true });
        req.once('close', () => signal.removeEventListener('abort', onAbort));
      }

      req.on('error', (err) => {
        if (settled) return;
        settled = true;
        reject(err);
      });

      if (bodyBuf !== undefined && method !== 'GET' && method !== 'HEAD') {
        req.write(bodyBuf);
      }
      req.end();
    });
  };

  return async (input, init) => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const reqObj = input instanceof Request ? input : null;
    const method = (init?.method ?? reqObj?.method ?? 'GET').toUpperCase();
    const signal = init?.signal ?? reqObj?.signal ?? undefined;

    const mergedHeaders = new Headers(init?.headers ?? reqObj?.headers);
    const headersObj: Record<string, string> = {};
    mergedHeaders.forEach((value, key) => {
      headersObj[key] = value;
    });

    const rawBody =
      init?.body ??
      (reqObj && method !== 'GET' && method !== 'HEAD' ? await reqObj.arrayBuffer() : undefined);
    const bodyBuf = toBuffer(rawBody);

    try {
      return await requestIpv4(urlStr, method, headersObj, bodyBuf, signal, 0);
    } catch (err) {
      if (isIpv4NetworkFallbackError(err)) {
        return fallbackFetch(input, init);
      }
      throw err;
    }
  };
}
