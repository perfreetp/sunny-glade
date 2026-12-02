import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
const CHROME="C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT=9339;
const chrome=spawn(CHROME,["--headless=new",`--remote-debugging-port=${PORT}`,"--disable-gpu","--no-first-run",
  "--window-size=1440,960","--user-data-dir="+process.argv[3],"about:blank"],{stdio:"ignore"});
async function getWS(){for(let i=0;i<40;i++){try{const l=await(await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const p=l.find(t=>t.type==="page");if(p?.webSocketDebuggerUrl)return p.webSocketDebuggerUrl;}catch{}await sleep(250);}throw 0;}
const ws=new WebSocket(await getWS());
await new Promise(r=>ws.addEventListener("open",r,{once:true}));
let id=0;const pend=new Map();const errs=[];
ws.addEventListener("message",e=>{const m=JSON.parse(e.data);
  if(m.id&&pend.has(m.id)){pend.get(m.id)(m);pend.delete(m.id);}
  if(m.method==="Runtime.exceptionThrown")errs.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);});
const send=(method,params={})=>new Promise(res=>{const i=++id;pend.set(i,res);ws.send(JSON.stringify({id:i,method,params}));});
await send("Runtime.enable");await send("Page.enable");
await send("Page.navigate",{url:"file:///"+process.argv[2].replace(/\\/g,"/")});
await sleep(3500);
const r=await send("Runtime.evaluate",{returnByValue:true,expression:`(()=>{
  const g=document.querySelector('[data-petal="out0"]');
  const paths=[...g.querySelectorAll("path")].map(p=>({
    fill:p.getAttribute("fill"), fillOp:p.getAttribute("fill-opacity"),
    stroke:p.getAttribute("stroke"), dHead:p.getAttribute("d")?.slice(0,80),
    computedFill:getComputedStyle(p).fill, display:getComputedStyle(p).display,
    bbox:(()=>{try{const b=p.getBBox();return {x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height)};}catch(e){return String(e);}})()
  }));
  return { gClass:g.getAttribute("class"), childCount:g.children.length, paths };
})()`});
console.log(JSON.stringify(r.result.result.value,null,2));
console.log("ERRS:",errs.length?errs.join("\n"):"none");
ws.close();chrome.kill();
