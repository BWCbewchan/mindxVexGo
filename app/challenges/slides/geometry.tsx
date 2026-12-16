import type { Item } from "./deck";
import { bounds, transform } from "./groups";
import { useState } from "react";

export default function Geometry({
  list,
  ids,
  apply,
}: {
  list: Item[];
  ids: number[];
  apply: (items: Item[]) => void;
}) {
  const b = bounds(list, ids);
  const [linked, L] = useState(true);
  const proportional = ids.length > 1 || !!list[ids[0]].image || linked;
  function change(key: keyof typeof b, value: number) {
    if (!Number.isFinite(value) || value === b[key]) return;
    if (key === "x" || key === "y") {
      apply(
        transform(
          list,
          ids,
          key === "x" ? value - b.x : 0,
          key === "y" ? value - b.y : 0,
        ),
      );
      return;
    }
    const w = key === "w" ? value : b.w,
      h = key === "h" ? value : b.h;
    if (!proportional) {
      apply(transform(list, ids, w - b.w, h - b.h, true));
      return;
    }
    const scale = Math.max(
      12 / Math.max(b.w, b.h),
      Math.min(value / b[key], (1280 - b.x) / b.w, (720 - b.y) / b.h),
    );
    const selected = new Set(ids);
    apply(
      list.map((v, j) =>
        selected.has(j)
          ? {
              ...v,
              x: b.x + (v.x - b.x) * scale,
              y: b.y + (v.y - b.y) * scale,
              w: v.w * scale,
              h: v.h * scale,
              size: v.size ? v.size * scale : undefined,
            }
          : v,
      ),
    );
  }
  return (
    <section className="ss-geo">
      <strong>Vị trí và kích thước · px</strong>
      <div>
        {(["x", "y", "w", "h"] as const).map((k, j) => {
          const val = Number(b[k].toFixed(2)),
            label = ["X", "Y", "Rộng", "Cao"][j];
          return (
            <label key={k}>
              {label}
              <input
                key={val}
                aria-label={label}
                type="number"
                step="any"
                defaultValue={val}
                onBlur={(e) => {
                  const el = e.currentTarget;
                  if (el.value !== "" && Number(el.value) !== val)
                    change(k, Number(el.value));
                  el.value = String(val);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                  if (e.key === "Escape") {
                    e.stopPropagation();
                    e.currentTarget.value = String(val);
                    e.currentTarget.blur();
                  }
                }}
              />
            </label>
          );
        })}
      </div>
      {ids.length === 1 && !list[ids[0]].image ? (
        <label>
          Giữ tỉ lệ
          <input
            type="checkbox"
            checked={linked}
            onChange={(e) => L(e.target.checked)}
          />
        </label>
      ) : (
        <small>Giữ tỉ lệ khi đổi kích thước.</small>
      )}
      <div>
        <button onClick={() => change("x", (1280 - b.w) / 2)}>
          Giữa ngang
        </button>
        <button onClick={() => change("y", (720 - b.h) / 2)}>Giữa dọc</button>
      </div>
    </section>
  );
}
