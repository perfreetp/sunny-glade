import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
const CHROME="C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT=9337;
const chrome=spawn(CHROME,["--headless=new",`--remote-debugging-port=${PORT}`,"--disable-gpu","--no-first-run",
  "--user-data-dir="+process.argv[3],"about:blank"],{stdio:"ignore"});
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
const r=await send("Runtime.evaluate",{returnByValue:true,awaitPromise:true,expression:`(async()=>{
  const setSlider=(val)=>{const s=document.querySelector('input[type=range]');
    const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,"value").set;
    set.call(s,String(val)); s.dispatchEvent(new Event("input",{bubbles:true})); };
  const pick=(id)=>{document.querySelectorAll(".tree-item").forEach(el=>{if(el.textContent.includes(id))el.click();});};
  const out={};
  // 跳到第 48 帧(全开附近),选中外层1 拉到 90,再选内层1 拉到 80 -> 应触发顶住或塌陷
  const lane=document.querySelector(".track .tlane"); const rc=lane.getBoundingClientRect();
  lane.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true,clientX:rc.left+rc.width*0.8,clientY:rc.top+8}));
  await new Promise(r=>setTimeout(r,80));
  pick("外层花瓣 1"); setSlider(90); await new Promise(r=>setTimeout(r,60));
  pick("内层花瓣 1"); setSlider(80); await new Promise(r=>setTimeout(r,60));
  out.chip=document.querySelector("header .chip").textContent.trim();
  out.collideMarks=document.querySelectorAll(".warnmark").length;
  out.treeBangs=document.querySelectorAll(".tree-item .coll").length;
  // 切人偶舞台再切回,确认切换无异常且侧视图仍在
  [...document.querySelectorAll("header button")].find(b=>b.textContent.includes("人偶舞台")).click();
  await new Promise(r=>setTimeout(r,120));
  out.dollJoints=document.querySelectorAll(".joint-handle").length;
  [...document.querySelectorAll("header button")].find(b=>b.textContent.includes("玫瑰舞台")).click();
  await new Promise(r=>setTimeout(r,120));
  out.sideBack=!!document.querySelector(".side-pane svg");
  // 播放 10 帧确认播放循环不报错
  const play=[...document.querySelectorAll("button")].find(b=>b.textContent.includes("播放"));
  play.click(); await new Promise(r=>setTimeout(r,1400));
  out.frameAfterPlay=document.querySelector(".tl-head .chip").textContent.trim();
  return out;
})()`});
console.log(JSON.stringify(r.result.result.value,null,2));
console.log("ERRS:",errs.length?errs.join("\n"):"none");
ws.close();chrome.kill();process.exit(errs.length?1:0);
