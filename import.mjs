import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
const base='https://yugandharreddybana.github.io/atlas-ai-directory/',quick=!process.env.GITHUB_ACTIONS
async function get(url,json=true){
 for(let i=0;i<4;i++)try{
 let res=await fetch(url,{signal:AbortSignal.timeout(25000)})
 if(!res.ok)throw Error(String(res.status))
 return json?await res.json():await res.text()
 }catch(e){if(i===3)throw e;await new Promise(r=>setTimeout(r,1500*(i+1)))}
}
let db=JSON.parse(fs.readFileSync('site/catalog.json'))
if(!quick)try{db=await get(base+'catalog.json')}catch{}
let stats={}
try{stats=quick?{}:await get(base+'stars.json')}catch{}
const title=s=>s.replaceAll('-',' ').replace(/\b\w/g,c=>c.toUpperCase())
async function sync(t,fn){
 try{let items=await fn();if(!items.length)throw Error('empty')
 db[t]={items,date:new Date()};console.log(t,items.length)}
 catch(e){console.error('::warning::Retaining '+t+' '+e.message)}
}
const raw='https://raw.githubusercontent.com/'
await sync('Skill',async()=>{
 let map=new Map()
 for(let a of db.Skill.items)if(a[1]==='Anthropic')map.set('anthropics/skills/'+a[3].split('/').pop(),a)
 for(let [page,key] of [['trending','trend'],['','total']]){
 let s=(await get('https://skills.sh/'+page,false)).replaceAll('\\"','"')
 let rows=[...s.split('"initialSkills":[').at(-1).matchAll(/\{"source":"[\w.\/-]+","skillId":"[\w.-]+","name":"[^"]*","installs":\d+[^{}]*?\}/g)].map(m=>JSON.parse(m[0]));if(!rows.length)throw Error("No skill data")
 for(let {source,skillId,installs} of rows){
 if(!/^[\w.-]+\/[\w.-]+$/.test(source)||!/^\w[\w.-]*$/.test(skillId))continue
 let id=source+'/'+skillId,a=map.get(id)||[title(skillId),source,'Agent workflow for '+skillId.replaceAll('-',' ')+'. Review the skill instructions and examples at the source.','https://skills.sh/'+id]
 a[4]={...a[4],repo:source,slug:skillId,[key]:installs};map.set(id,a)
 }}
 let items=[...map.values()]
 let queue=items.filter(a=>a[1]!=='Anthropic').slice(0,quick?36:600)
 await Promise.all(Array.from({length:5},async()=>{while(queue.length){
 let a=queue.shift()
 try{let res=await fetch(a[3],{signal:AbortSignal.timeout(6000)})
 if(res.ok){let d=(await res.text()).match(/<meta name="description" content="([^"]+)"/)?.[1];if(d)a[2]=d.slice(0,800).replaceAll('&amp;','&').replaceAll('&#x27;',String.fromCharCode(39))}}catch{}
 }}))
 return items
})
await sync('Certification',async()=>{
 let list=[]
 for(let [o,url,match] of [['AWS','https://aws.amazon.com/certification/',/certified-(ai-|machine-learning|generative-ai)/],['Google Cloud','https://cloud.google.com/learn/certification',/agentic|machine-learning|generative-ai/]]){
 let html=await get(url,false)
 for(let [,path] of html.matchAll(/href="([^"]*certification\/[\w-]+\/?)"/g)){
 if(!match.test(path))continue
 let link=new URL(path,url);if(link.hostname!==new URL(url).hostname)continue
 let slug=path.split('/').filter(Boolean).pop().replace('certified-','')
 let d=/leader|business/.test(slug)?'Business • Beginner — Evaluate AI adoption and prioritize use cases.':slug==='ai-practitioner'?'Beginner • Learn cloud AI concepts and responsible use.':/agentic/.test(slug)?'Advanced • Design agent architectures and integrations.':'Engineering • Build and operate machine learning systems in production.'
 list.push([title(slug).replace(/\bAi\b/g,'AI'),o,d,link.href])
 }}
 return [...new Map(list.map(a=>[a[3],a])).values()]
})
await sync('Plugin',async()=> (await get(raw+'anthropics/claude-plugins-official/main/.claude-plugin/marketplace.json')).plugins.map(p=>{
 let u=typeof p.source==='string'?'https://github.com/anthropics/claude-plugins-official/tree/main/'+p.source.slice(2):p.source.url?.replace(/\.git$/,'')||p.homepage
 return [title(p.name),p.author?.name||'Claude marketplace',p.description,u||p.homepage,{slug:p.name}]
}))
if(!quick)await sync('MCP',async()=>{
 let rows=new Map(),cursor='',seen=new Set()
 do{
 if(seen.has(cursor))throw Error('duplicate cursor')
 seen.add(cursor)
 let page=await get('https://registry.modelcontextprotocol.io/v0.1/servers?version=latest&limit=100&cursor='+encodeURIComponent(cursor))
 for(let {server:s,_meta:m} of page.servers)if(m['io.modelcontextprotocol.registry/official'].status==='active')rows.set(s.name,[s.title||title(s.name.split('/').pop()),s.name,s.description,s.repository?.url||s.websiteUrl||'https://registry.modelcontextprotocol.io/v0.1/servers/'+encodeURIComponent(s.name)+'/versions/latest',{remote:s.remotes?.find(r=>r.type==='streamable-http')?.url}])
 cursor=page.metadata.nextCursor
 if(seen.size%100===0)console.log(rows.size)
 }while(cursor)
 return [...rows.values()]
})
await (await import('./enrich.mjs')).enrich(db);let repos=new Set()
for(let {items} of Object.values(db))for(let a of items){
 let repo=a[4]?.repo||a[3]?.match(/^https:\/\/github.com\/([\w.-]+\/[\w.-]+)(?:\/|$)/i)?.[1]?.replace(/\.git$/,'')
 if(repo){a[4]={...a[4],repo};repos.add(repo)}
}
let queue=[...repos].sort((a,b)=>(stats[a]?.date||'').localeCompare(stats[b]?.date||'')).slice(0,quick?350:3000)
while(queue.length){
 let batch=queue.splice(0,50)
 let query='{'+batch.map((repo,i)=>{let [o,n]=repo.split('/');return 'r'+i+':repository(owner:"'+o+'",name:"'+n+'"){stargazerCount isArchived pushedAt licenseInfo{spdxId}}'}).join(' ')+'}'
 let out
 try{out=execFileSync('gh',['api','graphql','--input','-'],{input:JSON.stringify({query}),stdio:['pipe','pipe','ignore']})}catch(e){out=e.stdout}
 if(!out?.length)break
 let data=JSON.parse(out).data;if(!data)break
 batch.forEach((r,i)=>{let x=data['r'+i];if(x)stats[r]={stars:x.stargazerCount,archived:x.isArchived,pushed:x.pushedAt,license:x.licenseInfo?.spdxId,date:new Date()}})
}
console.log('GitHub',Object.keys(stats).length)
fs.writeFileSync('site/stars.json',JSON.stringify(stats))
fs.writeFileSync('site/catalog.json',JSON.stringify(db))


