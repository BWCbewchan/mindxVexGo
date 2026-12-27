export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const MAX_URL_LENGTH = 2048;
const MAX_PDF_BYTES = 25 * 1024 * 1024;
const MAX_DRIVE_HTML_BYTES = 256 * 1024;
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

function isGoogleDriveHost(rawHostname: string): boolean {
  const host = rawHostname.trim().toLowerCase().replace(/\.+$/, '');
  return host === 'drive.google.com' || host === 'drive.usercontent.google.com';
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

function looksLikeHtml(bytes: Uint8Array): boolean {
  for (let i = 0; i < bytes.byteLength; i++) {
    const b = bytes[i];
    if (b === 0x20 || b === 0x09 || b === 0x0a || b === 0x0d) continue;
    return b === 0x3c; // '<'
  }
  return false;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

function getHtmlAttr(tag: string, name: string): string | null {
  const re = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>\`]+))`, 'i');
  const match = re.exec(tag);
  if (!match) return null;
  return decodeHtmlEntities(match[1] ?? match[2] ?? match[3] ?? '');
}

function extractGoogleDriveConfirmUrl(html: string, baseUrl: URL): URL | null {
  const formRe = /<form\b([^>]*)>([\s\S]*?)<\/form>/gi;
  let formMatch: RegExpExecArray | null;
  while ((formMatch = formRe.exec(html)) !== null) {
    const formAttrs = formMatch[1];
    const formBody = formMatch[2];
    const formId = (getHtmlAttr(formAttrs, 'id') || '').toLowerCase();
    const actionAttr = getHtmlAttr(formAttrs, 'action');

    const inputs = new Map<string, string>();
    const inputRe = /<input\b[^>]*>/gi;
    let inputMatch: RegExpExecArray | null;
    while ((inputMatch = inputRe.exec(formBody)) !== null) {
      const name = getHtmlAttr(inputMatch[0], 'name');
      const value = getHtmlAttr(inputMatch[0], 'value');
      if (name && value !== null) {
        inputs.set(name, value);
      }
    }

    const isDownloadForm =
      formId === 'download-form' ||
      inputs.has('confirm') ||
      inputs.has('uuid') ||
      (actionAttr !== null && /(?:confirm|uuid)=/i.test(actionAttr));
    if (!isDownloadForm) continue;

    let resolved: URL;
    try {
      resolved = new URL(actionAttr || baseUrl.toString(), baseUrl);
    } catch {
      continue;
    }

    for (const key of ['id', 'export', 'confirm', 'uuid', 'at', 'resourcekey']) {
      const value = inputs.get(key);
      if (value !== undefined && value !== '') {
        resolved.searchParams.set(key, value);
      }
    }
    if (!resolved.searchParams.has('id') && baseUrl.searchParams.has('id')) {
      resolved.searchParams.set('id', baseUrl.searchParams.get('id')!);
    }
    if (!resolved.searchParams.has('export')) {
      resolved.searchParams.set('export', 'download');
    }
    if (resolved.searchParams.has('confirm') || resolved.searchParams.has('uuid')) {
      return resolved;
    }
  }

  const hrefRe = /href\s*=\s*(?:"([^"]*(?:confirm|uuid)=[^"]*)"|'([^']*(?:confirm|uuid)=[^']*)')/i;
  const hrefMatch = hrefRe.exec(html);
  if (hrefMatch) {
    const rawHref = decodeHtmlEntities(hrefMatch[1] ?? hrefMatch[2] ?? '');
    if (rawHref) {
      try {
        const resolved = new URL(rawHref, baseUrl);
        if (resolved.searchParams.has('confirm') || resolved.searchParams.has('uuid')) {
          return resolved;
        }
      } catch {
        // fall through
      }
    }
  }

  const confirmMatch = /[?&]confirm=([a-zA-Z0-9_-]+)/.exec(html);
  const uuidMatch = /[?&]uuid=([a-zA-Z0-9_-]+)/.exec(html);
  const idParam = baseUrl.searchParams.get('id');
  if (idParam && (confirmMatch || uuidMatch)) {
    const resolved = new URL(baseUrl.toString());
    resolved.searchParams.set('export', resolved.searchParams.get('export') || 'download');
    if (confirmMatch) resolved.searchParams.set('confirm', confirmMatch[1]);
    if (uuidMatch) resolved.searchParams.set('uuid', uuidMatch[1]);
    return resolved;
  }

  return null;
}

function extractCookieHeader(headers: Headers): string | undefined {
  const rawCookies = typeof headers.getSetCookie === 'function' ? headers.getSetCookie() : [];
  if (!rawCookies.length) return undefined;
  const pairs = rawCookies
    .map((c) => c.split(';')[0]?.trim())
    .filter((pair): pair is string => Boolean(pair && pair.includes('=')));
  return pairs.length ? pairs.join('; ') : undefined;
}

function isDriveDownloadDisabledHtml(html: string): boolean {
  return (
    html.includes("hasn&#39;t given you permission to download") ||
    html.includes("hasn't given you permission to download") ||
    html.includes("Can&#39;t download file") ||
    html.includes("Can't download file")
  );
}

function jsonError(error: string, status: number, extra?: Record<string, unknown>) {
  return Response.json({ error, ...extra }, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function fetchPdfResponse(
  targetUrl: URL,
  allowDriveFollowUp: boolean,
  cookieHeader?: string,
): Promise<Response> {
  const reqHeaders: Record<string, string> = {
    'User-Agent': USER_AGENT,
    Accept: 'application/pdf,*/*;q=0.8',
  };
  if (cookieHeader) {
    reqHeaders.Cookie = cookieHeader;
  }

  let res: Response;
  try {
    res = await fetch(targetUrl.toString(), {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: reqHeaders,
    });
  } catch (err) {
    if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
      return jsonError('upstream-timeout', 504);
    }
    return jsonError('fetch-failed', 502);
  }

  const finalCheck = validateUrl(res.url || targetUrl.toString(), false);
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

  const isDriveSource =
    allowDriveFollowUp &&
    (isGoogleDriveHost(targetUrl.hostname) || isGoogleDriveHost(finalCheck.url.hostname));
  const contentType = (res.headers.get('content-type') || '').toLowerCase();

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let magicChecked = false;
  let bufferingDriveHtml = false;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;

      total += value.byteLength;
      if (bufferingDriveHtml) {
        if (total > MAX_DRIVE_HTML_BYTES) {
          await reader.cancel().catch(() => {});
          return jsonError('not-pdf', 415);
        }
        chunks.push(value);
        continue;
      }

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
          if (isDriveSource && (contentType.includes('text/html') || looksLikeHtml(header))) {
            if (total > MAX_DRIVE_HTML_BYTES) {
              await reader.cancel().catch(() => {});
              return jsonError('not-pdf', 415);
            }
            bufferingDriveHtml = true;
            continue;
          }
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

  if (bufferingDriveHtml) {
    const html = new TextDecoder().decode(output);
    if (isDriveDownloadDisabledHtml(html)) {
      return jsonError('download-disabled', 403);
    }
    const confirmUrl = extractGoogleDriveConfirmUrl(html, finalCheck.url);
    if (!confirmUrl) {
      return jsonError('not-pdf', 415);
    }
    const followCheck = validateUrl(confirmUrl.toString(), false);
    if (!followCheck.ok) {
      return jsonError(followCheck.error, followCheck.status);
    }
    const followHost = followCheck.url.hostname.toLowerCase();
    const cookies =
      followHost === 'google.com' || followHost.endsWith('.google.com')
        ? extractCookieHeader(res.headers)
        : undefined;
    return fetchPdfResponse(followCheck.url, false, cookies);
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

export async function GET(req: Request) {
  const rawUrl = new URL(req.url).searchParams.get('url');
  if (!rawUrl) {
    return jsonError('missing-url', 400);
  }

  const initialCheck = validateUrl(rawUrl, true);
  if (!initialCheck.ok) {
    return jsonError(initialCheck.error, initialCheck.status);
  }

  return fetchPdfResponse(initialCheck.url, true);
}
