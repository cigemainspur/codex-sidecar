import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
const dir=fs.realpathSync(process.argv[2])
const root=fs.mkdtempSync(path.join(dir,'.teamdesk-market-'))
const target=path.join(root,'plugins/teamdesk-role')
fs.cpSync(fileURLToPath(new URL('./plugins/teamdesk-role',import.meta.url)),target,{recursive:true})
const hooks=path.join(target,'hooks/hooks.json')
const config=JSON.parse(fs.readFileSync(hooks))
if(!/^[/a-zA-Z0-9_. -]+$/.test(process.execPath))throw Error('请核对 Node 路径')
config.hooks.UserPromptSubmit[0].hooks[0].command='"'+process.execPath+'" "$PLUGIN_ROOT/hook.mjs"'
fs.writeFileSync(hooks,JSON.stringify(config,null,2))
fs.writeFileSync(path.join(target,'location.json'),JSON.stringify(path.join(dir,'.teamdesk-native')))
fs.mkdirSync(path.join(root,'.agents/plugins'),{recursive:true})
fs.writeFileSync(path.join(root,'.agents/plugins/marketplace.json'),JSON.stringify({
 name:'teamdesk-local',interface:{displayName:'Codex Sidecar Local'},
 plugins:[{name:'teamdesk-role',source:{source:'local',path:'./plugins/teamdesk-role'},policy:{installation:'AVAILABLE',authentication:'ON_INSTALL'},category:'Productivity'}]
},null,2))
console.log(root)
