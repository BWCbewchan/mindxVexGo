import {audit,patchDeck} from "../agent"
import type {Deck} from "../deck"

// Stateless API. Send the outline only, replacing embedded images with "present".
export async function POST(req:Request){
 if(Number(req.headers.get("content-length"))>1_000_000)return new Response(null,{status:413})
 try{
  const raw=await req.text()
  if(raw.length>1_000_000)return new Response(null,{status:413})
  const {deck,edits=[]}=JSON.parse(raw)
  if(!Array.isArray(deck.pages)||!Array.isArray(edits)||edits.length>100)throw Error("Invalid request")
  let next:Deck=deck
  for(const e of edits){
   if(!Number.isInteger(e.page)||!Number.isInteger(e.item))throw Error("Invalid index")
   next=patchDeck(next,e.page,e.item,e.patch)
  }
  return Response.json({issues:audit(next),pages:next.pages.length,changed:edits.map(e=>next.pages[e.page-1].items[e.item-1])})
 }catch(e){return Response.json({error:e instanceof Error?e.message:"Invalid request"},{status:400})}
}
