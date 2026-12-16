"use client";
import {createClient,type SupabaseClient,type User} from "@supabase/supabase-js";

let client:SupabaseClient|undefined;
export const legacyLessonSlug="semib-01";
export const publicCoeditSlugs=["semib-02","semib-03"] as const;
export const isPublicCoedit=(slug:unknown)=>publicCoeditSlugs.some(s=>s===slug);
export const publicLessonSlugs=[legacyLessonSlug,...publicCoeditSlugs] as const;
export const isPublicLesson=(slug:unknown)=>publicLessonSlugs.some(s=>s===slug);
export const publicLessonFilter="in.("+publicLessonSlugs.join(",")+")";
export const legacyLessonEnabled=process.env.NEXT_PUBLIC_SLIDE_STUDIO_PRIVATE_ONLY!=="1";
export function isStudioEditor(user:User|undefined){
 return Boolean(user&&!user.is_anonymous&&user.app_metadata.slide_studio_role==="editor");
}
function studioUrl(){
 const url=process.env.NEXT_PUBLIC_ROBOTICS_SUPABASE_URL;
 if(typeof window!=="undefined"
   &&process.env.NEXT_PUBLIC_ROBOTICS_SUPABASE_PUBLISHABLE_KEY==="slide-studio-local-demo-placeholder"
   &&url==="http://127.0.0.1:3118"&&!["127.0.0.1","localhost"].includes(window.location.hostname))
  return window.location.origin;
 return url;
}
export function studioDb(){
 const url=studioUrl();
 const key=process.env.NEXT_PUBLIC_ROBOTICS_SUPABASE_PUBLISHABLE_KEY;
 if(!url||!key)throw Error("Chưa cấu hình kho Slide Studio.");
 return client??=createClient(url,key,{auth:{storageKey:"mindx-slide-studio-session",detectSessionInUrl:false}});
}
export async function studioFetch(resource:string,data?:unknown,legacyRead=false){
 const url=new URL("/rest/v1/",studioUrl());
 const target=new URL(resource,url);
 if(target.origin!==url.origin||!target.pathname.startsWith("/rest/v1/"))throw Error("Invalid Slide Studio resource");
 const headers:Record<string,string>={apikey:process.env.NEXT_PUBLIC_ROBOTICS_SUPABASE_PUBLISHABLE_KEY!,"Content-Type":"application/json"};
 if(legacyRead){
  const args=data&&typeof data==="object"?data as {target?:string;ticket?:string}:null;
  const permitted=target.pathname==="/rest/v1/robotics_slide_catalog"&&data===undefined&&(target.searchParams.get("slug")===publicLessonFilter||publicLessonSlugs.some(s=>target.searchParams.get("slug")==="eq."+s))
   ||target.pathname==="/rest/v1/rpc/robotics_slide_current"&&isPublicLesson(args?.target)
   ||target.pathname==="/rest/v1/rpc/robotics_slide_commit"&&isPublicCoedit(args?.target)
   ||target.pathname==="/rest/v1/rpc/robotics_slide_read"&&typeof args?.ticket==="string"&&/^[a-f0-9]{64}$/.test(args.ticket);
  if(!legacyLessonEnabled||!permitted)throw Error("Không có quyền mở bài này.");
 }else{
  const {data:{session}}=await studioDb().auth.getSession();
  if(!session||!isStudioEditor(session.user))throw Error("Hãy đăng nhập tài khoản Slide Studio.");
  headers.Authorization="Bearer "+session.access_token;
 }
 const response=await fetch(target,{
  method:data===undefined?"GET":"POST",
  headers,
  body:data===undefined?undefined:JSON.stringify(data),cache:"no-store"
 });
 if(!response.ok)throw Error("Không tải được dữ liệu Slide Studio.");
 return response.json();
}
