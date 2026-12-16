import {uid} from "./storage"
import type { Item } from "./deck";
export type Folder = {
  id: string;
  name: string;
  locked?: boolean;
  hidden?: boolean;
};
export type Selection = { ids: number[]; depth: number; anchor?: number };
export const none: Selection = { ids: [], depth: 0 };
export function path(i: Item): Folder[] {
  return i.groups ?? (i.bundle ? [{ id: i.bundle, name: "Cụm MindX" }] : []);
}
export const hidden = (i: Item) => i.hidden || path(i).some((g) => g.hidden);
export const locked = (i: Item) => i.locked || path(i).some((g) => g.locked);
export function withPath(i: Item, groups: Folder[]): Item {
  return { ...i, bundle: undefined, groups };
}
export function node(list: Item[], n: number, depth = 0): Selection {
  if (!list[n]) return none;
  const g = path(list[n])[depth];
  return {
    depth: Math.min(depth, path(list[n]).length),
    ids: g
      ? list.flatMap((i, j) => (path(i)[depth]?.id === g.id ? [j] : []))
      : [n],
  };
}
export function sibling(list: Item[], a: Selection, b: Selection) {
  return (
    a.ids.length &&
    b.ids.length &&
    a.depth === b.depth &&
    path(list[a.ids[0]])[a.depth - 1]?.id ===
      path(list[b.ids[0]])[b.depth - 1]?.id
  );
}
// Keep a selection at one tree level so grouping never splits an unrelated branch.
export function toggle(list: Item[], a: Selection, b: Selection): Selection {
  if (!a.ids.length) return b;
  if (!b.ids.length) return a;
  if (!sibling(list, a, b)) {
    const left = path(list[a.ids[0]]),
      right = path(list[b.ids[0]]);
    let depth = 0;
    while (
      depth < Math.min(a.depth, b.depth) &&
      left[depth].id === right[depth].id
    )
      depth++;
    const ids = new Set<number>();
    for (const j of a.ids) node(list, j, depth).ids.forEach((k) => ids.add(k));
    const next = node(list, b.ids[0], depth);
    if (ids.has(next.ids[0])) return b;
    return { depth, ids: [...ids, ...next.ids].sort((x, y) => x - y) };
  }
  const ids = a.ids.includes(b.ids[0])
    ? a.ids.filter((j) => !b.ids.includes(j))
    : [...a.ids, ...b.ids].sort((x, y) => x - y);
  return ids.length ? { ids, depth: b.depth } : none;
}

export function canvasToggle(
  list: Item[],
  pick: Selection,
  n: number,
): Selection {
  const part = node(list, n, path(list[n]).length);
  if (!pick.ids.length) return part;
  // A plain click targets the group. Remember the actual hit for the next Ctrl-click.
  if (
    pick.ids.includes(n) &&
    path(list[n])[pick.depth] &&
    node(list, n, pick.depth).ids.length === pick.ids.length
  ) {
    const first = pick.anchor;
    if (first === undefined) return part;
    if (first === n) return none;
    return toggle(list, node(list, first, path(list[first]).length), part);
  }
  if (pick.depth < part.depth && pick.ids.includes(n))
    return toggle(list, pick, node(list, n, pick.depth));
  return toggle(list, pick, part);
}
export function bounds(list: Item[], ids: number[]) {
  const v = ids.map((j) => list[j]),
    x = Math.min(...v.map((i) => i.x)),
    y = Math.min(...v.map((i) => i.y));
  return {
    x,
    y,
    w: Math.max(...v.map((i) => i.x + i.w)) - x,
    h: Math.max(...v.map((i) => i.y + i.h)) - y,
  };
}
export function transform(
  list: Item[],
  ids: number[],
  dx: number,
  dy: number,
  resize = false,
) {
  const b = bounds(list, ids);
  const proportional = ids.length > 1 || !!list[ids[0]].image;
  const scale = Math.min(
    (1280 - b.x) / b.w,
    (720 - b.y) / b.h,
    Math.max(
      12 / Math.max(b.w, b.h),
      1 + (dx * b.w + dy * b.h) / (b.w * b.w + b.h * b.h),
    ),
  );
  const x = Math.max(-b.x, Math.min(dx, 1280 - b.x - b.w)),
    y = Math.max(-b.y, Math.min(dy, 720 - b.y - b.h));
  const selected = new Set(ids);
  return list.map((v, j) => {
    if (!selected.has(j)) return v;
    if (!resize) return { ...v, x: v.x + x, y: v.y + y };
    if (!proportional)
      return {
        ...v,
        w: Math.min(1280 - v.x, Math.max(12, v.w + dx)),
        h: Math.min(720 - v.y, Math.max(12, v.h + dy)),
      };
    return {
      ...v,
      x: b.x + (v.x - b.x) * scale,
      y: b.y + (v.y - b.y) * scale,
      w: v.w * scale,
      h: v.h * scale,
      size: v.size ? v.size * scale : undefined,
    };
  });
}
export function arrange(
  list: Item[],
  s: Selection,
  at: number,
  part: Item[],
  depth = s.depth,
  copy = false,
) {
  const keep = (v: Item, j: number) => copy || !s.ids.includes(j);
  const before = list.slice(0, at).filter(keep);
  const after = list.filter((v, j) => j >= at && keep(v, j));
  return {
    list: [...before, ...part, ...after],
    selection: { depth, ids: part.map((_, j) => before.length + j) },
  };
}
export function duplicate(list: Item[], s: Selection) {
  const map = new Map<string, string>();
  const copies = transform(list, s.ids, 20, 20)
    .filter((_, j) => s.ids.includes(j))
    .map((v) =>
      withPath(
        v,
        path(v).map((g, k) => {
          if (k < s.depth) return g;
          if (!map.has(g.id)) map.set(g.id, uid());
          return { ...g, id: map.get(g.id)! };
        }),
      ),
    );
  return arrange(list, s, Math.max(...s.ids) + 1, copies, s.depth, true);
}
export function group(list: Item[], s: Selection) {
  const folder = {
    id: uid(),
    name:
      "Nhóm " +
      (new Set(list.flatMap((v) => path(v).map((g) => g.id))).size + 1),
  };
  const part = s.ids.map((j) => {
    const v = list[j],
      groups = path(v).slice();
    groups.splice(s.depth, 0, folder);
    return withPath(v, groups);
  });
  return arrange(list, s, Math.max(...s.ids) + 1, part);
}
export function ungroup(list: Item[], s: Selection) {
  return list.map((i, j) =>
    s.ids.includes(j)
      ? withPath(
          i,
          path(i).filter((_, k) => k !== s.depth),
        )
      : i,
  );
}
