import {check} from '../policy.mjs'
import {roles} from './defaults.mjs'
import {randomUUID} from 'node:crypto'

function field(value,max,required=false){
 check(typeof value==='string'&&value.length<=max&&(!required||value.trim()),'模板字段缺失或过长')
 return value.trim()
}
export function parseType(v){
 check(v.format===1&&Array.isArray(v.roles)&&v.roles.length>=1&&v.roles.length<=40,'请选择 1–40 个角色的 Codex Sidecar v1 模板')
 const names=new Set(),ids=new Set()
 const list=v.roles.map(r=>{
  const name=field(r.name,40,true)
  check(!names.has(name)&&/^r-[a-f0-9-]{36}$/i.test(r.id)&&!ids.has(r.id),'角色名称或编号重复或无效')
  names.add(name);ids.add(r.id)
  check(['blue','green','orange','purple','pink','red','gray'].includes(r.color),'角色颜色无效')
  return {name,id:r.id,icon:field(r.icon,16),color:r.color,desc:field(r.desc,300),prompt:field(r.prompt,6000,true),
   limits:field(r.limits,2000),tools:field(r.tools,1000),experience:field(r.experience,2000)}
 })
 const type={format:1,name:field(v.name,48,true),guide:field(v.guide,3000),roles:list}
 check(JSON.stringify(type).length<85000,'模板过大，请缩短内容')
 return type
}
export function saveType(db,v){
 const type=parseType(v)
 const old=db.taskTypes.find(t=>t.id===v.id&&t.version===v.version)
 check(!v.id||old,'找不到原版本')
 check(type.name!=='项目研发'&&!db.taskTypes.some(t=>t.id!==old?.id&&t.name===type.name),'任务类型重名，请改名')
 const id=old?.id||randomUUID()
 const version=1+Math.max(0,...db.taskTypes.filter(t=>t.id===id).map(t=>t.version))
 const next={...type,id,version}
 db.taskTypes.push(next)
 return next
}
export function activeType(db,p){
 if(!p.taskType)return null
 const t=db.taskTypes.find(t=>t.id===p.taskType.id&&t.version===p.taskType.version)
 check(t,'项目任务类型版本丢失')
 return t
}
export function nativeRoles(db,p){
 const type=activeType(db,p)
 if(!type)return p.roles
 return type.roles.map(r=>({...r,roleId:r.id,prompt:p.extras?.[type.id]?.[r.id]||''}))
}
export function builtin(team){
 return {format:1,id:'builtin',version:1,name:'项目研发',guide:'',roles:roles.map((id,i)=>({
  id,name:['产品经理','开发','QA','运维','项目经理'][i],prompt:team.roles[i],icon:'',color:['orange','blue','green','purple','pink'][i],desc:'',limits:'',tools:'',experience:''
 }))}
}
