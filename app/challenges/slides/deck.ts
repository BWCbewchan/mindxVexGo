import type { GearSettings } from "./gear-dialog";
import { hidden, type Folder } from "./groups";
export type Item = {
  /** Countdown element: black box with big digits; shared clock by name + seconds. */
  countdown?: { name: string; seconds: number; sound?: "bell" | "beep" | "gong" | "none"; running?: "none" | "tick" | "last10" | "calm"; volume?: number; label?: boolean };
  cad?:string;
  labLaunch?:boolean;
  gearDiagram?:GearSettings;
  source?: string;
  credit?: string;
  video?: string;
  youtube?: string;
  vector?: string;
  svgCode?: string;
  locked?: boolean;
  hidden?: boolean;
  name?: string;
  bundle?: string;
  groups?: Folder[];
  x: number;
  y: number;
  w: number;
  h: number;
  fill?: string;
  circle?: boolean;
  round?: boolean;
  text?: string;
  size?: number;
  bold?: boolean;
  color?: string;
  align?: string;
  middle?: boolean;
  image?: string;
  slot?: boolean;
};
export type Page = {lab?:{id:number;solution:boolean;challenge?:string;instance?:string;starterXml?:string};timer?:{name:string;minutes:number};notes?:string;demo?:boolean; bg: string; items: Item[] };
export type Deck = { title: string; pages: Page[] };
export const font = (i: Item) =>
  i.bold && (i.size || 0) > 34 ? "Phudu" : "Be Vietnam Pro";
export async function download(deck: Deck) {
  const { default: Pptx } = await import("pptxgenjs");
  const ppt = new Pptx();
  ppt.layout = "LAYOUT_WIDE";
  ppt.title = deck.title;
  for (const page of deck.pages) {
    const slide = ppt.addSlide();
    if(page.notes)slide.addNotes(page.notes);
    slide.background = { color: page.bg.slice(1) };
    for (const i of page.items) {
      if (hidden(i)) continue;
      const pos = { x: i.x / 96, y: i.y / 96, w: i.w / 96, h: i.h / 96 };
      if (i.countdown) {
        const s = i.countdown.seconds, h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60, two = (n: number) => String(n).padStart(2, "0");
        slide.addShape("roundRect", { ...pos, fill: { color: "111111" }, line: { transparency: 100 }, rectRadius: 0.1 });
        slide.addText((h ? h + ":" + two(m) : two(m)) + ":" + two(r), { ...pos, fontFace: "Phudu", bold: true, color: "FFFFFF", align: "center", valign: "middle", fontSize: Math.round(i.h * 0.42), margin: 0 });
        continue;
      }
      if (i.fill)
        slide.addShape(i.circle ? "ellipse" : i.round ? "roundRect" : "rect", {
          ...pos,
          fill: { color: i.fill.slice(1) },
          line: { transparency: 100 },
        });
      if(i.video&&['/slides/semib01.mp4','/slides/wind-energy.mp4','/slides/fan-vi.mp4','/slides/brooklyn.mp4'].includes(i.video)){
        const response=await fetch(i.video)
        if(!response.ok)throw Error('Thiếu video')
        const blob=await response.blob()
        const data=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(blob)})
        slide.addMedia({...pos,type:'video',data,extn:'mp4',cover:i.image})
        continue
      }
      if (i.image)
        slide.addImage({
          ...(i.source?.startsWith("https://")
            ? {
                hyperlink: { url: i.source },
                altText: i.credit + " · " + i.name,
              }
            : {}),
          ...pos,
          ...(i.image.startsWith("data:")
            ? { data: i.image }
            : { path: location.origin + i.image }),
        });
      if (i.text)
        slide.addText(i.text, {
          ...pos,
          fontFace: font(i),
          fontSize: (i.size || 24) * 0.75,
          bold: !!i.bold,
          color: (i.color || "#222222").slice(1),
          margin: 0,
          align:
            i.align === "center"
              ? "center"
              : i.align === "right"
                ? "right"
                : "left",
          valign: i.middle ? "middle" : "top",
          paraSpaceAfter: 0,
          fit: "shrink",
        });
    }
  }
  await ppt.writeFile({ fileName: (deck.title.trim() || "MindX") + ".pptx" });
}
