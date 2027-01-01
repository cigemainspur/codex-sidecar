import {nativeRoles,builtin} from './task-types.mjs'
import {nativePolicy} from './compose.mjs'
import {execFileSync} from 'node:child_process'
import {realpathSync} from 'node:fs'
export function summary(db,snapshot,readOnly){
 return {version:2,types:[builtin(db.team),...db.taskTypes],revision:db.revision,readOnly,global:db.nativeEnabled,status:snapshot.status,
 projects:db.projects.map(p=>({id:p.projectId,dir:p.rootRealpath||p.dir,enabled:p.nativeEnabled,
 dirs:[p.rootRealpath||p.dir,...p.approvedWorktrees],
 taskType:p.taskType||{id:'builtin',version:1},
 roles:nativeRoles(db,p).map(r=>({id:r.roleId,color:r.color,icon:r.icon,desc:r.desc,name:r.name,prompt:r.prompt||'',reason:nativePolicy(db,p,r.roleId).reason})),
 bindings:p.bindings.filter(b=>!b.endAt&&b.owner==='native').map(b=>{
 const id=b.sessionKey.slice(6)
 return {id,role:b.roleId,cwd:b.cwd,owner:b.owner,enabled:b.enabled,receipt:(x=>x&&x.time>=b.effectiveAt?x:null)(snapshot.last(id))}
 })}))}
}
export function worktrees(p){
 try{return execFileSync('git',['-C',p.rootRealpath,'worktree','list','--porcelain','-z'],{encoding:'utf8',timeout:2500,stdio:['ignore','pipe','ignore']}).split('\0').filter(x=>x.startsWith('worktree ')).map(x=>x.slice(9)).filter(x=>{try{return realpathSync(x)===x&&x!==p.rootRealpath&&!p.approvedWorktrees.includes(x)}catch{return false}})}catch{return []}
}
