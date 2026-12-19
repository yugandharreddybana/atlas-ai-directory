import fs from 'node:fs'
const file='site/discovery.json',feeds=fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):{}
const gh='https://api.github.com/',raw='https://raw.githubusercontent.com/'
async function get(url,json=true){
 const r=await fetch(url,{headers:url.startsWith(gh)&&process.env.GH_TOKEN?{Authorization:'Bearer '+process.env.GH_TOKEN}:{},signal:AbortSignal.timeout(18000)})
 if(!r.ok)throw Error(String(r.status))
 return json?r.json():r.text()
}
try{Object.assign(feeds,await get('https://yugandharreddybana.github.io/atlas-ai-directory/discovery.json?run='+Date.now()))}catch{}
const jobs=[],title=s=>s.replaceAll('-',' ').replace(/\b\w/g,c=>c.toUpperCase()).replace(/\bAi\b/g,'AI').replace(/\bLlm\b/g,'LLM')
function feed(name,t,fn){jobs.push(async()=>{
try{
let items=(await fn()).filter(a=>a[0]&&a[1]&&/^https:\/\//.test(a[3]))
if(!items.length)throw Error('empty')
let old=new Map((feeds[name]?.items||[]).map(a=>[a[3],a]));for(let a of items)if(a[4]?.path&&old.get(a[3])?.[4]?.rich&&old.get(a[3])[4].sha===a[4].sha){a[2]=old.get(a[3])[2];a[4].rich=true};feeds[name]={t,date:new Date(),items};console.log(name,items.length)
}catch(e){console.log('Skipped',name,e.message)}
})}
feed('Microsoft Learn','Certification',async()=> (await get('https://learn.microsoft.com/api/catalog/?type=certifications')).certifications.filter(c=>/\bAI\b|machine learning|copilot|agentic|data scientist/i.test(c.title)&&!c.title.includes('Retired')).map(c=>[c.title.replace('Microsoft Certified: ',''),'Microsoft',c.subtitle.replace(/<[^>]*>/g,' ').trim().slice(0,600),c.url]))
for(let [name,url] of [['NVIDIA','https://www.nvidia.com/en-us/learn/certification/'],['Databricks','https://www.databricks.com/learn/certification']])feed(name,'Certification',async()=>{
let html=await get(url,false)
return [...new Set([...html.matchAll(/href="([^"?]*certification\/[\w-]+\/?)/g)].map(m=>new URL(m[1],url).href))].filter(u=>u.startsWith(url)&&/ai-|machine-learning|data-science|generative-ai/.test(u)).map(u=>{
let n=title(u.split('/').filter(Boolean).pop())
return [n,name,'Prepare for '+n.toLowerCase()+' work with '+name+'. Review exam topics, required experience and practice resources on the provider page.',u]})
})
for(let k of ['mcp-server','modelcontextprotocol','mcp'])feed('npm • '+k,'MCP',async()=> (await get('https://registry.npmjs.org/-/v1/search?text=keywords:'+k+'&size=250')).objects.filter(({package:p})=>/mcp server|model context protocol server|server for (the )?model context/i.test(p.description)).map(({package:p})=>[p.name,'npm',p.description,p.links.npm,{pkg:p.name,repo:p.links.repository?.match(/github.com\/([\w.-]+\/[\w.-]+)/)?.[1]?.replace(/\.git$/,'')}]))
const repos=new Set('anthropics/skills vercel-labs/agent-skills microsoft/skills microsoft/azure-skills google-labs-code/stitch-skills cloudflare/skills supabase/agent-skills expo/skills stripe/ai remotion-dev/skills huggingface/skills wshobson/agents obra/superpowers getsentry/skills trailofbits/skills skills-directory/skill-codex hashicorp/agent-skills resend/resend-skills flutter/skills nextlevelbuilder/ui-ux-pro-max-skill github/awesome-copilot firecrawl/cli better-auth/skills neon-dotcom/agent-skills coreyhaines31/marketingskills alirezarezvani/claude-skills ComposioHQ/awesome-claude-skills affaan-m/everything-claude-code'.split(' '))
for(let topic of ['agent-skills','claude-code-plugins','claude-code-marketplace','claude-skills','mcp-server'])try{
let data=await get(gh+'search/repositories?q=topic:'+topic+'+archived:false+stars:>30&sort=stars&per_page=60')
if(topic==='mcp-server')feed('GitHub MCP topic','MCP',async()=>data.items.filter(x=>/mcp server/i.test(x.description)&&!/(list of|collection of|directory of)/i.test(x.description)).map(x=>[x.name,x.owner.login,x.description,x.html_url,{repo:x.full_name}]))
else data.items.forEach(x=>repos.add(x.full_name))
}catch{}
let load=async tasks=>Promise.all(Array.from({length:4},async()=>{while(tasks.length)await tasks.shift()()}))
for(let repo of repos){
 if(!/^[\w.-]+\/[\w.-]+$/.test(repo)||repo==='openai/skills')continue
 let root='https://github.com/'+repo+'/tree/HEAD/'
 feed(repo,'Skill',async()=>{
 let tree=(await get(gh+'repos/'+repo+'/git/trees/HEAD?recursive=1')).tree
 let hashes=new Map(tree.map(x=>[x.path,x.sha]));let paths=tree.filter(x=>x.type==='blob'&&/(^|\/)SKILL\.md$/.test(x.path)&&!/(node_modules|examples?\/|templates?\/|tests?\/|fixtures|vendor\/|\.archive)/i.test(x.path)).map(x=>x.path)
 let list=[],seen=new Set()
 for(let path of paths){
 let slug=path.split('/').at(-2)||repo.split('/')[1]
 if(!/^[\w-]+$/.test(slug)||seen.has(slug))continue
 seen.add(slug)
 list.push([title(slug),repo,'Skill for '+slug.replaceAll('-',' ')+'. Read the workflow and prerequisites in SKILL.md.',root+path.slice(0,-8),{repo,slug,path,sha:hashes.get(path)}])
 }
 return list
 })
 feed(repo+' marketplace','Plugin',async()=>{
 let manifest=await get(raw+repo+'/HEAD/.claude-plugin/marketplace.json')
 return manifest.plugins.filter(p=>/^[\w.-]+$/.test(p.name)&&p.description&&typeof p.description==='string').map(p=>[title(p.name),repo,p.description.slice(0,650),root+(typeof p.source==='string'?p.source.replace(/^\.\//,''):''),{repo,slug:p.name,market:manifest.name||repo}])
 })
}
await load(jobs)
let tasks=[]
for(let f of Object.values(feeds))for(let a of f.items){
let m=a[4]
if(!m?.path||m.rich)continue
let enrich=async()=>{try{
let s=await get(raw+m.repo+'/HEAD/'+m.path,false)
let d=s.match(/^description:[ \t]*([^\n]+(?:\n[ \t]+[^\n]+)*)/m)?.[1]?.replace(/^[>|'"\s-]+|["'\s]+$/g,'').replace(/\s+/g,' ')
if(d?.length>12){a[2]=d.slice(0,600);m.rich=true}
}catch{}}
enrich.priority=m.repo==='obra/superpowers'?0:Math.random()+1;tasks.push(enrich)
}
await load(tasks.sort((a,b)=>a.priority-b.priority).slice(0,process.env.GITHUB_ACTIONS?2500:20))
fs.writeFileSync(file,JSON.stringify(feeds))
console.log('Feeds',Object.keys(feeds).length)


