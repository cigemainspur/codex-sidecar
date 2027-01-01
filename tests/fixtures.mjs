import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {once} from 'node:events'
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
 async function listSessions(q){
  calls.push('thread/list')
  return {data:[{id:q.cursor?B:A,cwd:q.cwd,status:{type:q.cursor?'notLoaded':'idle'}},{id:'outside',cwd:'/unapproved'}],nextCursor:q.cursor?null:'next'}
 }
 const server=createService({dataDir,port:0,listSessions}).start()
 await once(server,'listening')
 const close=()=>server.listening?new Promise(resolve=>server.close(resolve)):Promise.resolve()
 t.after(close)
 const origin='http://127.0.0.1:'+server.address().port
 let revision=0,projectId
 async function api(op,value,j=2,extra={}){
  const res=await fetch(origin+'/panel',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({op,value,projectId,expectedRevision:revision,...extra})})
  const d=await res.json()
  if(d.error)throw Error(res.status+' '+d.error)
  revision=d.panel.revision
  projectId=d.panel.projects[0]?.id
  return {...d.panel,result:d.result}
 }
 return {api,calls,dataDir,close,origin}
}
