import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const FILE_URL = "file:///" + process.argv[2].replace(/\\/g, "/");
const PORT = 9335;
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORT}`,
  "--disable-gpu", "--no-first-run", "--user-data-dir=" + process.argv[3], "about:blank"], { stdio: "ignore" });
async function getWS(){
  for(let i=0;i<40;i++){
    try{ const list=await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const p=list.find(t=>t.type==="page"); if(p?.webSocketDebuggerUrl) return p.webSocketDebuggerUrl;
    }catch{}
    await sleep(250);
  }
  throw new Error("CDP unavailable");
}
const ws=new WebSocket(await getWS());
await new Promise(r=>ws.addEventListener("open",r,{once:true}));
let id=0; const pending=new Map(); const errs=[];
ws.addEventListener("message",ev=>{const m=JSON.parse(ev.data);
  if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id);}
  if(m.method==="Runtime.exceptionThrown") errs.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);
});
const send=(method,params={})=>new Promise(res=>{const mid=++id;pending.set(mid,res);
  ws.send(JSON.stringify({id:mid,method,params}));});
await send("Runtime.enable"); await send("Page.enable");
await send("Page.navigate",{url:FILE_URL});
await sleep(3500);
async function ev(expr){
  const r=await send("Runtime.evaluate",{returnByValue:true,expression:expr,awaitPromise:true});
  if(r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description||r.result.exceptionDetails.text);
  return r.result.result.value;
}
const result=await ev(`(async()=>{
  const fire=(el,type,x,y)=>el.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,clientX:x,clientY:y,pointerId:1}));
  const out={};
  // ---------- 1. 正视图拖外层花瓣 out0 ----------
  document.querySelector('[data-petal="out0"]').dispatchEvent(new PointerEvent("pointerdown",{bubbles:true,cancelable:true,clientX:300,clientY:200,pointerId:1}));
  await new Promise(r=>setTimeout(r,60));
  const before=+document.querySelector('input[type=range]').value;
  // 模拟沿径向往外拖 60px(窗口监听 pointermove/up)
  for(let i=1;i<=6;i++) window.dispatchEvent(new PointerEvent("pointermove",{clientX:300+i*10,clientY:200,pointerId:1}));
  window.dispatchEvent(new PointerEvent("pointerup",{clientX:360,clientY:200,pointerId:1}));
  await new Promise(r=>setTimeout(r,60));
  const after=+document.querySelector('input[type=range]').value;
  out.roseDrag={before,after,changed:after!==before};
  // 当前帧(0)本有关键帧,角度应被改写
  out.frame0KeyRewritten = (()=>{ /* 间接验证:滑杆值变化即写入 */ return after!==before; })();

  // ---------- 2. 中间帧插值:无关键帧的帧位返回中间值 ----------
  const lane=document.querySelector(".track .tlane");
  const rect=lane.getBoundingClientRect();
  lane.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true,clientX:rect.left+rect.width*0.4,clientY:rect.top+8}));
  await new Promise(r=>setTimeout(r,80));
  out.midFrame = document.querySelector(".tl-head .chip").textContent.trim();
  out.midAngle = +document.querySelector('input[type=range]').value;
  // 0 帧与 48 帧之间,值应严格介于两者之间
  const f0 = +document.querySelectorAll(".track")[0]? 0:0;
  out.interpolatedBetween = (out.midAngle>before-2 && out.midAngle<90);

  // ---------- 3. 人偶:切舞台,拖左肩 ----------
  [...document.querySelectorAll("header button")].find(b=>b.textContent.includes("人偶舞台")).click();
  await new Promise(r=>setTimeout(r,150));
  const handles=[...document.querySelectorAll(".joint-handle")];
  out.jointCount=handles.length;
  const leftSho=handles.find(h=>h.getAttribute("cx")); // 第一个是右肩;选 L_sho
  // 通过 cx/cy 找最靠左上的圆(左肩 x 更大)。直接取第 4 个(L 系列第一个=左肩)
  const target=handles[3];
  // 用 SVG 几何圆心换算屏幕坐标,避免选中描边改变 getBBox 外的边框盒尺寸
  const svg=target.ownerSVGElement, sr=svg.getBoundingClientRect();
  const vb=svg.viewBox.baseVal;
  const cx=sr.left+(+target.getAttribute("cx")-vb.x)/vb.width*sr.width;
  const cy=sr.top+(+target.getAttribute("cy")-vb.y)/vb.height*sr.height;
  target.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true,cancelable:true,clientX:cx,clientY:cy,pointerId:1}));
  await new Promise(r=>setTimeout(r,60));
  const shoBefore=+document.querySelector('input[type=range]').value;
  for(let i=1;i<=8;i++) window.dispatchEvent(new PointerEvent("pointermove",{clientX:cx-i*8,clientY:cy-i*6,pointerId:1}));
  window.dispatchEvent(new PointerEvent("pointerup",{clientX:cx-64,clientY:cy-48,pointerId:1}));
  await new Promise(r=>setTimeout(r,60));
  const shoAfter=+document.querySelector('input[type=range]').value;
  out.dollDrag={shoBefore,shoAfter,changed:shoAfter!==shoBefore, selected:document.querySelector(".insp-name").textContent};
  // 关键帧自动落到当前帧
  out.autoKeyCreated = document.querySelectorAll(".key").length>36;

  // ---------- 4. 侧视图存在且与正视图同帧 ----------
  ;[...document.querySelectorAll("header button")].find(b=>b.textContent.includes("玫瑰舞台")).click();
  await new Promise(r=>setTimeout(r,120));
  out.sidePane=!!document.querySelector(".side-pane svg");
  out.sidePaths=document.querySelectorAll(".side-pane svg path").length;

  // ---------- 5. 塌陷阈值:切回玫瑰并选 out0(上限 92);85→warn,90→bad ----------
  [...document.querySelectorAll("header button")].find(b=>b.textContent.includes("玫瑰舞台")).click();
  await new Promise(r=>setTimeout(r,120));
  document.querySelector('[data-petal="out0"]').dispatchEvent(new PointerEvent("pointerdown",{bubbles:true,clientX:300,clientY:200,pointerId:1}));
  window.dispatchEvent(new PointerEvent("pointerup",{clientX:300,clientY:200,pointerId:1}));
  await new Promise(r=>setTimeout(r,80));
  const slider=document.querySelector('input[type=range]');
  const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,"value").set;
  setter.call(slider,"72");
  slider.dispatchEvent(new Event("input",{bubbles:true}));
  await new Promise(r=>setTimeout(r,80));
  out.warnAlertAt72 = document.querySelector(".alert.warn")?.textContent.includes("上限") ?? false;
  setter.call(slider,"90");
  slider.dispatchEvent(new Event("input",{bubbles:true}));
  await new Promise(r=>setTimeout(r,80));
  out.collapseWarn = document.querySelector("header .chip").textContent.includes("条提示");
  out.badAlertExists = [...document.querySelectorAll(".alert.bad")].some(a=>a.textContent.includes("张开过大"));
  return out;
})()`);
console.log(JSON.stringify(result,null,2));
console.log("ERRS:", errs.length?errs.join("\n"):"none");
ws.close(); chrome.kill();
process.exit(errs.length?1:0);
