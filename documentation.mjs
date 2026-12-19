import https from 'node:https'
import {resolve4} from 'node:dns/promises'
import {isIP} from 'node:net'
function valid(url){
 let u=new URL(url)
 if(u.protocol!=='https:'||u.port||u.username||u.password||u.search||!u.hostname.includes('.')||isIP(u.hostname)||!/^[a-z0-9.-]+$/.test(u.hostname)||/\.(local|internal|localhost|test|invalid|home|lan)$/.test(u.hostname))throw Error('Unsupported URL')
 return u
}
function routable(ip){
 let [a,b]=ip.split('.').map(Number)
 return isIP(ip)===4&&a>0&&a<224&&![10,127].includes(a)&&!(a===100&&b>=64&&b<=127)&&!(a===169&&b===254)&&!(a===172&&b>=16&&b<=31)&&!(a===192&&[0,88,168].includes(b))&&!(a===198&&[18,19,51].includes(b))&&!(a===203&&b===0)
}
export async function publicDoc(url,depth=0){
 let u=valid(url),ip=(await resolve4(u.hostname)).find(routable)
 if(!ip||depth>2)throw Error('Unavailable')
 return new Promise((resolve,reject)=>{
 let req=https.get(u,{agent:false,family:4,lookup:(_h,_o,cb)=>cb(null,ip,4),headers:{'User-Agent':'AtlasDirectoryDocs/1.0 (+https://github.com/yugandharreddybana/atlas-ai-directory)','Accept':'text/html,text/plain,text/markdown'},signal:AbortSignal.timeout(8000)},res=>{
 if([301,302,307,308].includes(res.statusCode)&&res.headers.location){
 res.destroy()
 try{resolve(publicDoc(new URL(res.headers.location,u),depth+1))}catch(e){reject(e)}
 return
 }
 if(res.statusCode!==200||!/^text\/(html|plain|markdown)/i.test(res.headers['content-type']||'')){res.destroy();return resolve('')}
 let text=''
 res.setEncoding('utf8')
 res.on('error',reject)
 res.on('data',chunk=>{text+=chunk;if(text.length>1000000){res.destroy();resolve('')}})
 res.on('end',()=>{
 let clean=text.replace(/<(script|style|svg|nav|footer|noscript|head)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim()
 resolve(/\b(mcp|model context protocol|claude code|codex plugin|agent skill)\b/i.test(clean)&&/\b(usage|example|tools|features|installation|getting started|how to|capabilities)\b/i.test(clean)?clean:'')
 })
 })
 req.on('error',reject)
 })
}
