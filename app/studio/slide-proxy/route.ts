export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const MAX_URL_LENGTH = 2048;
const MAX_PDF_BYTES = 25 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 15_000;
const USER_AGENT = 'Mozilla/5.0 (compatible; MindX-VEX-SlideProxy/1.0)';
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d] as const; // %PDF-

function isPrivateIPv4(a: number, b: number, c: number, d: number): boolean {
  if (a < 0 || a > 255 || b < 0 || b > 255 || c < 0 || c > 255 || d < 0 || d > 255) return true;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8
  if (a === 169 && b === 254) return true; // 169.254.0.0/16
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10
  return false;
}

function isBlockedHostname(rawHostname: string): boolean {
  if (!rawHostname) return true;
  let host = rawHostname.trim().toLowerCase().replace(/\.+$/, '');
  if (host.startsWith('[') && host.endsWith(']')) {
    host = host.slice(1, -1);
  }
  if (!host) return true;

  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }

  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4) {
    return isPrivateIPv4(Number(ipv4[1]), Number(ipv4[2]), Number(ipv4[3]), Number(ipv4[4]));
  }

  if (host.includes(':')) {
    const bare = host.split('%')[0];
    if (bare === '::1' || bare === '::') return true;
    if (/^(0{1,4}:){7}0{0,3}[01]$/.test(bare)) return true;
    if (/^(?:0{1,4}:)*::(?:0{1,4}:)*0{0,3}[01]?$/.test(bare)) return true;
    if (/^f[cd][0-9a-f]{2}(:|$)/.test(bare)) return true; // fc00::/7
    if (/^fe[89ab][0-9a-f](:|$)/.test(bare)) return true; // fe80::/10

    const mappedDotted = /^(?:::|(?:0{1,4}:){1,4}:|(?:0{1,4}:){5})ffff:(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(bare);
    if (mappedDotted) {
      return isPrivateIPv4(
        Number(mappedDotted[1]),
        Number(mappedDotted[2]),
        Number(mappedDotted[3]),
        Number(mappedDotted[4]),
      );
    }

    const mappedHex = /^(?:::|(?:0{1,4}:){1,4}:|(?:0{1,4}:){5})ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(bare);
    if (mappedHex) {
      const hi = parseInt(mappedHex[1], 16);
      const lo = parseInt(mappedHex[2], 16);
      return isPrivateIPv4((hi >> 8) & 0xff, hi & 0xff, (lo >> 8) & 0xff, lo & 0xff);
    }
  }

  return false;
}

function validateUrl(raw: string, enforceLength: boolean): { ok: true; url: URL } | { ok: false; status: number; error: string } {
  if (!raw || (enforceLength && raw.length > MAX_URL_LENGTH)) {
    return { ok: false, status: 400, error: 'invalid-url' };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, status: 400, error: 'invalid-url' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, status: 400, error: 'invalid-url' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, status: 400, error: 'invalid-protocol' };
  }
  if (isBlockedHostname(parsed.hostname)) {
    return { ok: false, status: 403, error: 'blocked-host' };
  }
  return { ok: true, url: parsed };
}

function hasPdfMagic(bytes: Uint8Array): boolean {
  if (bytes.byteLength < PDF_MAGIC.length) return false;
  for (let i = 0; i < PDF_MAGIC.length; i++) {
    if (bytes[i] !== PDF_MAGIC[i]) return false;
  }
  return true;
}

function jsonError(error: string, status: number, extra?: Record<string, unknown>) {
  return Response.json({ error, ...extra }, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function GET(req: Request) {
  const rawUrl = new URL(req.url).searchParams.get('url');
  if (!rawUrl) {
    return jsonError('missing-url', 400);
  }

  const initialCheck = validateUrl(rawUrl, true);
  if (!initialCheck.ok) {
    return jsonError(initialCheck.error, initialCheck.status);
  }

  let res: Response;
  try {
    res = await fetch(initialCheck.url.toString(), {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/pdf,*/*;q=0.8',
      },
    });
  } catch (err) {
    if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
      return jsonError('upstream-timeout', 504);
    }
    return jsonError('fetch-failed', 502);
  }

  const finalCheck = validateUrl(res.url || initialCheck.url.toString(), false);
  if (!finalCheck.ok) {
    await res.body?.cancel().catch(() => {});
    return jsonError(finalCheck.error, finalCheck.status);
  }

  if (!res.ok) {
    await res.body?.cancel().catch(() => {});
    const status = res.status >= 400 && res.status < 500 ? res.status : 502;
    return jsonError('upstream-error', status, { upstreamStatus: res.status });
  }

  const contentLengthHeader = res.headers.get('content-length');
  if (contentLengthHeader) {
    const declaredSize = Number(contentLengthHeader);
    if (Number.isFinite(declaredSize) && declaredSize > MAX_PDF_BYTES) {
      await res.body?.cancel().catch(() => {});
      return jsonError('too-large', 413);
    }
  }

  if (!res.body) {
    return jsonError('not-pdf', 415);
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let magicChecked = false;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;

      total += value.byteLength;
      if (total > MAX_PDF_BYTES) {
        await reader.cancel().catch(() => {});
        return jsonError('too-large', 413);
      }

      chunks.push(value);

      if (!magicChecked && total >= PDF_MAGIC.length) {
        const header = new Uint8Array(PDF_MAGIC.length);
        let filled = 0;
        for (const chunk of chunks) {
          const take = Math.min(chunk.byteLength, PDF_MAGIC.length - filled);
          header.set(chunk.subarray(0, take), filled);
          filled += take;
          if (filled >= PDF_MAGIC.length) break;
        }
        magicChecked = true;
        if (!hasPdfMagic(header)) {
          await reader.cancel().catch(() => {});
          return jsonError('not-pdf', 415);
        }
      }
    }
  } catch (err) {
    await reader.cancel().catch(() => {});
    if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
      return jsonError('upstream-timeout', 504);
    }
    return jsonError('read-failed', 502);
  }

  const output = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.byteLength;
  }

  if (!hasPdfMagic(output)) {
    return jsonError('not-pdf', 415);
  }

  return new Response(output.buffer, {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Cache-Control': 'public, max-age=300',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
