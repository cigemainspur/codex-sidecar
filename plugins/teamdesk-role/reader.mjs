import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {createHash} from 'node:crypto'

export function privatePath(file,directory=false){
 const st=fs.lstatSync(file)
 if(st.uid!==process.getuid()||(st.mode&0o077)||fs.realpathSync(file)!==file||
    (directory?!st.isDirectory():!st.isFile()||st.nlink!==1||st.size>2097152))throw Error('快照路径或权限异常')
}
export const digest=value=>createHash('sha256').update(value).digest('hex')
export function resolveEvent(dir,event,now=Date.now()){
 const {session_id:id,cwd,hook_event_name:name}=event
 if(name!=='UserPromptSubmit'||typeof id!=='string'||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)||
    typeof cwd!=='string'||!path.isAbsolute(cwd)||fs.realpathSync(cwd)!==cwd)return {}
 privatePath(dir,true)
 const file=path.join(dir,'snapshot.json')
 privatePath(file)
 const s=JSON.parse(fs.readFileSync(file))
 if(s.host!==os.hostname()||s.enabled!==true||!Number.isSafeInteger(s.revision)||
    !Number.isSafeInteger(s.expires)||s.expires<=now||s.expires>now+60000||!Number.isSafeInteger(s.pid)||s.pid<=0)return {}
 process.kill(s.pid,0)
 const hits=s.rows.filter(r=>r.id===id&&r.cwd===cwd)
 if(hits.length!==1)return {}
 const row=hits[0]
 if(typeof row.text!=='string'||!row.text||Buffer.byteLength(row.text)>8000||row.digest!==digest(row.text))return {}
 return {output:{hookSpecificOutput:{hookEventName:name,additionalContext:row.text}},
  receipt:{session:digest(id),revision:s.revision,time:now}}
}
