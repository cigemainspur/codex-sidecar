import WebSocket from 'ws'
import {join} from 'node:path'
import {homedir} from 'node:os'
import {randomUUID} from 'node:crypto'
export async function desktop(action,home=process.env.CODEX_HOME||join(homedir(),'.codex')){
 const socket=join(home,'app-server-control','app-server-control.sock')
 const ws=new WebSocket('ws+unix://'+socket+':/',{handshakeTimeout:2000})
 let seq=0,pending
 const stop=()=>pending?.reject(Error('无法连接本机 Codex，请打开客户端后重试'))
 ws.on('error',stop).on('close',stop)
 ws.on('message',buffer=>{
  let msg
  try{msg=JSON.parse(buffer)}catch{return}
  if(!pending||msg.method||msg.id!==pending.id)return
  if(msg.error)pending.reject(Error(msg.error.message))
  else pending.resolve(msg.result)
 })
 const send=obj=>ws.send(JSON.stringify(obj))
 async function call(method,params){
  let timer
  try{return await new Promise((resolve,reject)=>{
   const id=++seq
   pending={id,resolve,reject}
   timer=setTimeout(()=>reject(Error('Codex 响应超时')),4000)
   send({id,method,params})
  })}finally{clearTimeout(timer);pending=null}
 }
 try{
  await new Promise((resolve,reject)=>{pending={reject};ws.once('open',resolve)})
  await call('initialize',{clientInfo:{name:'codex_sidecar',version:'3'},capabilities:{experimentalApi:true}})
  send({method:'initialized'})
  return await action(call)
 }finally{ws.close()}
}
export async function listRoots(call){
 let cursor,roots=[]
 do{
  const page=await call('project/list',{limit:100,cursor})
  for(const p of page.data)for(const root of p.roots)roots.push({id:p.id,path:root.path,name:p.name})
  cursor=page.nextCursor
 }while(cursor)
 return roots
}
export async function ensureProject(call,path,name){
 const roots=await listRoots(call)
 const found=roots.find(r=>r.path===path)
 if(found)return found
 const idempotencyKey=randomUUID()
 const {project}=await call('project/create',{roots:[{path}],name,idempotencyKey})
 const created=(await listRoots(call)).find(r=>r.id===project.id&&r.path===path)
 if(!created)throw Error('Codex 尚未确认项目，请刷新后重试')
 return created
}
export async function livePage(call,root,query){
 const project=(await listRoots(call)).find(r=>r.path===root)
 if(!project)throw Error('项目已从 Codex 移除，请刷新')
 const page=await call('thread/list',{...query,currentAccountOnly:true,useStateDbOnly:true})
 return {...page,data:page.data.filter(t=>!t.projectId||t.projectId===project.id)}
}
