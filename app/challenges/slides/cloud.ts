import {get,set} from 'idb-keyval'
import {bodyKey,catalog} from './storage'
import {importLesson} from './materials'
import {legacyLessonEnabled,studioFetch} from "./studio-auth"

const pending = new Map<string, Promise<string>>()
async function restore(ticket:string) {
 if(!/^[a-f0-9]{64}$/.test(ticket))throw Error()
 const key='lesson:'+ticket
 const id=await get<string>(key,catalog())
 if(id && await get(bodyKey(id)))return id
 return importLesson(await packageFile(ticket,legacyLessonEnabled))
 .then(async next=>{await set(key,next,catalog());return next})
}
export async function packageFile(ticket:string,legacyRead=false){
 const data=await studioFetch("rpc/robotics_slide_read",{ticket},legacyRead)
 if(!data)throw Error()
 const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0))
 return new File([bytes],'lesson.mindx')
}
export function openLesson(ticket:string){
 const task=pending.get(ticket)??restore(ticket).finally(()=>pending.delete(ticket))
 pending.set(ticket,task)
 return task
}
