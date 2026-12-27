import { mkdirSync, readFileSync, renameSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir, tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const MAX_PDF_BYTES = 25 * 1024 * 1024;
const MAX_MULTIPART_OVERHEAD = 1024 * 1024;
const MAX_CACHED_PDFS = 12;
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d] as const; // %PDF-
const UUID_V4_RE = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;

type StoredPdf = { bytes: Uint8Array; name: string; at: number };

const pdfStore = new Map<string, StoredPdf>();

let resolvedUploadsDir: string | null = null;
function uploadsDir(): string {
  if (resolvedUploadsDir) return resolvedUploadsDir;
  const preferred = join(process.env.BRAIN_HUB_DATA_DIR || join(homedir(), '.mindx-brain-hub'), 'uploads');
  try {
    mkdirSync(preferred, { recursive: true, mode: 0o700 });
    resolvedUploadsDir = preferred;
  } catch {
    const fallback = join(tmpdir(), 'mindx-brain-hub', 'uploads');
    try {
      mkdirSync(fallback, { recursive: true, mode: 0o700 });
    } catch {}
    resolvedUploadsDir = fallback;
  }
  return resolvedUploadsDir;
}

function storeInMemory(id: string, entry: StoredPdf) {
  if (pdfStore.has(id)) {
    pdfStore.delete(id);
  }
  while (pdfStore.size >= MAX_CACHED_PDFS) {
    let oldestKey: string | null = null;
    let oldestAt = Infinity;
    for (const [k, v] of pdfStore.entries()) {
      if (v.at < oldestAt) {
        oldestAt = v.at;
        oldestKey = k;
      }
    }
    if (oldestKey) {
      pdfStore.delete(oldestKey);
    } else {
      break;
    }
  }
  pdfStore.set(id, entry);
}

function saveToDisk(id: string, bytes: Uint8Array) {
  try {
    const dir = uploadsDir();
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const filePath = join(dir, `${id}.pdf`);
    writeFileSync(`${filePath}.tmp`, bytes, { mode: 0o600, flush: true });
    renameSync(`${filePath}.tmp`, filePath);
  } catch {}
}

function loadFromDisk(id: string): Uint8Array | null {
  try {
    const filePath = join(uploadsDir(), `${id}.pdf`);
    if (!existsSync(filePath)) return null;
    const buf = readFileSync(filePath);
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

function hasPdfMagic(bytes: Uint8Array): boolean {
  if (bytes.byteLength < PDF_MAGIC.length) return false;
  for (let i = 0; i < PDF_MAGIC.length; i++) {
    if (bytes[i] !== PDF_MAGIC[i]) return false;
  }
  return true;
}

function deriveTitle(rawName: string): string {
  const base = rawName.split(/[\\/]/).pop() || '';
  const cleaned = base
    .replace(/\.pdf$/i, '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, 80);
  return cleaned || 'Slide PDF';
}

function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return false;
  let originHost = '';
  try {
    originHost = new URL(origin).host;
  } catch {
    return false;
  }
  const host = req.headers.get('host') || '';
  const fwdHost = (req.headers.get('x-forwarded-host') || '').split(',')[0].trim();
  return Boolean(originHost) && (originHost === host || originHost === fwdHost);
}

function jsonReply(data: object, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function readStreamWithLimit(body: ReadableStream<Uint8Array>, maxBytes: number): Promise<Uint8Array | null> {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
  } catch {
    await reader.cancel().catch(() => {});
    throw new Error('read-failed');
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

export async function POST(req: Request) {
  if (!isSameOrigin(req)) {
    return jsonReply({ error: 'forbidden' }, 403);
  }

  const contentType = (req.headers.get('content-type') || '').toLowerCase();
  const declaredLen = Number(req.headers.get('content-length'));

  let bytes: Uint8Array;
  let rawName = '';

  if (contentType.includes('multipart/form-data')) {
    if (Number.isFinite(declaredLen) && declaredLen > MAX_PDF_BYTES + MAX_MULTIPART_OVERHEAD) {
      return jsonReply({ error: 'too-large' }, 413);
    }
    const form = await req.formData().catch(() => null);
    if (!form) {
      return jsonReply({ error: 'invalid-form' }, 400);
    }
    const file = form.get('file');
    if (!file || typeof file === 'string' || typeof file.arrayBuffer !== 'function') {
      return jsonReply({ error: 'missing-file' }, 400);
    }
    if (file.size > MAX_PDF_BYTES) {
      return jsonReply({ error: 'too-large' }, 413);
    }
    const ab = await file.arrayBuffer();
    if (ab.byteLength > MAX_PDF_BYTES) {
      return jsonReply({ error: 'too-large' }, 413);
    }
    bytes = new Uint8Array(ab);
    rawName = typeof file.name === 'string' ? file.name : '';
  } else if (contentType.startsWith('application/pdf')) {
    if (Number.isFinite(declaredLen) && declaredLen > MAX_PDF_BYTES) {
      return jsonReply({ error: 'too-large' }, 413);
    }
    if (req.body) {
      let read: Uint8Array | null;
      try {
        read = await readStreamWithLimit(req.body, MAX_PDF_BYTES);
      } catch {
        return jsonReply({ error: 'read-failed' }, 400);
      }
      if (!read) {
        return jsonReply({ error: 'too-large' }, 413);
      }
      bytes = read;
    } else {
      const ab = await req.arrayBuffer().catch(() => null);
      if (!ab) return jsonReply({ error: 'read-failed' }, 400);
      if (ab.byteLength > MAX_PDF_BYTES) return jsonReply({ error: 'too-large' }, 413);
      bytes = new Uint8Array(ab);
    }
    const hdrName = req.headers.get('x-file-name') || req.headers.get('x-filename') || new URL(req.url).searchParams.get('name') || '';
    try {
      rawName = decodeURIComponent(hdrName);
    } catch {
      rawName = hdrName;
    }
  } else {
    return jsonReply({ error: 'not-pdf' }, 415);
  }

  if (!hasPdfMagic(bytes)) {
    return jsonReply({ error: 'not-pdf' }, 415);
  }

  const id = randomUUID();
  const title = deriveTitle(rawName);
  const now = Date.now();

  storeInMemory(id, { bytes, name: title, at: now });
  saveToDisk(id, bytes);

  return jsonReply({
    id,
    url: `/studio/slide-upload?id=${id}`,
    title,
    size: bytes.byteLength,
  });
}

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get('id') || '';
  if (!UUID_V4_RE.test(id)) {
    return jsonReply({ error: 'invalid-id' }, 400);
  }

  let bytes: Uint8Array | null = pdfStore.get(id)?.bytes ?? null;
  if (!bytes) {
    bytes = loadFromDisk(id);
    if (bytes && hasPdfMagic(bytes)) {
      storeInMemory(id, { bytes, name: 'Slide PDF', at: Date.now() });
    } else {
      bytes = null;
    }
  }

  if (!bytes) {
    return jsonReply({ error: 'not-found' }, 404);
  }

  return new Response(new Uint8Array(bytes).buffer, {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Cache-Control': 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
