import {desktop,listRoots,livePage,ensureProject} from './src/desktop.mjs'
import {nativeRoles,activeType,saveType} from './src/task-types.mjs'
import {summary,worktrees} from './src/panel.mjs'
import {check} from './policy.mjs'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {defaults} from './src/defaults.mjs'
import {normalize,lock,atomic,bind,archive,current} from './src/store.mjs'
import {catalog} from './src/catalog.mjs'
import {nativePolicy} from './src/compose.mjs'
import {snapshots} from './src/snapshot.mjs'
const root=path.dirname(fileURLToPath(import.meta.url))
export function createService({dataDir=root,port=4328,listSessions}={}){
dataDir=fs.realpathSync(dataDir)
const file=path.join(dataDir,'projects.json')
const raw=fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):{schemaVersion:1,projects:[]}
const {db,conflicts}=normalize(raw)
const {projects}=db
const readOnly=conflicts.join('、')||(!raw.schemaVersion?'旧库只读，请先核对迁移报告':'')
const snapshot=snapshots(dataDir,db)
let unlock,heartbeat
const creating=new Map()
function save(){
 check(!readOnly&&unlock,'只读')
 db.revision++
 atomic(file,JSON.stringify(db))
 snapshot.refresh()
}
function add(dir){
 check(path.isAbsolute(dir),'请输入绝对路径')
 dir=fs.realpathSync(dir)
 check(fs.statSync(dir).isDirectory(),'请选择目录')
 if(!projects.some(p=>p.rootRealpath===dir)){
  check(!projects.some(p=>p.approvedWorktrees.includes(dir)),'已有项目核准此目录')
  const roles=defaults.map(([name,desc,prompt])=>({name,desc,prompt,log:[]}))
  projects.push(normalize([{dir,roles}]).db.projects[0])
  save()
 }
 return projects.findIndex(p=>p.rootRealpath===dir)
}
const panelOps=new Set(['panel','open','desktopProjects','addDesktopProject','saveType','applyType','effectivePolicy','trees','panelPrompt','panelEnable','nativeSwitch','catalog','approveWorktree','assign','unassign'])
const server=http.createServer(async(req,res)=>{
 const host='127.0.0.1:'+server.address().port
 try{
 if(req.headers.host!==host)throw Error('Host')
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Frame-Options','DENY')
 if(req.url==='/health'&&req.method==='GET'){res.writeHead(204);return res.end()}
 if(req.url!=='/panel'){res.writeHead(404);return res.end()}
 if(req.method!=='POST'){res.writeHead(405,{Allow:'POST'});return res.end()}
 res.setHeader('Content-Type','application/json; charset=utf-8')
 if(req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json'){res.writeHead(403);return res.end()}
 let raw='';req.setEncoding('utf8');for await(let c of req){raw+=c;if(raw.length>100000)throw Error('内容过长')}
 const {op,projectId,value:v,expectedRevision}=JSON.parse(raw)
 if(!panelOps.has(op)){res.statusCode=400;throw Error('无效请求')}
 const p=projects.find(x=>x.projectId===projectId)
 let result
 const entry=action=>{p.audit.push({action,time:Date.now()});save()}
 const idle=()=>check(!p.deploying&&!p.roles.some(s=>s.busy),'请等待当前任务结束')
 if(readOnly&&!['panel','desktopProjects','trees','catalog','effectivePolicy'].includes(op))throw Error(readOnly)
 const list=query=>listSessions?listSessions(query):desktop(call=>livePage(call,p.rootRealpath,query))
 if(op==='open')result=add(v)
 function fresh(){
  if(db.revision!==expectedRevision){res.statusCode=409;throw Error('数据已改变，请刷新')}
 }
 const linked=id=>projects.some(q=>current(q,id))
 if(op==='desktopProjects')result=await desktop(listRoots)
 if(op==='addDesktopProject'){
  check(v.confirm===true&&path.isAbsolute(v.dir),'请选择要添加到 Codex 的文件夹')
  const dir=fs.realpathSync(v.dir)
  check(fs.statSync(dir).isDirectory()&&dir===v.dir&&path.basename(dir),'目录无效或已改变')
  check(!projects.some(q=>q.approvedWorktrees.includes(dir)),'目录已关联到其他项目')
  if(!creating.has(dir))creating.set(dir,desktop(call=>ensureProject(call,dir,path.basename(dir))).finally(()=>creating.delete(dir)))
  await creating.get(dir)
  result=add(dir)
 }
 if(op==='saveType'){
  fresh()
  const next=saveType(db,v)
  try{save()}catch(err){db.taskTypes.pop();throw err}
  result={id:next.id,version:next.version}
 }
 if(op==='applyType'){
  fresh();idle();check(v.confirm===true,'请确认切换任务类型')
  const next=v.id==='builtin'?null:{id:v.id,version:v.version}
  const candidate={...p,taskType:next}
  const available=nativeRoles(db,candidate)
  check(!available.some(r=>nativePolicy(db,candidate,r.roleId).reason),'规则超过 8000 字节，请缩短模板或项目补充')
  const removed=p.bindings.filter(b=>!b.endAt&&b.owner==='native'&&
   (p.taskType?.id!==next?.id||!available.some(r=>r.roleId===b.roleId)))
  for(const b of removed){
   const slot=p.roles.find(r=>r.id===b.sessionKey.slice(6))
   if(slot)archive(p,slot)
   else b.endAt=Date.now()
  }
  p.taskType=next
  entry('切换任务类型 · '+(activeType(db,p)?.name||'项目研发'))
 }
 if(op==='effectivePolicy'){
  result=nativePolicy(db,p,v.roleId)
  if(v.id)result.receipt=snapshot.last(v.id)
 }
 if(op==='trees')result=worktrees(p)
 if(op==='panelPrompt'){
  fresh();idle();check(nativeRoles(db,p).some(r=>r.roleId===v.roleId)&&typeof v.text==='string','参数错误')
  const target=nativeRoles(db,p).find(t=>t.roleId===v.roleId),old=target.prompt
  const set=text=>{
   if(!p.taskType)target.prompt=text
   else{p.extras??={};p.extras[p.taskType.id]??={};p.extras[p.taskType.id][v.roleId]=text}
  }
  set(v.text)
  if(nativePolicy(db,p,v.roleId).reason){set(old);throw Error('规则超过 8000 字节')}
  entry('原生角色补充 · '+target.name)
 }
 if(op==='panelEnable'){
  fresh();check(v.confirm===true&&typeof v.enabled==='boolean','请确认项目开关')
  if(v.enabled&&!db.nativeEnabled){
   check(!projects.some(q=>q!==p&&q.nativeEnabled),'全局暂停影响多个项目，请先在设置复核')
   db.nativeEnabled=true
  }
  p.nativeEnabled=v.enabled;entry('面板注入 · '+(v.enabled?'开':'关'))
 }
 if(op==='nativeSwitch'){
  fresh()
  check(v.confirm===true&&typeof v.enabled==='boolean'&&['global','project'].includes(v.scope),'请确认注入范围')
  const target=v.scope==='global'?db:p
  target.nativeEnabled=v.enabled
  entry('原生注入 · '+v.scope+' · '+(v.enabled?'开启':'停用'))
 }
 if(op==='catalog')result=await catalog(p,list,v)
 if(op==='approveWorktree'){
  fresh()
  check(v.confirm===true&&path.isAbsolute(v.cwd)&&fs.realpathSync(v.cwd)===v.cwd&&fs.statSync(v.cwd).isDirectory(),'请确认规范目录')
  check(!projects.some(q=>[q.rootRealpath,...q.approvedWorktrees].includes(v.cwd)),'目录已归属项目')
  p.approvedWorktrees.push(v.cwd);entry('核准工区 '+v.cwd)
 }
 if(op==='assign'||op==='unassign'){
  fresh()
  const {id,roleId,cwd}=v
  check(typeof id==='string'&&id&&v.confirm===true,'请确认绑定变更')
  if(op==='assign'){
   check(nativeRoles(db,p).some(r=>r.roleId===roleId)&&cwd,'请选择角色与目录')
   const page=await catalog(p,list,v)
   fresh()
   check(page.data.some(t=>t.id===id),'会话不在核准目录')
  }
  idle()
  const old=current(p,id)
  check(!linked(id)||old,'会话已归属其他项目')
  if(op==='unassign')check(old,'未绑定')
  const slot=p.roles.find(s=>s.id===id)
  if(slot)archive(p,slot)
  bind(p,id,op==='assign'?roleId:null,'native',cwd)
  entry(op+' · '+id)
 }
 res.end(JSON.stringify({panel:summary(db,snapshot,readOnly),result}))
 }catch(e){res.end(JSON.stringify({error:e.message}))}
})
server.on('listening',()=>{
 if(unlock){
  snapshot.refresh()
  heartbeat=setInterval(()=>{if(db.nativeEnabled)snapshot.refresh()},10000)
 }
})
server.on('close',()=>{
 clearInterval(heartbeat)
 if(unlock){
  try{snapshot.revoke()}catch{}
  unlock();unlock=null
 }
})
server.on('error',()=>{unlock?.();unlock=null})
server.start=()=>{
 if(!readOnly){
  unlock=lock(dataDir)
  try{
   if(fs.existsSync(file))check(JSON.stringify(JSON.parse(fs.readFileSync(file)))===JSON.stringify(raw),'数据已改变，请重新启动')
  }catch(e){unlock();unlock=null;throw e}
 }
 return server.listen(port,'127.0.0.1')
}
return server
}
if(process.argv[1]&&fs.realpathSync(process.argv[1])===fileURLToPath(import.meta.url)){
 const server=createService({port:Number(process.env.PORT||4328),dataDir:process.env.CODEX_SIDECAR_DATA_DIR||process.env.TEAMDESK_DATA_DIR||root}).start()
 server.on('listening',()=>console.log('http://127.0.0.1:'+server.address().port))
 for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>{server.close()})
}
