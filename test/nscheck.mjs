import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const FILE_URL = "file:///" + process.argv[2].replace(/\\/g, "/");
const PORT = 9334;
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORT}`,
  "--disable-gpu", "--no-first-run", "--user-data-dir=" + process.argv[3], "about:blank"], { stdio: "ignore" });

async function getWS(){
  for(let i=0;i<40;i++){
    try{
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = list.find(t=>t.type==="page");
      if(page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    }catch{}
    await sleep(250);
  }
  throw new Error("CDP unavailable");
}
const ws = new WebSocket(await getWS());
await new Promise(res=>ws.addEventListener("open",res,{once:true}));
let id=0; const pending=new Map();
ws.addEventListener("message",ev=>{ const m=JSON.parse(ev.data);
  if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id);} });
const send=(method,params={})=>new Promise(res=>{const mid=++id;pending.set(mid,res);
  ws.send(JSON.stringify({id:mid,method,params}));});
await send("Runtime.enable"); await send("Page.enable");
const errs=[];
ws.addEventListener("message",ev=>{ const m=JSON.parse(ev.data);
  if(m.method==="Runtime.exceptionThrown") errs.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);
  if(m.method==="Runtime.consoleAPICalled"&&m.params.type==="error") errs.push(m.params.args.map(a=>a.value||a.description).join(" "));
});
await send("Page.navigate",{url:FILE_URL});
await sleep(3500);
const r=await send("Runtime.evaluate",{returnByValue:true,expression:`(()=>{
  const g=document.querySelector('[data-petal="out0"]');
  const svg=document.querySelector("svg.stage-svg");
  const joint=document.querySelector(".joint-handle");
  return {
    appHTML: document.getElementById("app")?.innerHTML.slice(0,300) ?? "NO APP",
    gTag:g?.tagName ?? null, gNS:g?.namespaceURI ?? null, gOwner:!!g?.ownerSVGElement,
    svgNS:svg?.namespaceURI ?? null,
    jointTag:joint?.tagName ?? null, jointNS:joint?.namespaceURI ?? null, jointOwner:!!joint?.ownerSVGElement,
    pathNS:document.querySelector("svg path")?.namespaceURI ?? null
  };
})()`});
console.log(JSON.stringify(r.result.result.value,null,2));
console.log("ERRS:", errs.length? errs.join("\n"):"none");
ws.close(); chrome.kill();
