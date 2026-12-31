import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {EventEmitter,once} from 'node:events'
import {PassThrough} from 'node:stream'
import {createService} from '../server.mjs'
import {defaults} from '../src/defaults.mjs'
export const A='00000000-0000-4000-8000-000000000001',B=A.slice(0,-1)+'2'
export const tmp=()=>fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'desk-fixture-')))
export function legacy(dir){
 const roles=defaults.map(([name,desc,prompt])=>({name,desc,prompt,log:[]}))
 Object.assign(roles[2],{id:A,prompt:'仅项目 QA',log:['历史消息'],events:[{text:'原始输出'}]})
 return [{dir,roles}]
}
export async function fixture(t,dataDir=tmp()){
 const calls=[]
 function runner(){
  const child=Object.assign(new EventEmitter(),{stdin:new PassThrough(),stdout:new PassThrough(),exitCode:null})
  const send=x=>child.stdout.write(JSON.stringify(x)+'\n')
  child.stdin.on('end',()=>{child.stdout.end();child.emit('close')})
  child.stdin.on('data',line=>{
   const {id,method,params:q}=JSON.parse(line)
   calls.push(method)
   if(!id)return
   const threadId=q.threadId||A
   const thread={id:threadId,status:{type:'idle'}}
   const data=[{id:q.cursor?B:A,cwd:q.cwd,status:{type:q.cursor?'notLoaded':'idle'}},{id:'outside',cwd:'/unapproved'}]
   send({id,result:method==='thread/list'?{data,nextCursor:q.cursor?null:'next'}:{thread,turn:{id:'test'}}})
   if(method==='turn/interrupt')send({method:'turn/completed',params:{threadId,turn:{id:'test',status:'interrupted'}}})
  })
  return child
 }
 const server=createService({dataDir,port:0,runner}).start()
 await once(server,'listening')
 const close=()=>server.listening?new Promise(resolve=>server.close(resolve)):Promise.resolve()
 t.after(close)
 const origin='http://127.0.0.1:'+server.address().port
 let revision=0
 async function api(op,value,j=2,extra={}){
  const res=await fetch(origin+'/api',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({op,value,i:0,j,mode:'测试',expectedRevision:revision,...extra})})
  const d=await res.json()
  if(d.error)throw Error(res.status+' '+d.error)
  revision=d.revision
  return d
 }
 return {api,calls,dataDir,close,origin}
}
