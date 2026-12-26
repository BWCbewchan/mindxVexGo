const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict')
const {fork}=require('node:child_process')
if(process.argv[2]==='worker'){
 const ts=require('typescript'),source=fs.readFileSync('app/studio/relay/route.ts','utf8')
 const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}})
 const api={}
 new Function('require','exports',outputText)(require,api)
 process.on('message',async data=>{
  const origin='http://localhost:3100'
  const res=await api.POST(new Request(origin+'/studio/relay',{method:'POST',headers:{origin,host:'localhost:3100','content-type':'application/json'},body:JSON.stringify(data)}))
  process.send({status:res.status,...await res.json()})
 })
}else{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mindx-relay-test-'))
 const start=()=>fork(__filename,['worker'],{env:{...process.env,NODE_ENV:'development',BRAIN_HUB_DATA_DIR:dir}})
 let worker=start()
 const send=data=>new Promise(resolve=>{worker.once('message',resolve);worker.send(data)})
 const restart=async()=>{await new Promise(resolve=>{worker.once('exit',resolve);worker.kill()});worker=start()}
 ;(async()=>{
 const {key,admin,status}=await send({action:'create'})
 assert.equal(status,200)
 const teacher={key,admin},student={key,client:'a'.repeat(48)}
 await send({...student,action:'pair'})
 const draft=i=>JSON.stringify({mode:'Blocks',platform:'GO',workspace:'<xml>'+i+'</xml>',rconfig:[]})
 for(let i=0;i<155;i++)assert.equal((await send({...student,action:'live',revision:i,draft:draft(i)})).revision,i+1)
 assert.equal((await send({...teacher,action:'grant'})).status,200)
 await restart()
 assert.equal((await send({...student,action:'access'})).allowed,false)
 assert.equal((await send({...student,action:'live',revision:0})).draft,draft(154))
 assert.equal((await send({...teacher,action:'history',after:150})).batch.length,5)
 assert.equal((await send({...teacher,action:'restore',revision:155,target:1})).revision,156)
 assert.equal((await send({...student,action:'live',revision:0})).draft,draft(0))
 await send({...teacher,action:'close'})
 await restart()
 assert.equal((await send({...teacher,action:'read'})).status,410)
 console.log('PASS two process restarts, 155 revisions, restore first, no motor permission, explicit end')
 })().finally(()=>{worker.kill();fs.rmdirSync(dir)})
}
