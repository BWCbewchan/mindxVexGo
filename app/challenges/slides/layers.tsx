import { useState } from "react";
import type { Item } from "./deck";
const paths = {
  search: "M17 17L22 22M18 10.5a7.5 7.5 0 1 1-15 0a7.5 7.5 0 1 1 15 0",
  eye: "M2 12Q12 -3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0a3 3 0 1 1 6 0",
  hide: "M3 3L21 21M2 12Q6 6 9 6M14 6Q18 6 22 12L19 16M5 15Q10 21 16 18",
  lock: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3",
  unlock: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0M12 14v3",
  layers: "M2 8L12 3L22 8L12 13ZM2 12L12 17L22 12M2 16L12 21L22 16",
  blocks:
    "M3 3h7v7H3zM14 14h7v7h-7zM3 14h7v7H3zM21 6.5a3.5 3.5 0 1 1-7 0a3.5 3.5 0 1 1 7 0",
  sliders: "M3 6h18M3 12h18M3 18h18M7 4v4M16 10v4M10 16v4",
};
export function Glyph({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
      strokeLinecap="round"
      fill="none"
      aria-hidden
    >
      <path d={paths[name]} />
    </svg>
  );
}
import {
  path,
  node,
  locked,
  withPath,
  sibling,
  arrange,
  type Selection,
} from "./groups";
export default function Layers({
  list,
  pick,
  choose,
  commit,
  edit,
}: {
  list: Item[];
  pick: Selection;
  choose: (s: Selection, multi: boolean) => void;
  commit: (r: ReturnType<typeof arrange>) => void;
  edit: () => void;
}) {
  const [fold, F] = useState<string[]>([]),
    [over, O] = useState("");
  function reorder(a: Selection, b: Selection) {
    if (
      !sibling(list, a, b) ||
      a.ids.some((j) => locked(list[j]) || b.ids.includes(j))
    )
      return;
    const at = a.ids[0] < b.ids[0] ? Math.max(...b.ids) + 1 : b.ids[0];
    commit(
      arrange(
        list,
        a,
        at,
        a.ids.map((j) => list[j]),
      ),
    );
  }
  function render(ids: number[], depth: number): React.ReactNode {
    const rows = ids.filter((j) => node(list, j, depth).ids[0] === j).reverse();
    return rows.map((j, k) => {
      const v = list[j],
        g = path(v)[depth],
        s = node(list, j, depth),
        key = g?.id || "item" + j;
      const label =
        g?.name ||
        v.name ||
        v.text ||
        (v.image
          ? "Ảnh"
          : v.slot
            ? "Khung ảnh"
            : v.circle
              ? "Hình tròn"
              : "Chữ nhật");
      const active = pick.depth === depth && pick.ids.includes(j);
      const closed = fold.includes(key);
      const inherited = path(v)
        .slice(0, depth)
        .some((a) => a.locked);
      function patch(p: { name?: string; hidden?: boolean; locked?: boolean }) {
        commit({
          list: list.map((i, n) =>
            !s.ids.includes(n)
              ? i
              : g
                ? withPath(
                    i,
                    path(i).map((a, b) => (b === depth ? { ...a, ...p } : a)),
                  )
                : { ...i, ...p },
          ),
          selection: s,
        });
      }
      return (
        <div key={key} className="ly-branch">
          <div
            className="ly-row"
            style={{ marginLeft: Math.min(depth * 13, 65) }}
            data-active={active}
            data-over={over === key}
            draggable={!s.ids.some((n) => locked(list[n]))}
            onDragStart={(e) =>
              e.dataTransfer.setData(
                "application/x-mindx-layer",
                JSON.stringify([j, depth]),
              )
            }
            onDragEnd={() => O("")}
            onDragOver={(e) => {
              e.preventDefault();
              O(key);
            }}
            onDrop={(e) => {
              e.preventDefault();
              O("");
              const raw = e.dataTransfer.getData("application/x-mindx-layer");
              if (!/^\[\d+,\d+\]$/.test(raw)) return;
              const [i, d] = JSON.parse(raw);
              reorder(node(list, i, d), s);
            }}
          >
            {g && (
              <button
                title={closed ? "Mở nhóm" : "Thu nhóm"}
                onClick={() =>
                  F(closed ? fold.filter((id) => id !== key) : [...fold, key])
                }
              >
                {closed ? "▸" : "▾"}
              </button>
            )}
            <button
              className="ly-name"
              title={label + " · Nhấp đúp để đổi tên"}
              onClick={(e) => choose(s, e.shiftKey || e.ctrlKey || e.metaKey)}
              onDoubleClick={() => {
                if (inherited) return;
                const name = prompt("Tên lớp", label);
                if (name?.trim()) patch({ name: name.trim() });
              }}
            >
              {g ? (
                <Glyph name="layers" />
              ) : v.image ? (
                <img src={v.image} alt="" />
              ) : (
                <i
                  style={{
                    background: v.fill || "#eee9ff",
                    borderRadius: v.circle ? "50%" : 4,
                  }}
                >
                  {v.text ? "T" : ""}
                </i>
              )}
              <span>{label}</span>
              {g && <small>{s.ids.length}</small>}
            </button>
            <button
              disabled={inherited}
              title={(g || v).hidden ? "Hiện lớp" : "Ẩn lớp"}
              onClick={() => patch({ hidden: !(g || v).hidden })}
            >
              <Glyph name={(g || v).hidden ? "hide" : "eye"} />
            </button>
            <button
              disabled={inherited}
              title={(g || v).locked ? "Mở khóa" : "Khóa lớp"}
              onClick={() => patch({ locked: !(g || v).locked })}
            >
              <Glyph name={(g || v).locked ? "lock" : "unlock"} />
            </button>
          </div>
          {active && pick.ids.length === s.ids.length && (
            <div className="ly-actions">
              <button
                disabled={!k}
                onClick={() => reorder(s, node(list, rows[k - 1], depth))}
              >
                ↑ Lên
              </button>
              <button
                disabled={k === rows.length - 1}
                onClick={() => reorder(s, node(list, rows[k + 1], depth))}
              >
                ↓ Xuống
              </button>
              {!g && <button onClick={edit}>Chỉnh sửa</button>}
            </div>
          )}
          {g && !closed && render(s.ids, depth + 1)}
        </div>
      );
    });
  }
  return (
    <div className="ly">
      <strong>Lớp trên trang · {list.length}</strong>
      <small>
        Ctrl hoặc Shift + nhấp để chọn nhiều lớp cùng cấp. Kéo để đổi thứ tự.
        Nhấp đúp tên để đổi tên.
      </small>
      {!list.length && <p>Thêm thành phần để bắt đầu.</p>}
      {render(
        list.map((_, n) => n),
        0,
      )}
    </div>
  );
}
