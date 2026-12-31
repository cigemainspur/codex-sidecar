import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {atomic} from './store.mjs'
import {nativePolicy} from './compose.mjs'
import {privatePath,digest} from '../plugins/teamdesk-role/reader.mjs'

export function snapshots(dataDir,db){
 const dir=path.join(dataDir,'.teamdesk-native'),file=path.join(dir,'snapshot.json')
 let status='已停用'
 function revoke(){
  if(fs.existsSync(dir)){
   privatePath(dir,true)
   if(fs.existsSync(file))fs.unlinkSync(file)
  }
  status='已停用'
 }
 function refresh(){
  try{
   if(db.nativeEnabled!==true)return revoke()
   fs.mkdirSync(dir,{mode:0o700,recursive:true})
   privatePath(dir,true)
   const rows=[]
   let skipped=0
   for(const p of db.projects)if(p.nativeEnabled===true)for(const b of p.bindings){
    if(b.endAt||b.enabled!==true||b.owner!=='native')continue
    const {reason,text}=nativePolicy(db,p,b.roleId)
    if(reason)skipped++
    else rows.push({id:b.sessionKey.slice(6),cwd:b.cwd,text,digest:digest(text)})
   }
   const data=JSON.stringify({enabled:true,host:os.hostname(),pid:process.pid,revision:db.revision,expires:Date.now()+30000,rows})
   if(Buffer.byteLength(data)>2097152)throw Error()
   atomic(file,data)
   status='已发布 '+rows.length+' 条 · 超限跳过 '+skipped+' 条 · 信任与模型行为待验证'
  }catch{
   try{revoke()}catch{}
   status='发布失败 · 旧快照最多保留 30 秒'
  }
 }
 function last(id){
  try{
   privatePath(dir,true)
   const name=path.join(dir,digest(id)+'.json')
   privatePath(name)
   const {revision,time,session}=JSON.parse(fs.readFileSync(name))
   if(session===digest(id)&&Number.isSafeInteger(revision)&&Number.isSafeInteger(time))return {revision,time}
  }catch{}
 }
 return {refresh,revoke,last,get status(){return status}}
}
