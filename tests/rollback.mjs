import fs from 'node:fs'
import {once} from 'node:events'
import {spawn} from 'node:child_process'
import net from 'node:net'
import assert from 'node:assert/strict'
import {legacy,tmp} from './fixtures.mjs'
import {migrate} from '../src/store.mjs'
const dir=tmp(),raw=legacy(tmp()),file=dir+'/projects.json'
for(const name of ['server.mjs','policy.mjs','templates.json','client.js','index.html'])
 fs.copyFileSync(new URL('../.rollback/'+name,import.meta.url),dir+'/'+name)
fs.writeFileSync(file,JSON.stringify(raw),{mode:0o600})
const {backup}=migrate(dir,true)
fs.renameSync(file,file+'.new')
fs.copyFileSync(backup,file)
const socket=net.createServer().listen(0,'127.0.0.1')
await once(socket,'listening')
const port=socket.address().port,origin='http://127.0.0.1:'+port
await new Promise(resolve=>socket.close(resolve))
const child=spawn(process.execPath,['server.mjs'],{cwd:dir,env:{PORT:String(port)},timeout:8000})
try{
 await once(child.stdout,'data',{signal:AbortSignal.timeout(4000)})
 const res=await fetch(origin+'/api',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:'{"op":"state"}'})
 const state=await res.json()
 assert.deepEqual(state.projects[0].roles[2],raw[0].roles[2])
 console.log('旧版临时副本启动并读取恢复后的 QA 绑定、覆盖、日志与事件通过')
}finally{child.kill()}
