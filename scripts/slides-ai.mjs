import {createServer} from 'node:http'
import {createHash} from 'node:crypto'
import {createReadStream} from 'node:fs'
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import path from 'node:path'
const home=process.env.SLIDE_AI_HOME||path.join(process.env.LOCALAPPDATA,'MindXSlideAI')
const modelPath=path.join(home,'qwen.gguf')
const hash=createHash('sha256')
for await(const chunk of createReadStream(modelPath))hash.update(chunk)
if(hash.digest('hex')!=='6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e')throw Error('Invalid Qwen model')
const lib=createRequire(path.join(home,'package.json')).resolve('node-llama-cpp')
const {getLlama,LlamaChatSession}=await import(pathToFileURL(lib).href)
const llama=await getLlama({gpu:false})
const model=await llama.loadModel({modelPath})
const context=await model.createContext({contextSize:3072,threads:5})
const grammar=await llama.createGrammarForJsonSchema({type:'object',properties:{
 action:{enum:['edit','answer','add','check']},item:{type:'integer'},text:{type:'string'}
}})
let busy=false
createServer(async(req,res)=>{
 const finish=(code,data)=>{res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(data))}
 if(req.method!=='POST'||req.url!=='/plan'||req.headers.origin||req.headers.host!=='127.0.0.1:3198'||req.headers['content-type']!=='application/json')return finish(403,{})
 if(busy)return finish(429,{})
 busy=true
 let session
 try{
  let raw=''
  for await(const chunk of req){raw+=chunk;if(raw.length>16000)throw Error()}
  const {request,outline,history,style}=JSON.parse(raw)
  session=new LlamaChatSession({contextSequence:context.getSequence(),systemPrompt:'Bạn là trợ lý biên tập slide Robotics bằng tiếng Việt. Chỉ dùng thông tin đã cho. Để thay chữ dùng action edit, item là số thứ tự chính xác, text là nội dung mới. Để thêm chữ dùng add. Để trả lời câu hỏi dùng answer và text là câu trả lời ngắn. Không thay thông số kỹ thuật.'})
  const reply=await session.prompt('Trang hiện tại: '+String(outline).slice(0,1800)+'\nLịch sử: '+String(history).slice(-350)+' Phong cách: '+String(style||'').slice(0,120)+'\nYêu cầu: '+String(request).slice(0,600),{grammar,maxTokens:240,temperature:0,signal:AbortSignal.timeout(80000)})
  finish(200,JSON.parse(reply))
 }catch(e){console.error(e.message);finish(500,{})}
 finally{session?.dispose({disposeSequence:true});busy=false}
}).listen(3198,'127.0.0.1',()=>console.log('Slide AI ready'))
