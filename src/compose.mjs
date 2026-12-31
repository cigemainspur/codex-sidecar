import {activeType} from './task-types.mjs'
import {roles} from './defaults.mjs'
export function rules(team,p,j){
 const notes=(items,scope)=>items.filter(l=>l.j===j&&l.status==='生效'&&l.scope===scope).map(l=>'经验 · '+l.rule)
 const f=p.flags
 return [
  team.common,
  [team.roles[j],...notes(team.lessons,'通用')].join('\n'),
  [p.dir,p.rules,p.roles[j].prompt,...Object.entries(p.config).filter(([,v])=>v).map(([k,v])=>k+' = '+v),
   ...notes(p.lessons,'项目'),f.existing&&'核实已有实现与权限入口。',f.related&&'排查同类路径。',
   f.split&&'模拟、集成、真机各自标记通过、失败、未执行或阻塞。'].filter(Boolean).join('\n')
 ]
}
export function nativePolicy(db,p,roleId){
 const j=roles.indexOf(roleId)
 const type=activeType(db,p)
 const role=type?.roles.find(r=>r.id===roleId)
 if(type&&!role||!type&&j<0)throw Error('当前任务类型中找不到该角色')
 const layers=role?[db.team.common,
  [type.guide,'你的当前角色是'+role.name,role.desc,role.prompt,role.limits&&'约束：'+role.limits,role.tools&&'工具使用约定（不授予权限）：'+role.tools,role.experience&&'经验沉淀：'+role.experience].filter(Boolean).join('\n'),
  [p.dir,p.rules,p.extras?.[type.id]?.[roleId]].filter(Boolean).join('\n')]:rules(db.team,p,j)
 const text=['Codex Sidecar · '+roleId+' · v'+db.revision+' · 本轮有效，替代历史岗位约定。不得自行扩大授权、推送、发布或访问生产。',...layers].join('\n\n')
 return {layers,text,revision:db.revision,reason:Buffer.byteLength(text)>8000?'规则超限，未注入':''}
}
