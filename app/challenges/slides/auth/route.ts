import {createClient} from "@supabase/supabase-js";
export const runtime="nodejs";
const reply=(data:unknown,status:number)=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
export async function POST(req:Request){
 const username=process.env.SLIDE_STUDIO_EDITOR_USERNAME?.trim().toLowerCase()||"editor";
 const type=req.headers.get("content-type")??"";
 if(!/^application\/json(?:;|$)/i.test(type)||req.headers.get("sec-fetch-site")==="cross-site")return reply({ok:false},400);
 const maxBytes=4096;
 if(Number(req.headers.get("content-length"))>maxBytes)return reply({ok:false},413);
 let input:unknown;
 try{
  const reader=req.body?.getReader();if(!reader)return reply({ok:false},400);
  const chunks:Uint8Array[]=[];let length=0;
  for(;;){
   const {done,value}=await reader.read();if(done)break;
   length+=value.byteLength;
   if(length>maxBytes){void reader.cancel();return reply({ok:false},413);}
   chunks.push(value);
  }
  input=JSON.parse(Buffer.concat(chunks).toString("utf8"));
 }catch{return reply({ok:false},400);}
 if(!input||typeof input!=="object"||!("username" in input)||!("password" in input)
   ||typeof input.username!=="string"||typeof input.password!=="string"
   ||input.username.trim().toLowerCase()!==username||input.password.length<1||input.password.length>256)
  return reply({ok:false},401);
 const email=process.env.SLIDE_STUDIO_EDITOR_EMAIL?.trim();
 const url=process.env.NEXT_PUBLIC_ROBOTICS_SUPABASE_URL;
 const key=process.env.NEXT_PUBLIC_ROBOTICS_SUPABASE_PUBLISHABLE_KEY;
 if(!email||!url||!key)return reply({ok:false},503);
 try{
  const auth=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const {data,error}=await auth.auth.signInWithPassword({email,password:input.password});
  if(error?.status===429)return reply({ok:false},429);
  if(error||!data.session||!data.user||data.user.is_anonymous||data.user.app_metadata.slide_studio_role!=="editor")return reply({ok:false},401);
  return reply({access_token:data.session.access_token,refresh_token:data.session.refresh_token},200);
 }catch{return reply({ok:false},503);}
}
