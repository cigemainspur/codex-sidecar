import fs from 'node:fs'
import path from 'node:path'
import {resolveEvent} from './reader.mjs'

let output={}
try{
 const dir=JSON.parse(fs.readFileSync(new URL('./location.json',import.meta.url)))
 const input=fs.readFileSync(0,'utf8')
 if(input.length<=1048576){
  const {output:response,receipt}=resolveEvent(dir,JSON.parse(input))
  if(response){
   output=response
   const tmp=path.join(dir,'receipt-'+process.pid+'.tmp')
   fs.writeFileSync(tmp,JSON.stringify(receipt),{flag:'wx',mode:0o600})
   fs.renameSync(tmp,path.join(dir,receipt.session+'.json'))
  }
 }
}catch{}
process.stdout.write(JSON.stringify(output))
