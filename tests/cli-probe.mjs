// One fresh CLI session, isolated home, synthetic input and a loopback-only Responses server.
import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import http from 'node:http'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {tmp} from './fixtures.mjs'
const home=tmp(),cwd=tmp()
const env={PATH:process.env.PATH,HOME:home,CODEX_HOME:home}
const market=execFileSync(process.execPath,['market.mjs',home],{encoding:'utf8'}).trim()
const cli=(...args)=>execFileSync('codex',args,{env,cwd,encoding:'utf8',timeout:15000})
console.log(cli('--version').trim())
cli('plugin','marketplace','add',market)
cli('plugin','add','teamdesk-role@teamdesk-local')
const stats=[]
const server=http.createServer(async(req,res)=>{
 if(!req.url.endsWith('/responses')){res.writeHead(404);res.end();return}
 let raw=''
 for await(const chunk of req)raw+=chunk
 const {input}=JSON.parse(raw)
 const matches=(role,s)=>input.filter(x=>x.role===role&&JSON.stringify(x.content).includes(s)).length
 stats.push({user:matches('user','PROBE_5349'),copied:matches('developer','PROBE_5349'),injected:matches('developer','Codex Sidecar ·')})
 res.writeHead(200,{'Content-Type':'text/event-stream'})
 const response={id:'resp_test',object:'response',status:'completed',output:[]}
 const item={type:'message',id:'msg_test',role:'assistant',status:'completed',content:[{type:'output_text',text:'OK'}]}
 for(const event of [{type:'response.created',response},{type:'response.output_item.done',item,output_index:0},{type:'response.completed',response:{...response,output:[item]}}])
  res.write('event: '+event.type+'\ndata: '+JSON.stringify(event)+'\n\n')
 res.end()
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
try{
 fs.appendFileSync(home+'/config.toml','\n[model_providers.mock]\nname="mock"\nbase_url="http://127.0.0.1:'+server.address().port+'/v1"\nwire_api="responses"\nrequires_openai_auth=false\n')
 const child=spawn('codex',['exec','--skip-git-repo-check','--ephemeral','--sandbox','read-only','-c','model_provider="mock"','-m','gpt-5.4','PROBE_5349'],{env,cwd,timeout:20000,stdio:['ignore','ignore','pipe']})
 let errors=''
 child.stderr.on('data',chunk=>errors+=chunk)
 const [code]=await once(child,'close')
 console.log({code,stats})
 if(code!==0)console.error(errors.split('\n').filter(line=>/error|failed/i.test(line)).slice(-3).map(line=>line.slice(0,180)))
 assert.equal(code,0)
 assert.deepEqual(stats,[{user:1,copied:0,injected:0}])
}finally{
 server.close()
 cli('plugin','remove','teamdesk-role@teamdesk-local')
 cli('plugin','marketplace','remove','teamdesk-local')
}
