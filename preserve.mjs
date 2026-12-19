import fs from 'node:fs'
import {enrich} from './enrich.mjs'
const base='https://yugandharreddybana.github.io/atlas-ai-directory/'
const read=async name=>{let r=await fetch(base+name+'?run='+process.env.GITHUB_RUN_ID);if(!r.ok)throw Error(r.status);return r.json()}
let db=await read('catalog.json'),stats=await read('stars.json')
await enrich(db)
for(let r of ['skills','plugins']){
let res=await fetch('https://api.github.com/repos/openai/'+r)
if(res.ok){let x=await res.json();stats['openai/'+r]={stars:x.stargazers_count,archived:x.archived,pushed:x.pushed_at,license:x.license?.spdx_id,date:new Date()}}}
fs.writeFileSync('site/catalog.json',JSON.stringify(db))
fs.writeFileSync('site/stars.json',JSON.stringify(stats))
