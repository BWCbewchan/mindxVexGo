import {McpServer} from '@modelcontextprotocol/server'
import {serveStdio} from '@modelcontextprotocol/server/stdio'
import * as z from 'zod/v4'
import fs from 'node:fs'
import path from 'node:path'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {randomUUID} from 'node:crypto'
import {audit,patchDeck,addVisual,attachWindLab} from '../app/challenges/slides/agent.ts'
const cwd=path.resolve(import.meta.dirname,'..')
const run=async (...args)=>(await promisify(execFile)(process.execPath,['--experimental-strip-types','--no-warnings','scripts/slides.mjs',...args],{cwd,timeout:120000})).stdout
const index=z.number().int().positive()
const patch=z.object({text:z.string(),x:z.number(),y:z.number(),w:z.number(),h:z.number(),size:z.number(),fill:z.string(),color:z.string()}).partial().strict()
serveStdio(()=>{
 const server=new McpServer({name:'mindx-slides',version:'1.0.0'})
 let deck,dir,source,busy=false,edits=[]
 function tool(name,description,shape,fn){
  server.registerTool(name,{description,inputSchema:z.object(shape)},async input=>{
   if(busy)return {isError:true,content:[{type:'text',text:'Busy'}]}
   busy=true
   try{
    if(!deck&&!['read_deck','open_local_draft','search_components','search_media'].includes(name))throw Error('Use read_deck first')
    const result=await fn(input)
    return result?.content?result:{content:[{type:'text',text:JSON.stringify(result)}]}
   }catch(e){return {isError:true,content:[{type:'text',text:e.message.slice(0,400)}]}}
   finally{busy=false}
  })
 }
 tool('read_deck','Open shared lesson as new local draft. 1-based indices.',{slug:z.string().regex(/^[a-z0-9_-]{1,80}$/)},async({slug})=>{
  const tmp=path.join(cwd,'tmp')
  fs.mkdirSync(tmp,{recursive:true})
  const folder=fs.mkdtempSync(path.join(tmp,'slides-agent-'))
  await run('snapshot',slug,folder)
  const out=path.join(folder,'out')
  const data=JSON.parse(fs.readFileSync(path.join(out,'deck.json')))
  source=JSON.parse(fs.readFileSync(path.join(out,'source.json')))
  deck=data;dir=folder;edits=[]
  return {...source,title:deck.title,pages:deck.pages.map((p,n)=>({page:n+1,lab:p.lab,title:p.items.filter(i=>i.text).sort((a,b)=>b.size-a.size)[0]?.text}))}
 })
 tool('inspect_slide','Read items without binary images.',{page:index},({page})=>deck.pages[page-1].items.map(({image,svgCode,...i},n)=>({item:n+1,...i,hasImage:!!image})))
 tool('validate_deck','Check task pairs, bounds, timers and missing previews.',{},()=>audit(deck))
 tool('edit_element','Patch draft. Paste returned JSON into Studio Agent to review.',{page:index,item:index,patch},input=>{
  deck=patchDeck(deck,input.page,input.item,input.patch)
  edits.push(input)
  return {...source,edits}
 })
 const box={page:index,x:z.number().int().nonnegative(),y:z.number().int().nonnegative(),w:index}
 function insert(add){
  deck=addVisual(deck,add)
  edits.push({add})
  return {...source,edits}
 }
 tool('insert_model','Reuse rotatable CAD from this deck. Omit cad to list keys.',{...box,cad:z.string().optional()},a=>a.cad?insert(a):[...new Set(deck.pages.flatMap(p=>p.items.map(i=>i.cad).filter(Boolean)))])
 tool('create_blockly','Insert actual IQ Blockly PNG. Example lines: when started, spin motor forward, stop motor.',{...box,lines:z.array(z.string().min(1).max(100).regex(/^[^<>]+$/)).min(1).max(15)},async({lines,...placement})=>{
  fs.writeFileSync(path.join(dir,'programs.json'),JSON.stringify({agent:lines}))
  await run('blocks',dir)
  const png=fs.readFileSync(path.join(dir,'assets/blocks-agent.png'),'base64')
  return insert({...placement,png})
 })
 tool('render_slide','Render draft with overflow check. Omit page for contact sheet.',{page:index.optional()},async({page})=>{
  if(page&&!deck.pages[page-1])throw Error('Unknown page')
  const out=path.join(dir,'out')
  fs.writeFileSync(path.join(out,'deck.json'),JSON.stringify(deck))
  await run('render',dir,...(page?['--pages',String(page)]:[]))
  const file=path.join(out,page?'slide-'+String(page).padStart(2,'0')+'.png':'sheet.png')
  return {content:[{type:'text',text:fs.readFileSync(path.join(out,'overflow.json'),'utf8')},{type:'image',data:fs.readFileSync(file,'base64'),mimeType:'image/png'}]}
 })
 tool('search_components','Find components.',{q:z.string().min(1).max(80)},({q})=>run('icons',q))
 tool('search_media','Search Vietnamese videos.',{q:z.string().min(1).max(120)},async({q})=>{
  const r=await fetch('http://localhost:3100/challenges/slides/media?type=vi&q='+encodeURIComponent(q),{signal:AbortSignal.timeout(15000)})
  if(!r.ok)throw Error('Media HTTP '+r.status)
  return r.json()
 })
 tool('save_revision','Save proposal file locally for Studio review. Never publishes.',{},()=>{
  if(!edits.length)throw Error('No edits')
  const file=path.join(dir,'review-'+edits.length+'.json')
  fs.writeFileSync(file,JSON.stringify({...source,edits}))
  return {file}
 })
 tool('run_simulation','Run shared wind lesson answers in presentation mode.',{},async()=>{
  if(source.local||source.slug!=='semib-01'||edits.length)throw Error('Requires clean semib-01')
  return (await promisify(execFile)(process.execPath,['scripts/slides-wind-test.mjs'],{cwd,timeout:300000})).stdout
 })

 tool('open_local_draft','Open a CLI-built editable deck from content/slides/<slug>/out/deck.json. No browser or public write.',{slug:z.string().regex(/^[a-z0-9_-]{1,80}$/)},({slug})=>{
  const target=path.join(cwd,'content','slides',slug,'out','deck.json')
  const real=fs.realpathSync(target)
  const relative=path.relative(fs.realpathSync(cwd),real)
  if(relative.startsWith('..'+path.sep)||path.isAbsolute(relative)||!relative.startsWith(['content','slides',slug,'out'].join(path.sep)+path.sep)) throw Error('Local draft path is outside the lesson output')
  if(fs.statSync(real).size>12000000)throw Error('Draft exceeds 12 MB')
  const candidate=JSON.parse(fs.readFileSync(real,'utf8'))
  if(typeof candidate?.title!=='string'||!Array.isArray(candidate.pages)||candidate.pages.length<1||candidate.pages.length>150)throw Error('Invalid draft')
  const violations=audit(candidate)
  const tmp=path.join(cwd,'tmp')
  fs.mkdirSync(tmp,{recursive:true})
  const folder=fs.mkdtempSync(path.join(tmp,'slides-agent-'))
  fs.mkdirSync(path.join(folder,'out'))
  deck=candidate;dir=folder;source={local:true,slug};edits=[]
  return {title:deck.title,pages:deck.pages.length,issues:violations}
 })
 tool('attach_wind_lab','Attach the existing VEX IQ windmill engine to adjacent task/answer pages of a local draft. Does not publish.',{page:index,exercise:z.number().int().min(1).max(3)},({page,exercise})=>{
  if(!source.local)throw Error('Use open_local_draft; shared lessons are unchanged')
  deck=attachWindLab(deck,page,exercise)
  return {task:page,answer:page+1,exercise}
 })
 tool('save_private_draft','Create a new cloud draft in the signed-in account. Never overwrites or lists in the public catalog.',{},async()=>{
  if(!source.local)throw Error('Use open_local_draft before saving a private draft')
  const base=process.env.NEXT_PUBLIC_ROBOTICS_SUPABASE_URL
  const key=process.env.NEXT_PUBLIC_ROBOTICS_SUPABASE_PUBLISHABLE_KEY
  const token=process.env.SLIDE_STUDIO_ACCESS_TOKEN
  if(!base||!key||!token)throw Error('Configure the Supabase URL, publishable key and the signed-in user access token in the private MCP environment')
  const url=new URL(base)
  if(url.protocol!=='https:'||url.username||url.password)throw Error('The private draft endpoint must use HTTPS')
  const issues=audit(deck)
  if(issues.some(i=>deck.pages[i.page-1]?.lab && !deck.pages[i.page-1]?.items?.length))throw Error('Fix empty lab pages before saving')
  const id=randomUUID()
  const body=JSON.stringify({id,deck})
  if(Buffer.byteLength(body)>12000000)throw Error('Draft exceeds 12 MB')
  const response=await fetch(new URL('/rest/v1/robotics_slide_drafts',url),{
   method:'POST',headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json',Prefer:'return=minimal'},body,signal:AbortSignal.timeout(15000)
  })
  if(!response.ok)throw Error('Private draft save failed (HTTP '+response.status+')')
  return {id,hash:'#draft='+id,visibility:'private'}
 })

 tool('save_local_draft','Save an editable private deck.json in the isolated local draft directory.',{},()=>{
  if(!source.local)throw Error('Use open_local_draft before saving a local draft')
  const file=path.join(dir,'out','deck.json')
  fs.writeFileSync(file,JSON.stringify(deck))
  return {file}
 })
 return server
})
