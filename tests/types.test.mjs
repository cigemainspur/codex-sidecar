import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {fixture,tmp,A} from './fixtures.mjs'
import {resolveEvent} from '../plugins/teamdesk-role/reader.mjs'
import {normalize} from '../src/store.mjs'
import fs from 'node:fs'
const job=name=>({id:'r-'+randomUUID(),name,icon:'🎨',color:'orange',desc:'职责',prompt:'提示'+name,limits:'仅草稿',tools:'只读',experience:'记录反馈'})
test('任务类型隔离、绑定、改名、版本回退、删除、持久化与 Hook',async t=>{
 const {api,dataDir}=await fixture(t),cwd=tmp(),other=tmp()
 await api('open',cwd);await api('open',other)
 const draft={format:1,name:'小红书运营',roles:[job('写手'),job('画图师')],guide:'协作约定',session:'private'}
 const first=await api('saveType',draft)
 const type=first.result,roleId=draft.roles[0].id
 const choose=ref=>api('applyType',{...ref,confirm:true})
 await choose(type)
 await api('panelEnable',{enabled:true,confirm:true})
 await api('assign',{id:A,cwd,roleId,confirm:true})
 await api('panelPrompt',{roleId,text:'私有补充'})
 const read=()=>resolveEvent(dataDir+'/.teamdesk-native',{session_id:A,cwd,hook_event_name:'UserPromptSubmit'}).output?.hookSpecificOutput.additionalContext
 assert.match(read(),/写手.*私有补充/s)
 const store=()=>normalize(JSON.parse(fs.readFileSync(dataDir+'/projects.json'))).db
 assert.equal(store().taskTypes[0].session,undefined)
 assert.equal(store().projects[1].taskType,undefined)
 assert(!JSON.stringify(store().taskTypes).includes('私有补充'))
 draft.roles.reverse();draft.roles[1].name='主笔'
 const second=(await api('saveType',{...draft,...type})).result
 assert.equal(second.version,2)
 assert.doesNotMatch(read(),/主笔/)
 await choose(second);assert.match(read(),/主笔.*私有补充/s)
 await choose(type);assert.doesNotMatch(read(),/主笔/)
 draft.roles.pop();await choose((await api('saveType',{...draft,...second})).result)
 assert.equal(read(),undefined)
 assert(store().projects[0].bindings[0].endAt)
 await choose({id:'builtin',version:1})
 assert.equal(store().projects[0].taskType,null)
 await assert.rejects(api('saveType',{...draft,name:'项目研发'}))
 await assert.rejects(api('saveType',{...draft,roles:[]}))
 await assert.rejects(api('saveType',{...draft,roles:[job('a'),job('a')]}))
})
