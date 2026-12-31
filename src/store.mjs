import {nativeRoles,parseType} from './task-types.mjs'
import fs from 'node:fs'
import path from 'node:path'
import {randomUUID} from 'node:crypto'
import {seed,setup,check} from '../policy.mjs'
import {defaults} from './defaults.mjs'

export {roles} from './defaults.mjs'
import {roles} from './defaults.mjs'
export const key=id=>'local:'+id
export const current=(p,id)=>p.bindings.find(b=>b.sessionKey===key(id)&&!b.endAt)
export function bind(p,id,roleId,owner,cwd=p.rootRealpath,enabled=true){
 const old=current(p,id),now=Date.now()
 if(old)old.endAt=now
 if(roleId)p.bindings.push({sessionKey:key(id),roleId,owner,cwd,enabled,effectiveAt:now,revision:p.bindings.length+1})
}
export function archive(p,r){
 if(r.id||r.log.length||r.events?.length)p.history.push({sessionKey:r.id?key(r.id):null,roleId:r.roleId,log:r.log,events:r.events||[],time:Date.now()})
 if(r.id)bind(p,r.id)
 Object.assign(r,{id:'',log:[],events:[],phase:'',released:null,desktop:false})
}
export function normalize(input){
 const raw=structuredClone(input)
 check(raw.schemaVersion===undefined||raw.schemaVersion===1,'未知数据版本')
 const legacy=!raw.schemaVersion
 const db=Array.isArray(raw)?{projects:raw}:raw
 db.team??={common:seed.common,roles:[...seed.roles],lessons:[]}
 db.team.lessons??=[]
 db.team.roles= db.team.roles.concat(seed.roles.slice(db.team.roles.length))
 db.schemaVersion=1
 db.taskTypes??=[]
 for(const t of db.taskTypes)parseType(t)
 db.revision??=0
 check(Number.isSafeInteger(db.revision)&&db.revision>=0,'版本异常')
 if(legacy)db.nativeEnabled=false
 db.nativeEnabled??=false
 const conflicts=[],ids=new Set(),dirs=new Set(),projects=new Set()
 function unique(set,value,label){
  if(set.has(value))conflicts.push(label)
  set.add(value)
 }
 function lessons(list){
  for(const l of list){
   check(roles[l.j]&&(!l.roleId||l.roleId===roles[l.j]),'经验角色异常')
   l.roleId=roles[l.j]
  }
 }
 lessons(db.team.lessons)
 for(const p of db.projects){
  check(path.isAbsolute(p.dir)&&[4,5].includes(p.roles.length),'项目结构异常')
  setup(p,defaults)
  p.projectId??=randomUUID()
  unique(projects,p.projectId,'项目 ID 重复')
  try{
   const root=fs.realpathSync(p.dir)
   check(fs.statSync(root).isDirectory()&&(!p.rootRealpath||p.rootRealpath===root),'目录改变')
   p.rootRealpath=root
   unique(dirs,root,'目录冲突')
  }catch{conflicts.push('目录不可用或已改变')}
  p.approvedWorktrees??=[]
  for(const dir of p.approvedWorktrees)unique(dirs,dir,'工区冲突')
  p.bindings??=[]
  p.history??=[]
  if(legacy)p.nativeEnabled=false
  p.nativeEnabled??=false
  if(p.deploying)conflicts.push('发布状态待核实')
  lessons(p.lessons)
  for(const [j,r] of p.roles.entries()){
   r.log??=[]
   r.roleId??=roles[j]
   check(r.roleId===roles[j],'岗位顺序异常')
   if(r.busy||r.stopping||r.releasing)conflicts.push('任务或交接状态待核实')
   if(legacy&&r.id){
    if(current(p,r.id))conflicts.push('会话重复')
    else bind(p,r.id,r.roleId,r.desktop?'native':'web',p.rootRealpath,false)
   }
  }
  for(const b of p.bindings)if(!b.endAt){
   unique(ids,b.sessionKey,'会话重复')
   check((b.owner==='web'?roles.includes(b.roleId):nativeRoles(db,p).some(r=>r.roleId===b.roleId))&&['native','web'].includes(b.owner)&&[p.rootRealpath,...p.approvedWorktrees].includes(b.cwd),'绑定异常')
  }
  if(!legacy)for(const r of p.roles)if(r.id){
   const b=current(p,r.id)
   check(b?.roleId===r.roleId&&b.owner===(r.desktop?'native':'web'),'执行端冲突')
  }
 }
 return {db,conflicts}
}
export function atomic(file,data,beforeRename){
 const tmp=file+'.'+randomUUID()+'.tmp'
 const fd=fs.openSync(tmp,'wx',0o600)
 try{fs.writeFileSync(fd,data);fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
 beforeRename?.()
 fs.renameSync(tmp,file)
}
export function lock(dir){
 const file=path.join(dir,'projects.json.lock')
 fs.writeFileSync(file,String(process.pid),{flag:'wx',mode:0o600})
 return ()=>fs.unlinkSync(file)
}
export function migrate(dir,apply=false,beforeRename){
 const file=path.join(dir,'projects.json'),unlock=apply?lock(dir):null
 try{
 const bytes=fs.readFileSync(file),raw=JSON.parse(bytes)
 const {db,conflicts}=normalize(raw)
 const report={projects:db.projects.length,bindings:db.projects.flatMap(p=>p.bindings).length,conflicts,changed:false}
 if(apply&&!raw.schemaVersion&&!conflicts.length){
  const backup=path.join(dir,'.teamdesk-backups')
  fs.mkdirSync(backup,{recursive:true,mode:0o700})
  check(fs.realpathSync(backup)===backup&&!(fs.statSync(backup).mode&0o077),'备份目录权限异常')
  report.backup=path.join(backup,randomUUID()+'.json')
  atomic(report.backup,bytes)
  check(fs.readFileSync(file).equals(bytes),'旧库已改变')
  atomic(file,JSON.stringify(db),beforeRename)
  report.changed=true
 }
 return report
 }finally{unlock?.()}
}
