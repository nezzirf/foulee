// Petit serveur + navigateur sans fenêtre pour photographier le rendu. Usage : import { open } from './lib.mjs'
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process';
const TY={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.woff2':'font/woff2','.jpg':'image/jpeg','.png':'image/png','.thumb':'image/png','.webp':'image/webp','.gz':'application/octet-stream','.webmanifest':'application/json','.json':'application/json'};
export const sl=(ms)=>new Promise(r=>setTimeout(r,ms));
let num=0;
export async function open({pub,tests,url,w=1280,h=800,extra=[]}){
  const srv=http.createServer((q,s)=>{const p=decodeURIComponent(new URL(q.url,'http://x').pathname);const f=p.startsWith('/t/')?path.join(tests,p.slice(3)):path.join(pub,p==='/'?'index.html':p);fs.readFile(f,(e,b)=>{if(e){s.writeHead(404);return s.end()}s.writeHead(200,{'content-type':TY[path.extname(f)]??'application/octet-stream','cache-control':'no-store'});s.end(b)})});
  await new Promise(r=>srv.listen(0,'127.0.0.1',r)); const port=srv.address().port;
  const dir=path.join(tests,'edge-'+process.pid+'-'+(num++)); const p=spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',['--headless=new','--user-data-dir='+dir,'--remote-debugging-port=0','--no-first-run','--hide-scrollbars','--ignore-gpu-blocklist','--enable-gpu',`--window-size=${w},${h}`,...extra,'about:blank'],{stdio:['ignore','ignore','pipe']});
  const dbg=await new Promise((r,no)=>{let b='';p.stderr.on('data',d=>{b+=d;const m=b.match(/127\.0\.0\.1:(\d+)/);if(m)r(+m[1])});setTimeout(()=>no(new Error('navigateur muet')),15000)});
  let t;for(let i=0;i<30&&!t;i++){await sl(150);try{t=(await(await fetch(`http://127.0.0.1:${dbg}/json`)).json()).find(x=>x.type==='page')}catch{}}
  const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let id=0;const wait=new Map();
  ws.onmessage=(m)=>{const d=JSON.parse(m.data);if(d.id){wait.get(d.id)?.(d.result??d.error);wait.delete(d.id)}else if(d.method==='Runtime.exceptionThrown')console.log('EXC',d.params.exceptionDetails.exception?.description??d.params.exceptionDetails.text);else if(d.method==='Runtime.consoleAPICalled'&&d.params.type!=='debug')console.log('['+d.params.type+']',d.params.args.map(a=>a.value??a.description).join(' ').slice(0,1500));};
  const call=(method,params={})=>new Promise(r=>{wait.set(++id,r);ws.send(JSON.stringify({id,method,params}))});
  const ev=async(e)=>{const r=await call('Runtime.evaluate',{expression:e,awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result?.value};
  await call('Runtime.enable');await call('Page.enable');await call('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false});
  const base=`http://127.0.0.1:${port}`;
  const close=async()=>{try{await Promise.race([call('Browser.close'),sl(2000)])}catch{}p.kill();srv.close();await sl(300);try{fs.rmSync(dir,{recursive:true,force:true})}catch{}};
  const shot=async(file,clip)=>{const r=await call('Page.captureScreenshot',{format:/png$/.test(file)?'png':'jpeg',quality:88,...(clip?{clip:{...clip,scale:1}}:{})});fs.writeFileSync(file,Buffer.from(r.data,'base64'))};
  await call('Page.navigate',{url:base+url});
  return {base,call,ev,shot,close,sl};
}
