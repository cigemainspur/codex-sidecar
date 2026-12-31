import {migrate} from './src/store.mjs'
import fs from 'node:fs'
const report=migrate(fs.realpathSync(process.argv[2]||'.'),process.argv[3]==='--apply')
console.log(report)
if(report.conflicts.length)process.exitCode=1
