import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8')
const words=JSON.parse(read('locales/en.json'))
test('Native interface keys have English translations',()=>{
 const keys=new Set()
 for(const path of ['mac/CodexSidecar.swift','mac/Language.swift','mac/Types.swift']){
  for(const [,key] of read(path).matchAll(/\bL\(["']([^"'\n]+)["']\)/g))keys.add(key.replaceAll('\\n','\n'))
 }
 assert(keys.size>90)
 for(const key of keys)assert(words[key]?.trim(),key)
})
test('Both READMEs link to each other and to existing local documents',()=>{
 for(const [file,other] of [['README.md','README.zh-CN.md'],['README.zh-CN.md','README.md']]){
  assert(read(file).includes(']('+other+')'))
  for(const [,link] of read(file).matchAll(/\]\(([^)]+)\)/g)){
   if(!link.includes('://'))assert(existsSync(new URL('../'+link,import.meta.url)),link)
  }
 }
})
