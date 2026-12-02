import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
const CHROME="C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT=9336;
const chrome=spawn(CHROME,["--headless=new",`--remote-debugging-port=${PORT}`,"--disable-gpu","--no-first-run",
  "--user-data-dir="+process.argv[3],"about:blank"],{stdio:"ignore"});
async function getWS(){for(let i=0;i<40;i++){try{const l=await(await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const p=l.find(t=>t.type==="page");if(p?.webSocketDebuggerUrl)return p.webSocketDebuggerUrl;}catch{}await sleep(250);}throw 0;}
const ws=new WebSocket(await getWS());
await new Promise(r=>ws.addEventListener("open",r,{once:true}));
let id=0;const pend=new Map();
ws.addEventListener("message",e=>{const m=JSON.parse(e.data);if(m.id&&pend.has(m.id)){pend.get(m.id)(m);pend.delete(m.id);}});
const send=(method,params={})=>new Promise(res=>{const i=++id;pend.set(i,res);ws.send(JSON.stringify({id:i,method,params}));});
await send("Runtime.enable");await send("Page.enable");
await send("Page.navigate",{url:"file:///"+process.argv[2].replace(/\\/g,"/")});
await sleep(3500);
const r=await send("Runtime.evaluate",{returnByValue:true,expression:`(()=>{
  return {
    chip: document.querySelector("header .chip")?.textContent.trim(),
    alerts: [...document.querySelectorAll(".alert")].map(a=>({cls:a.className,text:a.textContent.slice(0,42)}))
  };
})()`});
console.log(JSON.stringify(r.result.result.value,null,2));
ws.close();chrome.kill();
