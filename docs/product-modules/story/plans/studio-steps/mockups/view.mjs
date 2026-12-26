import http from 'node:http'; import { readFileSync } from 'node:fs';
const dir = process.argv[2] + '/project/';
const rt = `window.DCLogic=class{constructor(p){this.props=p||{};this.state={}}setState(x){this.state={...this.state,...x};window.__draw()}};
const cache={},inst={};
async function load(n){if(cache[n])return cache[n];const d=new DOMParser().parseFromString(await (await fetch('/raw/'+n)).text(),'text/html');const x=d.querySelector('x-dc');const h=x.querySelector('helmet');h.remove();if(!window.__h){window.__h=1;document.head.append(...h.childNodes)}
const C=new Function('DCLogic',d.querySelector('[data-dc-script]').textContent+';return Component')(DCLogic);const c=cache[n]={C,nodes:[...x.childNodes]};for(const i of x.querySelectorAll('dc-import'))await load(i.getAttribute('name'));return c}
const miss=new Set();const get=(s,p)=>{if(p==='true')return true;if(p==='false')return false;let v=s;for(const k of p.split('.')){v=v==null?undefined:v[k]}if(v===undefined)miss.add(p);return v};
const val=(s,t)=>{const m=t.match(/^\\{\\{\\s*([^}]+?)\\s*\\}\\}$/);return m?get(s,m[1]):t.replace(/\\{\\{\\s*([^}]+?)\\s*\\}\\}/g,(_,p)=>get(s,p))};
function walk(nodes,s,path,out){[...nodes].forEach((n,i)=>{const key=path+'/'+i;if(n.nodeType===3){out.append(document.createTextNode(val(s,' '+n.data).slice(1)));return}if(n.nodeType!==1)return;const t=n.localName;
if(t==='sc-if'){if(val(s,n.getAttribute('value')))walk(n.childNodes,s,key,out);return}
if(t==='sc-for'){(val(s,n.getAttribute('list'))||[]).forEach((it,j)=>walk(n.childNodes,{...s,[n.getAttribute('as')]:it,$index:j},key+'.'+j,out));return}
if(t==='dc-import'){const p={};for(const a of n.attributes)if(!/^(name|hint-size)$/.test(a.name))p[a.name.replace(/-(.)/g,(_,c)=>c.toUpperCase())]=val(s,a.value);const d=document.createElement('div');d.style.cssText='width:100%';out.append(d);comp(n.getAttribute('name'),p,key,d);return}
const e=n.namespaceURI.includes('svg')?document.createElementNS(n.namespaceURI,t):document.createElement(t);for(const a of n.attributes){const v=val(s,a.value);if(/^onclick$/i.test(a.name))e.onclick=v;else if(/^onchange$/i.test(a.name))e.onchange=v;else e.setAttribute(a.name,v)}walk(n.childNodes,s,key,e);out.append(e)})}
function comp(n,p,key,out){const c=cache[n];const k=key+':'+n;const o=inst[k]||(inst[k]=new c.C(p));o.props=p;walk(c.nodes,o.renderVals(),k,out)}
const root=decodeURIComponent(location.pathname.slice(1));await load(root);window.__draw=()=>{document.body.replaceChildren();comp(root,{},'',document.body)};window.__draw();window.__miss=miss;`;
http.createServer((q, r) => { const p = decodeURIComponent(q.url.split('?')[0]); r.setHeader('content-type', 'text/html; charset=utf-8'); try { if (p.startsWith('/raw/')) return r.end(readFileSync(dir + p.slice(5).replace(/[^\w.-]/g, '') + '.dc.html')); r.end('<!doctype html><meta charset="utf-8"><body><script type="module">' + rt + '</script>'); } catch { r.statusCode = 404; r.end('no'); } }).listen(4599, '127.0.0.1');
