import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {fixture} from './fixtures.mjs'
const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8')
const words=JSON.parse(read('locales/en.json'))
test('Native and web interface keys have English translations',()=>{
 const keys=new Set()
 for(const path of ['mac/CodexSidecar.swift','mac/Language.swift','mac/Types.swift','client.js']){
  for(const [,key] of read(path).matchAll(/\b(?:L|tr)\(["']([^"'\n]+)["']\)/g))keys.add(key.replaceAll('\\n','\n'))
 }
 for(const [,label] of read('index.html').matchAll(/>([^<>]*[\u4e00-\u9fff][^<>]*)</g)){
  if(label.trim()!=='简体中文')keys.add(label.trim())
 }
 assert(keys.size>200)
 for(const key of keys)assert(words[key]?.trim(),key)
})
test('The web service serves the shared language catalog',async t=>{
 const {origin}=await fixture(t)
 const response=await fetch(origin+'/locales/en.json')
 assert.equal(response.status,200)
 assert.deepEqual(await response.json(),words)
})
test('Both READMEs link to each other and to existing local documents',()=>{
 for(const [file,other] of [['README.md','README.zh-CN.md'],['README.zh-CN.md','README.md']]){
  assert(read(file).includes(']('+other+')'))
  for(const [,link] of read(file).matchAll(/\]\(([^)]+)\)/g)){
   if(!link.includes('://'))assert(existsSync(new URL('../'+link,import.meta.url)),link)
  }
 }
})
