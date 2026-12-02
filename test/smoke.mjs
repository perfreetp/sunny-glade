// Headless smoke test over CDP (no external deps beyond Node built-ins)
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const FILE_URL = "file:///" + process.argv[2].replace(/\\/g, "/");
const PORT = 9333;

const chrome = spawn(CHROME, [
  "--headless=new", `--remote-debugging-port=${PORT}`,
  "--disable-gpu", "--no-first-run", "--user-data-dir=" + process.argv[3],
  "about:blank"
], { stdio: "ignore" });

async function getWS(){
  for(let i=0;i<40;i++){
    try{
      const r = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await r.json();
      const page = list.find(t=>t.type==="page");
      if(page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    }catch{}
    await sleep(250);
  }
  throw new Error("CDP not available");
}

const wsUrl = await getWS();
const ws = new WebSocket(wsUrl);
await new Promise(res=>ws.addEventListener("open",res,{once:true}));

let id=0; const pending=new Map();
const events=[];
ws.addEventListener("message",ev=>{
  const m=JSON.parse(ev.data);
  if(m.id && pending.has(m.id)){ pending.get(m.id)(m); pending.delete(m.id); }
  else if(m.method) events.push(m);
});
function send(method,params={}){
  const mid=++id;
  return new Promise(res=>{ pending.set(mid,res); ws.send(JSON.stringify({id:mid,method,params})); });
}
await send("Runtime.enable");
await send("Page.enable");
await send("Log.enable");
const errors=[];
setInterval(()=>{
  while(events.length){
    const e=events.shift();
    if(e.method==="Runtime.exceptionThrown")
      errors.push("EXCEPTION: "+(e.params.exceptionDetails.exception?.description||e.params.exceptionDetails.text));
    if(e.method==="Runtime.consoleAPICalled" && e.params.type==="error")
      errors.push("CONSOLE: "+e.params.args.map(a=>a.value||a.description||"").join(" "));
    if(e.method==="Log.entryAdded" && e.params.entry.level==="error")
      errors.push("LOG: "+e.params.entry.text);
  }
},50);

await send("Page.navigate",{url:FILE_URL});
await sleep(4000); // wait for CDN modules + render

async function evalJs(expr){
  const r=await send("Runtime.evaluate",{expression:expr,returnByValue:true,awaitPromise:true});
  if(r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails.exception?.description||r.result.exceptionDetails.text));
  return r.result.result.value;
}

let report;
try{
report = await evalJs(`(async()=>{
  const out={};
  out.appMounted = !!document.querySelector(".layout");
  out.headerButtons = [...document.querySelectorAll("header button")].map(b=>b.textContent);
  out.allButtons = [...document.querySelectorAll("button")].slice(0,12).map(b=>b.textContent);
  out.treeItems = document.querySelectorAll(".tree-item").length;
  out.tracks = document.querySelectorAll(".track").length;
  out.keysOnTracks = document.querySelectorAll(".key").length;
  out.svgPaths = document.querySelectorAll("svg path").length;
  // 切换人偶舞台
  [...document.querySelectorAll("header button")].find(b=>b.textContent.includes("人偶舞台")).click();
  await new Promise(r=>setTimeout(r,150));
  out.joints = document.querySelectorAll(".joint-handle").length;
  out.bones = document.querySelectorAll(".bone").length;
  // 回玫瑰,拖时间指针到中间帧,验证插值产生中间形态
  [...document.querySelectorAll("header button")].find(b=>b.textContent.includes("玫瑰舞台")).click();
  await new Promise(r=>setTimeout(r,100));
  const angleAt0 = document.querySelector(".insp-name")?.textContent;
  // 选中外层花瓣1
  document.querySelector('[data-petal="out0"]').dispatchEvent(new PointerEvent("pointerdown",{bubbles:true,clientX:300,clientY:200}));
  await new Promise(r=>setTimeout(r,50));
  out.selectedName = document.querySelector(".insp-name")?.textContent;
  // 跳帧:在时间轴轨道中部点击
  const lane=document.querySelector(".track .tlane");
  const rect=lane.getBoundingClientRect();
  lane.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true,clientX:rect.left+rect.width*0.5,clientY:rect.top+10}));
  await new Promise(r=>setTimeout(r,100));
  out.frameText = document.querySelector(".tl-head .chip")?.textContent.trim();
  out.rangeValue = document.querySelector('input[type=range]')?.value;
  // 滑杆改角度 -> 应在当前帧自动生成关键帧
  const slider=document.querySelector('input[type=range]');
  const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,"value").set;
  setter.call(slider, "80");
  slider.dispatchEvent(new Event("input",{bubbles:true}));
  await new Promise(r=>setTimeout(r,100));
  out.keyCountAfterWrite = document.querySelectorAll(".key").length;
  out.warningChip = document.querySelector("header .chip")?.textContent.trim();
  // 叠影开关
  [...document.querySelectorAll("button")].find(b=>b.textContent.includes("叠影")).click();
  await new Promise(r=>setTimeout(r,100));
  out.ghostEls = document.querySelectorAll(".ghost").length;
  // 定型预览
  [...document.querySelectorAll("button")].find(b=>b.textContent.includes("定型预览")).click();
  await new Promise(r=>setTimeout(r,100));
  out.dryBanner = !!document.querySelector(".dry-banner");
  out.sliderDisabled = document.querySelector('input[type=range]')?.disabled;
  // 造型组保存
  [...document.querySelectorAll("button")].find(b=>b.textContent.includes("造型组")).click();
  await new Promise(r=>setTimeout(r,100));
  document.querySelector(".modal input[type=text]").value="测试姿态组";
  [...document.querySelectorAll(".modal button")].find(b=>b.textContent.includes("保存当前姿态")).click();
  await new Promise(r=>setTimeout(r,100));
  out.setCards = document.querySelectorAll(".set-card").length;
  out.localStored = !!localStorage.getItem("sugar-pose-sets-v1");
  // 角度明细表
  [...document.querySelectorAll(".modal button")].find(b=>b.textContent.includes("角度明细表")).click();
  await new Promise(r=>setTimeout(r,100));
  out.angleTableRows = document.querySelectorAll("table.angles tbody tr").length;
  return out;
})()`);
}catch(e){ report={EVAL_ERROR:String(e.message||e)}; }

while(events.length){
  const e=events.shift();
  if(e.method==="Runtime.exceptionThrown")
    errors.push("EXCEPTION: "+(e.params.exceptionDetails.exception?.description||e.params.exceptionDetails.text));
  if(e.method==="Runtime.consoleAPICalled" && e.params.type==="error")
    errors.push("CONSOLE: "+e.params.args.map(a=>a.value||a.description||"").join(" "));
  if(e.method==="Log.entryAdded" && e.params.entry.level==="error")
    errors.push("LOG: "+e.params.entry.text);
}
console.log(JSON.stringify(report,null,2));
console.log("ERRORS:", errors.length? "\n"+errors.join("\n") : "none");
ws.close(); chrome.kill();
process.exit(errors.length?1:0);
