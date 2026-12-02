import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { writeFileSync } from "node:fs";
const CHROME="C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT=9338;
const chrome=spawn(CHROME,["--headless=new",`--remote-debugging-port=${PORT}`,"--disable-gpu","--no-first-run",
  "--window-size=1440,960","--user-data-dir="+process.argv[3],"about:blank"],{stdio:"ignore"});
async function getWS(){for(let i=0;i<40;i++){try{const l=await(await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const p=l.find(t=>t.type==="page");if(p?.webSocketDebuggerUrl)return p.webSocketDebuggerUrl;}catch{}await sleep(250);}throw 0;}
const ws=new WebSocket(await getWS());
await new Promise(r=>ws.addEventListener("open",r,{once:true}));
let id=0;const pend=new Map();
ws.addEventListener("message",e=>{const m=JSON.parse(e.data);if(m.id&&pend.has(m.id)){pend.get(m.id)(m);pend.delete(m.id);}});
const send=(method,params={})=>new Promise(res=>{const i=++id;pend.set(i,res);ws.send(JSON.stringify({id:i,method,params}));});
await send("Page.enable");await send("Runtime.enable");
await send("Page.navigate",{url:"file:///"+process.argv[2].replace(/\\/g,"/")});
await sleep(3500);
// 关掉帮助条,跳到中间帧,打开叠影,再截图
await send("Runtime.evaluate",{expression:`(()=>{
  const btn=[...document.querySelectorAll("button")].find(b=>b.textContent==="知道了"); if(btn)btn.click();
  const lane=document.querySelector(".track .tlane"), rc=lane.getBoundingClientRect();
  lane.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true,clientX:rc.left+rc.width*0.62,clientY:rc.top+8}));
  [...document.querySelectorAll("button")].find(b=>b.textContent.includes("叠影")).click();
})()`});
await sleep(600);
let shot=await send("Page.captureScreenshot",{format:"png"});
writeFileSync(process.argv[4],Buffer.from(shot.result.data,"base64"));
// 人偶舞台截图
await send("Runtime.evaluate",{expression:`[...document.querySelectorAll("header button")].find(b=>b.textContent.includes("人偶舞台")).click()`});
await sleep(500);
shot=await send("Page.captureScreenshot",{format:"png"});
writeFileSync(process.argv[5],Buffer.from(shot.result.data,"base64"));
ws.close();chrome.kill();
console.log("shots saved");
