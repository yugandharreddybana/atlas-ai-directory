export async function enrich(db){
 const raw='https://raw.githubusercontent.com/openai/'
 async function read(url){
 let res=await fetch(url,{signal:AbortSignal.timeout(15000)})
 if(!res.ok)throw Error(String(res.status))
 return res.text()
 }
 for(let t of ['Skill','Plugin'])try{
 let skill=t==='Skill',r=skill?'skills':'plugins'
 let paths=skill?JSON.parse(await read('https://api.github.com/repos/openai/skills/contents/skills/.curated')).filter(x=>x.type==='dir').map(x=>x.path):JSON.parse(await read(raw+'plugins/main/.agents/plugins/marketplace.json')).plugins.filter(p=>p.policy?.installation==='AVAILABLE'&&p.source.path?.startsWith('./plugins/')).map(p=>p.source.path.slice(2))
 let list=db[t].items.filter(x=>!x[4]?.codex)
 let rows=[]
 await Promise.all(Array.from({length:5},async()=>{while(paths.length){
 let path=paths.shift(),slug=path.split('/').pop()
 if(list.some(x=>x[4]?.repo==='openai/'+r&&x[4].slug===slug))continue
 try{
 let s=await read(raw+r+'/main/'+path+(skill?'/SKILL.md':'/.codex-plugin/plugin.json'))
 let d=skill?s.match(/^description:\s*([^\n]+)/m)?.[1]:JSON.parse(s).description
 if(d)rows.push([slug.replaceAll('-',' '),'OpenAI',d.slice(0,1200),'https://github.com/openai/'+r+'/tree/main/'+path,{codex:true,repo:'openai/'+r,slug}])
 }catch{}
 }}))
 if(rows.length){db[t].items=[...rows,...list];console.log(t,rows.length)}
 }catch(e){console.warn('OpenAI feed unavailable',e.message)}
}
