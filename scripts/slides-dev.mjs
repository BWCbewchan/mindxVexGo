// Start the optional local model only on workstations with the verified weights installed.
import {existsSync} from 'node:fs'
import path from 'node:path'
import {spawn} from 'node:child_process'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const home=process.env.SLIDE_AI_HOME||(process.env.LOCALAPPDATA&&path.join(process.env.LOCALAPPDATA,'MindXSlideAI'))
const start=(file,...args)=>spawn(process.execPath,[file,...args],{stdio:'inherit',windowsHide:true})
const web=start(require.resolve('next/dist/bin/next'),'dev','--hostname','0.0.0.0','--port','3100',...process.argv.slice(2))
const ai=home&&existsSync(path.join(home,'qwen.gguf'))&&existsSync(path.join(home,'node_modules/node-llama-cpp'))?start('scripts/slides-ai.mjs'):null
web.on('exit',code=>{ai?.kill();process.exitCode=code??0})
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{ai?.kill();web.kill()})
