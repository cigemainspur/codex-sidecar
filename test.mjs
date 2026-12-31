import test from 'node:test'
import assert from 'node:assert/strict'
import {seed,setup,compose,learn,feedback,collect,gate,inspect} from './policy.mjs'
import {mkdtempSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
const project=dir=>setup({dir,roles:seed.roles.slice(0,4).map(()=>({prompt:''}))},seed.roles.map(()=>['','','']))
const team={...seed,lessons:[]}
test('项目私有规则不会进入新项目',()=>{
 const first=project('/tmp/a')
 first.rules='PRIVATE_PROJECT_ONLY'
 assert.equal(project('/tmp/b').rules,'')
 assert(!compose(team,project('/tmp/b'),2,{mode:'测试',text:''}).layers.join('').includes(first.rules))
 assert.equal(project('/tmp/demo').roles.length,5)
})
test('四层和读写约束',()=>{
 for(let mode of ['讨论','排查','开发','测试','发布'])for(let j=0;j<5;j++){
 let r=compose(team,project('/tmp/demo'),j,{mode,write:true})
 assert.equal(r.writing,mode==='开发'&&j===1||mode==='测试'&&j===2)
 assert.equal(r.layers.length,4);assert.equal(r.layers[3].trim(),mode)
 }
})
test('待确认经验、角色隔离、缺陷去重',()=>{
 let p=project('/tmp/demo')
 feedback(p,1,'以后核对版本')
 let view=j=>compose(team,p,j,{mode:'讨论'}).layers.join('')
 assert(!view(1).includes('以后核对版本'))
 Object.assign(p.lessons[0],{status:'生效',scope:'项目'})
 assert(view(1).includes('以后核对版本'));assert(!view(3).includes('以后核对版本'))
 collect(p,2,'缺陷|P0|用例|证据\n缺陷|P0|用例|证据')
 assert.equal(p.issues.length,1)
})
test('版本和缺陷拦截',()=>{
 const dir=mkdtempSync(path.join(tmpdir(),'desk-test-'))
 let p=project(dir)
 let git=(...args)=>execFileSync('git',['-C',dir,...args])
 git('init','-q');git('-c','user.name=local','-c','user.email=local@example.invalid','commit','-qm','test','--allow-empty')
 const {sha,branch}=inspect(p)
 p.release={sha,branch}
 assert.throws(()=>gate(p))
 for(let k of ['scope','rollback','integration','artifact','qa','build','smoke','trees'])p.release[k]='ok'
 gate(p);collect(p,2,'缺陷|P1|test|detail')
 assert.throws(()=>gate(p));p.issues[0].state='已关闭';gate(p)
 writeFileSync(path.join(dir,'newfile'),'a');assert.throws(()=>gate(p))
})
