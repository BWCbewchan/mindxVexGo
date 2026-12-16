import type {Deck} from "./deck";
const still=/^data:image\/(png|jpeg|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=]+$/;
const bundled=/^\/(slides|slide-kit|assembly|mindx)\/[a-z0-9_.\-/]+$/i;
export function packageImage(src:string){return still.test(src)||(bundled.test(src)&&!src.includes(".."));}
export function packageVideo(src:string){return /^\/slides\/(semib01|wind-energy|fan-vi|brooklyn)\.mp4$/.test(src)||/^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/[a-zA-Z0-9_./%()~-]+\.webm$/.test(src);}
export function packageSource(src:string){try{return new URL(src).protocol==="https:"}catch{return false;}}
export async function downloadEditable(deck:Deck){
 const snapshot=structuredClone(deck),Zip=(await import("jszip")).default,bundle=new Zip();
 // Keep first-party media references and inline artwork as an editable Studio package.
 for(const p of snapshot.pages)for(const i of p.items){
  if(i.image&&!packageImage(i.image))throw Error("Có ảnh chưa lưu trong bài; thay ảnh đó trước khi xuất.");
  if(i.source&&!packageSource(i.source))delete i.source;
  if(i.video&&!packageVideo(i.video))throw Error("Có video ngoài danh mục hỗ trợ của gói bài.");
 }
 bundle.file("lesson.json",JSON.stringify({folder:"Bài đã nhập",deck:snapshot}));
 const blob=await bundle.generateAsync({type:"blob",compression:"DEFLATE"});
 const link=document.createElement("a");link.href=URL.createObjectURL(blob);
 link.download=(deck.title.replace(/[\\/:*?"<>|]/g," ").trim()||"Bai trinh chieu")+".mindx";
 link.click();window.setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
