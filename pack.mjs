import fs from 'node:fs'
import {gzipSync} from 'node:zlib'
const read=n=>JSON.parse(fs.readFileSync('site/'+n+'.json'))
const {db,report,count}=read('browse'),stats=read('stars')
const guides=fs.existsSync('site/guides.json')?read('guides'):{}
let reviewed=JSON.parse(fs.readFileSync('reviewed.json'));for(let g of Object.values(guides))if(reviewed[g.hash])Object.assign(g,reviewed[g.hash]);
const initial=new Set(['obra/superpowers','anthropics/skills','openai/skills','openai/plugins','anthropics/claude-plugins-official','vercel-labs/agent-skills','github/github-mcp-server','microsoft/playwright-mcp'])
let buckets=Array.from({length:256},()=>({})),guideCount=0
for(let [key,g] of Object.entries(guides)){
 if(!g.explanation)continue
 let k=0;for(let c of key)k=(k*31+c.charCodeAt(0))&255
 buckets[k][key]=g;guideCount++
}
fs.mkdirSync('site/g',{recursive:true})
buckets.forEach((b,i)=>fs.writeFileSync('site/g/'+i+'.json',JSON.stringify(b)))
let tail={},total=count,headStats={}
for(let [t,v] of Object.entries(db)){
 if(t!=='MCP')total+=v.items.length
 let keep=[];tail[t]=[]
 for(let a of v.items){
 let m=a[4]||{},g=guides[[t,a[1],a[0]].join('|')]
 if(g?.explanation&&a[3]===g.link&&g.sha===m.sha)a[2]=g.explanation
 if(t==='Certification'||initial.has(m.repo)){
 keep.push(a);if(stats[m.repo])headStats[m.repo]=stats[m.repo]
 }else tail[t].push(a)
 }
 v.items=keep
}
let start={db,report,count,total,stats:headStats,guideCount}
function pack(name,data){
 let raw=JSON.stringify(data),z=gzipSync(raw,{level:7})
 fs.writeFileSync('site/'+name+'.bin',z)
 console.log(name,raw.length,z.length)
}
pack('start',start)
pack('rest',{tail,stats})
let rows=read('servers')
for(let i=0;i<rows.length;i+=12000)pack('mcp'+(i/12000),rows.slice(i,i+12000))
fs.writeFileSync('site/boot.json',JSON.stringify({parts:Math.ceil(rows.length/12000),version:Date.now()}))


