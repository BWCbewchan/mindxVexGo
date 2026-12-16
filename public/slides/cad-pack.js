// Compact baked CAD pack (.cadp) for slides: one file per 3D key, colours already applied,
// primitives merged per material, positions quantised to int16 and normals to int8.
// File: "CADZ" + gzip(payload)  (older "CADP" files are the uncompressed v1 payload without the magic swap)
// Payload: "CADP" | u32 headerBytes | header JSON (padded to 4) | binary chunks (4-byte aligned)
// header = { v:2, parts: { [sku]: [{ m:{c,r,mt,o,ds}, n, i, i32, min:[3], max:[3], pos, nrm, idx }] } }
// v2 stores positions as three planes of int16 deltas, normals as three int8 planes, indices as int32 deltas,
// which gzip squeezes ~4× better than interleaved data (wind: 5.5 MB → ~1.3 MB).
import * as T from 'three'

export async function loadPack(url) {
  const res = await fetch(url)
  if (!res.ok) return null
  let buf = await res.arrayBuffer()
  const magic = new TextDecoder().decode(new Uint8Array(buf, 0, 4))
  if (magic === 'CADZ') buf = await new Response(new Blob([new Uint8Array(buf, 4)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  else if (magic !== 'CADP') return null
  const len = new DataView(buf).getUint32(4, true)
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, len)))
  const base = 8 + len + ((4 - (len % 4)) % 4), v2 = head.v >= 2
  const mats = new Map(), parts = new Map()
  for (const [sku, list] of Object.entries(head.parts)) {
    parts.set(sku, list.map(p => {
      const g = new T.BufferGeometry(), n = p.n
      const q = new Int16Array(buf, base + p.pos, n * 3), pos = new Float32Array(n * 3)
      const nq = new Int8Array(buf, base + p.nrm, n * 3)
      let nrm = nq
      if (v2) nrm = new Int8Array(n * 3)
      for (let k = 0; k < 3; k++) {
        const s = (p.max[k] - p.min[k]) / 65535, o = p.min[k] + 32768 * s
        if (v2) {
          let acc = 0
          for (let v = 0; v < n; v++) { acc = (acc + q[k * n + v]) << 16 >> 16; pos[v * 3 + k] = acc * s + o; nrm[v * 3 + k] = nq[k * n + v] }
        } else for (let v = k; v < pos.length; v += 3) pos[v] = q[v] * s + o
      }
      g.setAttribute('position', new T.BufferAttribute(pos, 3))
      g.setAttribute('normal', new T.BufferAttribute(nrm, 3, true))
      let index
      if (v2) {
        const d = new Int32Array(buf, base + p.idx, p.i)
        index = p.i32 ? new Uint32Array(p.i) : new Uint16Array(p.i)
        for (let k = 0, acc = 0; k < p.i; k++) index[k] = acc += d[k]
      } else index = p.i32 ? new Uint32Array(buf, base + p.idx, p.i) : new Uint16Array(buf, base + p.idx, p.i)
      g.setIndex(new T.BufferAttribute(index, 1))
      g.boundingBox = new T.Box3(new T.Vector3(...p.min), new T.Vector3(...p.max))
      g.boundingSphere = g.boundingBox.getBoundingSphere(new T.Sphere())
      const key = JSON.stringify(p.m)
      if (!mats.has(key)) mats.set(key, new T.MeshStandardMaterial({ color: p.m.c, roughness: p.m.r, metalness: p.m.mt, opacity: p.m.o ?? 1, transparent: (p.m.o ?? 1) < 1, side: p.m.ds ? T.DoubleSide : T.FrontSide }))
      return { geometry: g, material: mats.get(key) }
    }))
  }
  return parts
}

/** Encode merged parts: Map<sku, Array<{geometry: indexed BufferGeometry (position, normal), material}>> → Uint8Array */
export function encodePack(parts) {
  const chunks = [], head = { v: 2, parts: {} }
  let off = 0
  const push = arr => { const at = off, bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength); chunks.push(bytes); off += bytes.length; const pad = (4 - (off % 4)) % 4; if (pad) { chunks.push(new Uint8Array(pad)); off += pad } return at }
  for (const [sku, list] of parts) {
    head.parts[sku] = list.map(({ geometry: g, material: m }) => {
      g.computeBoundingBox()
      const P = g.attributes.position.array, N = g.attributes.normal.array, n = P.length / 3
      const min = g.boundingBox.min.toArray(), max = g.boundingBox.max.toArray()
      const q = new Int16Array(P.length), nq = new Int8Array(N.length)
      for (let k = 0; k < 3; k++) {
        const span = max[k] - min[k] || 1
        let prev = 0
        for (let v = 0; v < n; v++) {
          const cur = Math.round(((P[v * 3 + k] - min[k]) / span) * 65535 - 32768)
          q[k * n + v] = cur - prev; prev = cur   // Int16Array wraps; decoder wraps back
          nq[k * n + v] = Math.round(Math.max(-1, Math.min(1, N[v * 3 + k])) * 127)
        }
      }
      const src = g.index.array, i32 = n > 65535, idx = new Int32Array(src.length)
      for (let k = 0, prev = 0; k < src.length; k++) { idx[k] = src[k] - prev; prev = src[k] }
      const mat = { c: '#' + m.color.getHexString(), r: +m.roughness.toFixed(3), mt: +m.metalness.toFixed(3) }
      if (m.opacity < 1) mat.o = +m.opacity.toFixed(3)
      if (m.side === T.DoubleSide) mat.ds = 1
      return { m: mat, n, i: idx.length, i32, min, max, pos: push(q), nrm: push(nq), idx: push(idx) }
    })
  }
  const json = new TextEncoder().encode(JSON.stringify(head)), pad = (4 - (json.length % 4)) % 4
  const out = new Uint8Array(8 + json.length + pad + off)
  out.set(new TextEncoder().encode('CADP'))
  new DataView(out.buffer).setUint32(4, json.length + pad, true)
  out.set(json, 8); out.fill(32, 8 + json.length, 8 + json.length + pad)
  let at = 8 + json.length + pad
  for (const c of chunks) { out.set(c, at); at += c.length }
  return out
}

/** gzip the payload for transfer: "CADZ" + gzip(payload). */
export async function compressPack(bytes) {
  const z = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer())
  const out = new Uint8Array(4 + z.length)
  out.set(new TextEncoder().encode('CADZ')); out.set(z, 4)
  return out
}
