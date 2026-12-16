import { get, setMany, createStore } from "idb-keyval";
import type { Deck } from "./deck";
export const legacy = "mindx-robotics-slides-v1";
export const uid = () => crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), b=>b.toString(16).padStart(2,"0")).join("");
export type Info = {
  id: string;
  name: string;
  folder: string;
  favorite: boolean;
  updated: number;
  count: number;
  cover: Deck["pages"][number];
};
export type Folder = { name: string; id: string };
export const catalog = () => createStore("mindx-slide-index", "index");
export const bodyKey = (id: string) =>
  id === legacy ? legacy : "mindx-slide:" + id;
export async function save(info: Info, deck: Deck) {
  const row = {
    ...info,
    updated: Date.now(),
    name: deck.title || "Bài chưa đặt tên",
    count: deck.pages.length,
    cover: deck.pages[0],
  };
  await setMany([
    [bodyKey(info.id), deck],
    ["slide-info:" + info.id, row],
  ]);
}
export async function list(): Promise<Info[]> {
  const { keys, getMany } = await import("idb-keyval");
  const ids = (await keys()).filter(
    (k) => typeof k === "string" && k.startsWith("slide-info:"),
  );
  const rows = await getMany<Info>(ids);
  if (!rows.some((r) => r?.id === legacy)) {
    const d = await get<Deck>(legacy);
    if (d?.pages?.length) {
      await save(newInfo("", legacy), d);
      return list();
    }
  }
  return rows.filter((v): v is Info => !!v);
}

export function newInfo(folder: string, id = uid()): Info {
  return {
    folder,
    id,
    name: "",
    favorite: false,
    count: 0,
    updated: 0,
    cover: { items: [], bg: "#ffffff" },
  };
}
