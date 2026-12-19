import fs from 'node:fs'
const read=n=>JSON.parse(fs.readFileSync('site/'+n+'.json')),write=(n,v)=>fs.writeFileSync('site/'+n+'.json',JSON.stringify(v))
let db=read('catalog'),feeds=read('discovery'),stats=read('stars')
const report=[],seen=new Map()
for(let [t,v] of Object.entries(db)){
 v.items=v.items.filter(a=>include(t,a))
 report.push([t,{MCP:'Official MCP registry',Plugin:'Claude & Codex marketplaces',Skill:'skills.sh, Anthropic & OpenAI',Certification:'AWS & Google Cloud'}[t],v.items.length,v.date])
}
function include(t,a){
 let m=a[4]||{},key=[t,m.repo||a[1],m.slug||(t==='Skill'?a[0].replaceAll(' ','-'):a[0])].join('|').toLowerCase()
 if(t==='MCP')key=t+'|'+(m.pkg||a[1]+'|'+a[0])
 if(seen.has(key)){let prev=seen.get(key);if(m.path){prev[4]={...m,...prev[4]};if(m.rich)prev[2]=a[2]}return false}
 seen.set(key,a);return true
}
for(let [name,{items,t,date}] of Object.entries(feeds)){
 let added=0
 for(let a of items){
 if(!include(t,a))continue
 a[4]={...a[4],feed:name}
 db[t].items.push(a);added++
 }
 if(added)report.push([t,name,added,date])
}
const servers=db.MCP.items
db.MCP.items=servers.filter(a=>a[4]?.feed||/^(io.github.(github|microsoft|supabase|vercel)\/|com.(figma|notion|stripe)\/)/i.test(a[1]))
const preview=new Set(db.MCP.items)
write('servers',servers.filter(a=>!preview.has(a)))
write('browse',{db,report,count:servers.length})
console.log('Coverage',report.length,db.Skill.items.length,db.Plugin.items.length,servers.length,db.Certification.items.length)

if(process.env.GITHUB_ACTIONS){
let repos=new Set()
for(let f of Object.values(feeds))for(let a of f.items){
let r=a[4]?.repo
if(r&&/^[\w.-]+\/[\w.-]+$/.test(r))repos.add(r)
}
let queue=[...repos]
while(queue.length){
let batch=queue.splice(0,40)
let query='{'+batch.map((r,i)=>{let [o,n]=r.split('/');return 'r'+i+':repository(owner:"'+o+'",name:"'+n+'"){stargazerCount isArchived pushedAt licenseInfo{spdxId}}'}).join(' ')+'}'
try{
let response=await fetch('https://api.github.com/graphql',{method:'POST',headers:{Authorization:'Bearer '+process.env.GH_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({query})})
let {data}=await response.json()
if(!data)break
batch.forEach((r,i)=>{let x=data['r'+i];if(x)stats[r]={stars:x.stargazerCount,archived:x.isArchived,pushed:x.pushedAt,license:x.licenseInfo?.spdxId,date:new Date()}})
}catch{break}
}
write('stars',stats)
}

