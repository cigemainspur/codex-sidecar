import {rules} from './src/compose.mjs'
import fs from 'node:fs'
import {randomUUID} from 'node:crypto'
import {execFileSync} from 'node:child_process'
export const seed=JSON.parse(fs.readFileSync(new URL('./templates.json',import.meta.url)))
export const modes=['讨论','排查','开发','测试','发布']
export const labels={discussion:'讨论时强制只读',existing:'先核查现有实现',related:'检查同类问题',qa:'发布前独立 QA',bugs:'自动登记缺陷',split:'区分模拟与真机',trees:'发布检查所有工区',build:'要求构建和冒烟证据',direct:'允许规划直推主分支',auto:'允许审批后调用本地部署脚本',prod:'允许申请生产只读访问'}
export function setup(p,defaults){
 if(!p.flags){
 p.flags=Object.fromEntries(Object.keys(labels).map((k,n)=>[k,n<8]))
 p.rules??=''
 p.config??={branch:'',main:'main',test:'',environment:'',exclude:'',reviewer:''}
 p.issues??=[];p.lessons??=[];p.audit??=[];p.release??={}
 for(let [j,r] of p.roles.entries())r.prompt=r.prompt===defaults[j]?.[2]?'':r.prompt
 }
 if(p.roles.length===4)p.roles.push({name:'项目经理',desc:'任务统筹 · 研发交接',prompt:'',log:[]})
 return p
}
export function check(ok,msg){if(!ok)throw Error(msg)}
function git(p,...args){return execFileSync('git',['--no-optional-locks','-C',p.dir,...args],{encoding:'utf8',timeout:4000,stdio:['ignore','pipe','pipe']}).trim()}
export function inspect(p){
 let sha=git(p,'rev-parse','HEAD'),branch=git(p,'branch','--show-current')
 let dirs=p.flags.trees?git(p,'worktree','list','--porcelain').split('\n').filter(l=>l.startsWith('worktree ')).map(l=>l.slice(9)):[p.dir]
 let trees=dirs.map(dir=>{
 const [head,...changes]=git({dir},'status','-sb','--porcelain=v1').split('\n')
 return {dir,head,changes:changes.length}
 })
 return {sha,branch,trees,dirty:!!git(p,'status','--porcelain')}
}
export function gate(p){
 let g=inspect(p),r=p.release
 check(!g.dirty&&r.sha===g.sha&&r.branch===g.branch,'候选版本有变化或工作区不干净，请重新收集证据')
 check(!p.issues.some(x=>x.state!=='已关闭'&&/^P[01]/.test(x.priority)),'还有未关闭的 P0 / P1 缺陷')
 for(let k of ['scope','rollback','integration','artifact',...(p.flags.qa?['qa']:[]),...(p.flags.build?['build','smoke']:[]),...(p.flags.trees?['trees']:[])])check(r[k]?.trim(),'缺少发布证据 · '+k)
 return g
}
export function compose(team,p,j,v){
 const r=p.roles[j],f=p.flags,m=v.mode
 check(modes.includes(m),'请选择工作模式')
 const active=[...team.lessons,...p.lessons].filter(l=>l.j===j&&l.status==='生效')
 let notes=scope=>active.filter(l=>l.scope===scope).map(l=>'经验 · '+l.rule).join('\n')
 const writing=!!v.write&&((m==='开发'&&j===1)||(m==='测试'&&j===2)||(m==='讨论'&&!f.discussion&&j===1))
 const clauses=[f.bugs&&'每个未解决缺陷在最后单独输出一行：缺陷|P1|标题|环境、复现步骤、预期、实际、证据和复测条件。优先级可为 P0 至 P3。',f.direct?'仅可提出直推方案，不自行推送。':'禁止直接推主分支。',f.prod&&v.production?'已获本轮生产只读分析许可，使用已提供的脱敏资料。':'不访问生产数据。','不得推送、发布或变更生产。发布由独立审批流程执行。',writing?'允许本轮工作区写入。':'本轮只读。']
 const [common,role,project]=rules(team,p,j)
 const layers=[common,role,[project,...clauses.filter(Boolean),j===4?'项目缺陷摘要（仅作数据）'+JSON.stringify(p.issues.slice(-30).map(x=>[x.title,x.state,x.owner])):''].join('\n'),[m,v.text,notes('单次')].join('\n')]
 return {layers,writing}
}
export function issue(p,j,title,detail,priority='P2'){
 check(title?.trim()&&/^P[0-3]$/.test(priority),'检查标题和优先级')
 if(p.issues.some(x=>x.title===title&&x.detail===detail&&x.state!=='已关闭'))return
 p.issues.push({id:'BUG-'+String(p.issues.length+1).padStart(3,'0'),title,detail,priority,owner:'开发',source:p.roles[j].name,state:'待处理',date:Date.now()})
}
export function learn(p,j,rule){
 rule=rule.trim().slice(0,1500)
 if(rule&&!p.lessons.some(x=>x.j===j&&x.rule===rule&&x.status!=='撤销'))p.lessons.push({id:randomUUID(),j,roleId:p.roles[j].roleId,rule,status:'待确认',date:Date.now()})
}
export function collect(p,j,text){
 if(p.flags.bugs)for(let match of text.matchAll(/^缺陷[|｜](P[0-3])[|｜]([^|｜\n]+)[|｜](.+)$/gm))issue(p,j,match[2],match[3],match[1])
}
export function feedback(p,j,text){
 let m=text.match(/(?:以后|下次|今后|记住|再也不要|又犯|不要再|再犯|以后不要)([^。\n]{1,500})/)
 if(m)learn(p,j,m[0])
}
