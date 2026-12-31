import fs from 'node:fs'
import {check} from '../policy.mjs'
export function approved(p,cwd){
 check([p.rootRealpath,...p.approvedWorktrees].includes(cwd)&&fs.realpathSync(cwd)===cwd,'目录未核准或已改变')
}
export async function catalog(p,list,{cwd=p.rootRealpath,cursor,archived=false}={}){
 approved(p,cwd)
 const page=await list({cwd,cursor,archived:archived===true,limit:100})
 return {nextCursor:page.nextCursor,data:page.data.filter(t=>t.cwd===cwd).map(t=>({
  id:t.id,cwd,name:t.name||t.preview?.slice(0,45)||t.id,
  state:({idle:'空闲',notLoaded:'未加载',active:'活动中'})[t.status?.type]||'未知'
 }))}
}
export async function all(p,list){
 const rows=[],seen=new Set()
 let cursor
 do{
  check(!seen.has(cursor),'目录游标重复')
  seen.add(cursor)
  const page=await catalog(p,list,{cursor})
  rows.push(...page.data)
  cursor=page.nextCursor
 }while(cursor)
 return rows
}
