// node front.mjs : both addresses the apps know, answered on this computer. 8443 (TLS) and 8080 (plain, checks)
import https from 'node:https'; import http from 'node:http'; import {readFileSync} from 'node:fs'; import {form,home} from './form.mjs';
const st=JSON.parse(readFileSync(new URL('./students.json',import.meta.url))),PORT=+(process.env.PORTAL||4760);
https.createServer({key:readFileSync(new URL('./key.pem',import.meta.url)),cert:readFileSync(new URL('./cert.pem',import.meta.url))},(q,r)=>{
 if((q.headers.host||'').startsWith('emis.')){r.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store'});return r.end(q.url.startsWith('/result-processing')?form(st):q.url==='/'?home():'');}
 const u=http.request({host:'127.0.0.1',port:PORT,path:q.url,method:q.method,headers:q.headers},x=>{r.writeHead(x.statusCode,x.headers);x.pipe(r)});u.on('error',()=>{r.writeHead(502);r.end()});q.pipe(u);
}).listen(+(process.env.TLS||8443));
