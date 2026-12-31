import {desktop,listRoots,livePage,ensureProject} from './src/desktop.mjs'
import {nativeRoles,activeType,saveType} from './src/task-types.mjs'
import {summary,worktrees} from './src/panel.mjs'
import {seed,setup,labels,modes,compose,collect,feedback,check,learn,issue,inspect,gate} from './policy.mjs'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {fileURLToPath} from 'node:url'
import {defaults} from './src/defaults.mjs'
import {normalize,lock,atomic,bind,archive,current,key,roles} from './src/store.mjs'
import {catalog,all,approved} from './src/catalog.mjs'
import {nativePolicy} from './src/compose.mjs'
import {snapshots} from './src/snapshot.mjs'
const root=path.dirname(fileURLToPath(import.meta.url))
export function createService({dataDir=root,port=4328,runner=spawn}={}){
dataDir=fs.realpathSync(dataDir)
const file=path.join(dataDir,'projects.json'),actions=path.join(dataDir,'actions.json')
const raw=fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):{schemaVersion:1,projects:[]}
const {db,conflicts}=normalize(raw)
const {team,projects}=db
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
function add(dir,create){
 check(path.isAbsolute(dir),'请输入绝对路径')
 if(create)fs.mkdirSync(dir)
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
const live=new Map(), clients=new Set(), running=new Set()
let timer
function publish(){
 if(timer)return
 timer=setTimeout(()=>{timer=null;for(const c of clients)c.write('data: update\n\n')},200)
}
function redact(v){return String(v??'').replace(/\x1b\[[0-9;]*m/g,'').replace(/(bearer\s+|(?:password|token|secret|api[_-]?key)\s*[:=]\s*)[^\s,]+/ig,'$1***').replace(/sk-[\w-]{16,}/g,'***')}
function event(r,type,text,key='',append=false){
 let rows=r.events??=[]
 let row=key&&rows.find(x=>x.key===key)
 if(!row){row={type,key,time:Date.now(),text:''};rows.push(row)}
 row.text=redact((append?row.text:'')+text).slice(-5000)
 if(rows.length>100)rows.shift()
 while(rows.length>1&&rows.reduce((n,x)=>n+x.text.length,0)>48000)rows.shift()
 publish()
}
function observe(r,m,v){
 let x=v.item,k=v.itemId
 if(m==='item/agentMessage/delta')event(r,'消息',v.delta,k,true)
 if(m==='item/commandExecution/outputDelta')event(r,'输出',v.delta,'out'+k,true)
 if(m==='turn/plan/updated')event(r,'计划',v.plan.map(t=>({completed:'✓',inProgress:'▶',pending:'○'}[t.status]+' '+t.step)).join('\n'),'plan')
 if(!x||!['item/started','item/completed'].includes(m))return
 const end=m==='item/completed'
 if(x.type==='agentMessage'&&end)event(r,'消息',x.text,x.id)
 if(x.type==='commandExecution'){
 event(r,'命令',x.command,'cmd'+x.id)
 if(end){if(x.aggregatedOutput)event(r,'输出',x.aggregatedOutput,'out'+x.id);event(r,'结果','退出码 '+(x.exitCode??x.status)+' · '+(x.durationMs??'—')+' ms')}
 }
 if(x.type==='fileChange')event(r,'文件',(end?x.status:'修改中')+' · '+x.changes.map(c=>c.path).join(', '),x.id)
 if(['mcpToolCall','dynamicToolCall','webSearch','collabAgentToolCall','imageGeneration','viewImage'].includes(x.type))event(r,'工具',(end?'结束':'开始')+' · '+[x.server,x.tool||x.type,x.query].filter(Boolean).join(' '))
}
async function codex(p,r,task,write,instructions,query){
 const child=runner('codex',['app-server'],{cwd:p.dir,stdio:['pipe','pipe','ignore']})
 const closed=new Promise(resolve=>child.once('close',resolve))
 let id=0,wait=new Map(),finish,fail,answer='',turn,attached=false
 const done=new Promise((a,b)=>{finish=a;fail=b});done.catch(()=>{})
 function stop(){for(let [,v] of wait)v.reject(Error('服务断开'));fail(Error('服务断开'))}
 child.on('error',stop);child.on('exit',stop);child.stdin.on('error',stop)
 const send=o=>child.stdin.write(JSON.stringify(o)+'\n')
 function call(method,params,ms=30000){return new Promise((resolve,reject)=>{
 const n=++id,t=setTimeout(()=>{wait.delete(n);reject(Error(method+' 超时'))},ms)
 wait.set(n,{resolve:v=>{clearTimeout(t);resolve(v)},reject:e=>{clearTimeout(t);reject(e)}});send({id:n,method,params})})}
 async function interrupt(){
 if(r.stopping)return
 r.stopping=true;event(r,'状态','已请求停止，等待 Codex 确认')
 if(!turn)return
 try{await call('turn/interrupt',{threadId:r.id,turnId:turn},8000)}
 catch(e){r.stopping=false;event(r,'状态','停止未确认，可重试 · '+e.message)}
 }
 if(task)live.set(r,interrupt)
 createInterface({input:child.stdout}).on('line',line=>{
 let a;try{a=JSON.parse(line)}catch{return}
 if(a.method&&a.id!=null){if(task)event(r,'权限','未授权 · '+a.method);return send({id:a.id,error:{code:-32601,message:'不支持交互授权'}})}
 let w=wait.get(a.id);if(w){wait.delete(a.id);return a.error?w.reject(Error(a.error.message)):w.resolve(a.result)}
 let v=a.params
 if(!task||!attached||!v||v.threadId!==r.id)return
 if(turn&&(v.turnId||v.turn?.id)&&turn!==(v.turnId||v.turn.id))return
 observe(r,a.method,v)
 if(a.method==='item/completed'&&v.item.type==='agentMessage')answer=v.item.text
 if(a.method==='turn/completed'){
 let status=v.turn.status
 if(status==='interrupted'){r.phase='已停止';finish('任务已停止，已完成的操作未撤销。')}
 else if(status==='completed'){r.phase='已完成';finish(answer||'执行完成')}
 else fail(Error(v.turn.error?.message||status))
 }
 })
 try{
 await call('initialize',{clientInfo:{name:'codex_sidecar',version:'2'},capabilities:{experimentalApi:true}});send({method:'initialized'})
 if(!task)return await call('thread/list',query)
 const opts={cwd:p.dir,developerInstructions:instructions,approvalPolicy:'never',sandbox:write?'workspace-write':'read-only'}
 const x=r.id?await call('thread/resume',{...opts,threadId:r.id,excludeTurns:true}):await call('thread/start',opts)
 if(x.thread.status.type!=='idle')throw Error('会话未空闲')
 if(!r.id)bind(p,x.thread.id,r.roleId,'web')
 r.id=x.thread.id;attached=true;r.phase='执行中';save();event(r,'状态','工作台已连接 · '+(write?'允许项目写入':'只读'))
 if(r.stopping){r.phase='已停止';return '已取消，未派发任务'}
 const started=await call('turn/start',{threadId:r.id,input:[{type:'text',text:task}],approvalPolicy:'never',sandboxPolicy:write?{type:'workspaceWrite',writableRoots:[p.dir],networkAccess:false}:{type:'readOnly',networkAccess:false}})
 turn=started.turn.id
 for(let l of p.lessons)if(l.scope==='单次'&&l.status==='生效'&&l.j===p.roles.indexOf(r))l.status='已使用'
 save()
 if(r.stopping){r.stopping=false;await interrupt()}
 return await done
 }finally{
 if(task){live.delete(r);r.releasing=true;event(r,'状态','正在断开工作台连接')}
 if(attached&&child.exitCode===null&&!child.signalCode)try{await call('thread/unsubscribe',{threadId:r.id},2500)}catch{}
 child.stdin.end()
 const kill=setTimeout(()=>child.kill(),2000)
 await closed;clearTimeout(kill)
 if(task){r.releasing=false;r.stopping=false;r.released=Date.now();event(r,'状态','工作台进程已退出 · 可在桌面端重试')}
 }
}
const server=http.createServer(async(req,res)=>{
 const host='127.0.0.1:'+server.address().port
 try{
 if(req.headers.host!==host)throw Error('Host')
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Frame-Options','DENY')
 if(req.method==='GET'&&req.url==='/locales/en.json'){
  res.setHeader('Content-Type','application/json; charset=utf-8')
  return res.end(fs.readFileSync(path.join(root,'locales','en.json')))
 }
 if(req.method==='GET'&&req.url==='/client.js'){res.setHeader('Content-Type','text/javascript;charset=utf-8');return res.end(fs.readFileSync(path.join(root,'client.js')))}
 if(req.method==='GET'&&req.url==='/'){res.setHeader('Content-Type','text/html;charset=utf-8');return res.end(fs.readFileSync(path.join(root,'index.html')))}
 if(req.url==='/events'&&req.method==='GET'&&(req.headers.origin==='http://'+host||req.headers['sec-fetch-site']==='same-origin')){
 res.writeHead(200,{'Content-Type':'text/event-stream'});clients.add(res);res.write('data: ready\n\n')
 const ping=setInterval(()=>res.write(': ping\n\n'),15000);res.on('close',()=>{clients.delete(res);clearInterval(ping)});return}
 if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')throw Error('无效请求')
 let raw='';req.setEncoding('utf8');for await(let c of req){raw+=c;if(raw.length>100000)throw Error('内容过长')}
 let {op,i,j,value,write,mode,production,projectId,expectedRevision}=JSON.parse(raw),p=projectId?projects.find(x=>x.projectId===projectId):projects[i],r=p?.roles[j],result
 const v=value,f=p?.flags,entry=(action)=>{p.audit.push({action,time:Date.now()});save();publish()}
 const idle=()=>check(!p.deploying&&!p.roles.some(s=>s.busy),'请等待当前任务结束')
 if(readOnly&&!['panel','desktopProjects','trees','state','list','catalog','preview','effectivePolicy'].includes(op))throw Error(readOnly)
 const list=query=>req.url==='/panel'&&runner===spawn
  ?desktop(call=>livePage(call,p.rootRealpath,query))
  :codex({dir:query.cwd},null,null,null,null,query)
 function fresh(){
  if(db.revision!==expectedRevision){res.statusCode=409;throw Error('数据已改变，请刷新')}
 }
 const linked=id=>projects.some(q=>current(q,id))
 if(op==='desktopProjects')result=await desktop(listRoots)
 if(op==='addDesktopProject'){
  check(req.url==='/panel'&&v.confirm===true&&path.isAbsolute(v.dir),'请选择要添加到 Codex 的文件夹')
  const dir=fs.realpathSync(v.dir)
  check(fs.statSync(dir).isDirectory()&&dir===v.dir&&path.basename(dir),'目录无效或已改变')
  check(!projects.some(q=>q.approvedWorktrees.includes(dir)),'目录已关联到其他项目')
  if(!creating.has(dir))creating.set(dir,desktop(call=>ensureProject(call,dir,path.basename(dir))).finally(()=>creating.delete(dir)))
  await creating.get(dir)
  result=add(dir,false);publish()
 }
 if(op==='saveType'){
  fresh()
  const next=saveType(db,v)
  try{save();publish()}catch(err){db.taskTypes.pop();throw err}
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
  check(!linked(id)||old?.owner==='native','会话已归属其他项目或工作台，请先交接')
  if(op==='unassign')check(old,'未绑定')
  const slot=p.roles.find(s=>s.id===id)
  if(slot)archive(p,slot)
  bind(p,id,op==='assign'?roleId:null,'native',cwd)
  entry(op+' · '+id)
 }
 if(op==='preview')result=compose(team,p,j,{mode,text:v,write,production})
 if(op==='settings'){
 idle()
 if(v.scope==='team'){check(v.common.trim()&&v.role.trim(),'团队与角色规则不能为空');team.common=v.common;team.roles[j]=v.role}
 else{
 p.rules=v.rules;r.prompt=v.prompt
 for(let k in labels)f[k]=v.flags[k]===true
 for(let k in p.config)p.config[k]=String(v.config[k]||'')
 p.release={}
 }
 entry('更新'+(v.scope==='team'?'团队模板':'项目规则')+' · '+r.name)
 }
 if(op==='learn'){check(v.trim(),'请填写经验内容');learn(p,j,v);entry('新增候选 · '+r.name)}
 if(op==='lesson'){
 idle()
 const l=[...p.lessons,...team.lessons].find(x=>x.id===v.id)
 check(l&&l.status!=='已使用','经验不可更改')
 if(v.scope==='撤销'){l.status='撤销'}
 else{
 check(l.status==='待确认'&&['单次','项目','通用'].includes(v.scope)&&v.rule.trim(),'经验已处理或内容为空')
 l.rule=v.rule.trim();l.scope=v.scope;l.status='生效'
 if(l.scope==='通用'){p.lessons=p.lessons.filter(x=>x!==l);team.lessons.push(l)}
 }
 entry('经验 · '+v.scope+' · '+p.roles[l.j].name)
 }
 if(op==='issue'){issue(p,j,v.title,v.detail,v.priority);entry('登记缺陷')}
 if(op==='update'){
 const x=p.issues.find(x=>x.id===v.id)
 check(x&&['待处理','修复中','待复测','已关闭'].includes(v.state),'状态无效')
 if(v.state==='已关闭')check(v.evidence.trim()&&(!f.qa||j===2),'需要复测证据，独立 QA 开启时由 QA 关闭')
 Object.assign(x,{state:v.state,evidence:v.evidence,owner:v.owner})
 entry(x.id+' · '+x.state+' · '+r.name)
 }
 if(op==='inspect')result=inspect(p)
 if(op==='evidence'){
 idle();const g=inspect(p)
 check(!g.dirty&&g.sha===v.sha&&g.branch===v.branch,'版本已变化或目录不干净')
 const qa=p.release.sha===g.sha?p.release.qa:''
 p.release={...v,qa:j===2?v.qa:qa}
 entry('保存发布证据 · '+g.sha.slice(0,8))
 }
 if(op==='gate')result=gate(p)
 if(op==='deploy'){
 idle();const g=gate(p)
 check(j===3&&f.auto&&JSON.stringify(p.release)===v&&g.branch===p.config.main,'仅运维可在配置的主分支按已确认版本发布')
 check(fs.existsSync(actions),'未配置部署脚本，未执行部署');const script=JSON.parse(fs.readFileSync(actions,'utf8'))[p.dir]?.deploy
 check(script&&path.isAbsolute(script)&&!script.startsWith(p.dir+'/'),'请在工作台 actions.json 中配置项目目录外的可信绝对脚本路径')
 p.deploying=true;entry('开始发布 '+g.sha)
 try{await promisify(execFile)(script,[g.sha,p.release.artifact],{cwd:p.dir,timeout:900000});entry('发布脚本成功，业务待验收 '+g.sha);p.release={}}
 catch{entry('发布脚本失败，需人工检查');throw Error('发布脚本失败，检查部署日志')}
 finally{p.deploying=false;save();publish()}
 }

 if(op==='open'||op==='new'){result=add(value,op==='new');publish()}
 if(op==='list')result=await all(p,list)
 if(op==='stop'||op==='handoff'||op==='take'){
 if(value!==r.id&&op!=='stop')throw Error('会话已改变，请刷新')
 if(op==='stop'&&value!==r.started)throw Error('任务已切换')
 if(op!=='stop'){check(r.id,'未关联会话')
 if(op==='take'){idle();check(!current(p,r.id)?.enabled,'请先解绑原生角色')}
 r.desktop=op==='handoff';bind(p,r.id,r.roleId,r.desktop?'native':'web',p.rootRealpath,false);save();publish()}
 if(op!=='take'&&live.has(r))await live.get(r)()
 }
 if(['prompt','bind','run'].includes(op)){
 if(r.desktop&&op!=='prompt')throw Error('请先从桌面交回');if(r.busy)throw Error('请等待任务结束')
 if(op==='prompt')r.prompt=value.trim()
 if(op==='bind'){
 if(value&&(!(await all(p,list)).some(t=>t.id===value)||(linked(value)&&value!==r.id)))throw Error('无法绑定或已分配其他角色')
 check(!r.busy&&!r.desktop,'任务或交接已开始')
 if(r.id!==value){archive(p,r);r.id=value;if(value)bind(p,value,r.roleId,'web')}}
 if(op==='run'){
 approved(p,p.rootRealpath)
 check(!r.id||current(p,r.id)?.owner==='web','请先交回工作台')
 idle()
 check(typeof value==='string'&&value.trim(),'请输入任务')
 if(mode==='发布'){check(j===3,'发布审核由运维执行');gate(p)}
 const {layers,writing}=compose(team,p,j,{mode,text:value,write,production})
 feedback(p,j,redact(value))
 r.lastMode=mode;p.audit.push({time:Date.now(),action:r.name+' · '+mode+' · '+(writing?'可写':'只读')})
 if(writing)p.release={}
 if(!value.trim()||p.roles.some(s=>s.busy))throw Error('请输入任务，并等待项目中当前任务完成')
 r.started=Date.now();r.events=[];r.phase='连接中';r.released=null;event(r,'状态','正在连接 Codex');r.busy=true;r.log.push('我 · '+value)
 const execution=codex(p,r,layers[3],writing,layers.slice(0,3).join('\n\n')).then(a=>{r.log.push(a);collect(p,j,redact(a))},e=>{r.phase='失败';event(r,'错误',e.message);r.log.push('执行失败 · '+e.message)}).finally(()=>{r.busy=false;r.ended=Date.now();running.delete(execution);p.audit.push({time:r.ended,action:r.name+' · '+r.phase});save();publish()})
 running.add(execution)
 }
 save();publish()}
 if(req.url==='/panel')return res.end(JSON.stringify({panel:summary(db,snapshot,readOnly),result}))
 res.end(JSON.stringify({selfProject:root,projects,defaults,team,labels,modes,result,readOnly,nativeEnabled:db.nativeEnabled,nativeStatus:snapshot.status,revision:db.revision}))
 }catch(e){res.end(JSON.stringify({error:e.message}))}
})
server.on('listening',()=>{
 if(unlock){
  snapshot.refresh()
  heartbeat=setInterval(()=>{if(db.nativeEnabled)snapshot.refresh()},10000)
 }
})
server.on('close',async()=>{
 if(running.size)await Promise.allSettled(running)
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
server.disconnectClients=()=>{for(const c of clients)c.end()}
return server
}
if(process.argv[1]&&fs.realpathSync(process.argv[1])===fileURLToPath(import.meta.url)){
 const server=createService({port:Number(process.env.PORT||4328),dataDir:process.env.CODEX_SIDECAR_DATA_DIR||process.env.TEAMDESK_DATA_DIR||root}).start()
 server.on('listening',()=>console.log('http://127.0.0.1:'+server.address().port))
 for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>{server.close();server.disconnectClients()})
}
