"use client";
import {useEffect,useRef,useState,lazy,Suspense} from "react";
import {lessons,type Step} from "./lessons";
import "./guide.css";
const Practice=lazy(()=>import("./Practice"));
const key="geupsik-guide-seen";
type Mode="welcome"|"choose"|"run"|"done";
export default function Guide(){
 const [mode,show]=useState<Mode>();
 const [topic,choose]=useState("주요 기능");
 const [i,step]=useState(0);
 const [retry,restart]=useState(0);
 const [skipped,skip]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null);
 const steps=lessons[topic];
 useEffect(()=>{
   const launch=(e:Event)=>{
    const name=(e as CustomEvent<string>).detail;
    choose(Object.hasOwn(lessons,name)?name:name==="외부 데이터"?"데이터 공유함":"주요 기능");
    show("choose");
   };
   window.addEventListener("meal-guide",launch);
   let seen=false;
   try{seen=!!localStorage.getItem(key)}catch{}
   const observer=new MutationObserver(check);
   function check(){
    if(process.env.NEXT_PUBLIC_MULTI_SCHOOL==="true"&&!seen&&document.querySelector("[data-first]")){
      observer.disconnect();seen=true;show(m=>m??"welcome");
    }
   }
   if(!seen){observer.observe(document.body,{childList:true,subtree:true});check()}
   return ()=>{observer.disconnect();window.removeEventListener("meal-guide",launch)}
 },[]);
 const active=!!mode;
 useEffect(()=>{
  if(!active)return;
  const el=dialog.current!;
  const old=document.body.style.overflow;
  document.body.style.overflow="hidden";el.showModal();
  return ()=>{el.close();document.body.style.overflow=old};
 },[active]);
 function mark(value:string){try{if(localStorage.getItem(key)!=="completed")localStorage.setItem(key,value)}catch{}}
 function stop(){mark(mode==="done"&&!skipped?"completed":"seen");show(undefined)}
 function start(name:string){mark("seen");choose(name);step(0);skip(false);restart(0);show("run")}
 function move(n:number,reset=false){
  if(n>=steps.length){mark(skipped||reset?"seen":"completed");show("done");return}
  if(reset)restart(x=>x+1);
  step(n);
 }
 if(!mode)return null;
 return <dialog aria-label="급식 NEXT 사용법 안내" className="gd" ref={dialog} onCancel={e=>{e.preventDefault();stop()}}>
  {mode==="run"?<Coach key={topic+retry} topic={topic} steps={steps} index={i} back={()=>move(i-1,true)} advance={()=>move(i+1)} skip={()=>{skip(true);move(i+1,true)}} close={stop} replay={()=>start(topic)}/>:
   <div className="gd-center"><section className="gd-card">
    <small>급식 NEXT　/　사용법 안내</small>
    {mode==="welcome"?<>
     <h2>처음 사용하시나요? 주요 기능을 안내해 드릴까요?</h2>
     <p>내일 예상 식수을 확인하고 오늘 식사 인원을 입력해 보세요. 연습 내용은 학교에 저장되지 않아요.</p>
     <button className="go" onClick={()=>start("주요 기능")}>사용법 배우기</button><button onClick={stop}>나중에 하기</button>
    </>:mode==="choose"?<>
     <h2>무엇을 연습할까요?</h2><p>연습 중 입력한 값은 실제 기록에 남지 않아요.</p>
     <button className="go" onClick={()=>start("주요 기능")}>주요 기능 전체 배우기</button>
     {topic!=="주요 기능"&&<button onClick={()=>start(topic)}>이 기능 사용법 배우기 · {topic==="준비량 계산"?"예상 식수":topic}</button>}
     <div className="gd-list">{Object.keys(lessons).filter(t=>(process.env.NEXT_PUBLIC_MULTI_SCHOOL==="true"||["준비량 계산","급식 기록"].includes(t))&&t!==topic&&t!=="주요 기능").map(t=><button key={t} onClick={()=>start(t)}>{t==="준비량 계산"?"예상 식수":t}</button>)}</div>
     <button onClick={stop}>종료</button>
    </>:<>
     <h2>{skipped?"안내를 마쳤어요":"축하합니다! 연습을 마쳤어요."}</h2>
     <p>연습 자료는 사라지고 원래 화면으로 돌아갑니다. 언제든 사용법 안내에서 다시 연습할 수 있어요.</p>
     <button className="go" onClick={stop}>시작하기</button><button onClick={()=>show("choose")}>다른 기능 배우기</button>
    </>}
   </section></div>}
 </dialog>
}

type Props={topic:string;steps:Step[];index:number;back:()=>void;advance:()=>void;skip:()=>void;close:()=>void;replay:()=>void};
function Coach({topic,steps,index,back,advance,skip,close,replay}:Props){
 const surface=useRef<HTMLDivElement>(null),ring=useRef<HTMLDivElement>(null),card=useRef<HTMLElement>(null);
 const [missing,warn]=useState(false);
 const [id,title,copy,action]=steps[index];
 useEffect(()=>{
  const root=surface.current!,spot=ring.current!,box=card.current!;
  let disposed=false,locked=false,frame=0,delay=0,timeout=0;
  let target:HTMLElement|null=null;
  const find=(name:string)=>root.querySelector<HTMLElement>('[data-tour="'+name+'"]');
  const allowed=new Set(["storeMeal","predict","update"]);
  // Restrict practice to the current control, even for keyboard/implicit submissions.
  const block=(e:Event)=>{e.preventDefault();e.stopImmediatePropagation()};
  function guard(e:Event){
   if(cursor<index&&target&&(e.type!=="submit"||allowed.has(steps[cursor][0])))return;
   const node=e.target as HTMLElement;
   if(e.type==="submit"){
    if(!target||!allowed.has(id)||target.closest("form")!==node)block(e);
    return;
   }
   if(!target||!action||!target.contains(node)||locked){block(e);return}
   if(e.type==="click"&&action==="click"){
     if(allowed.has(id)&&!target.closest("form")?.checkValidity())return;
     finish();
   }
   if(e.type==="input"||e.type==="compositionend"){
    if((e as InputEvent).isComposing)return;
    clearTimeout(delay);
    const input=node as HTMLInputElement;
    if(input.value.trim()===action&&input.validity.valid)delay=window.setTimeout(finish,260);
   }
  }
  function finish(){
    if(disposed||locked)return;
    locked=true;
    if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
    delay=window.setTimeout(()=>{if(!disposed)advance()},60);
  }
  function keyboard(e:KeyboardEvent){
    if(e.key==="Enter"&&action!=="click")block(e);
  }
  root.addEventListener("keydown",keyboard,true);
  for(const name of ["click","input","compositionend","submit"])root.addEventListener(name,guard,true);
  // Reconstruct the preceding practice state for Back and Skip, never on the live app.
  let cursor=Number(root.dataset.cursor||0);
  const begin=performance.now();
  function position(){
   if(disposed)return;
   frame=requestAnimationFrame(position);
   const viewport=window.visualViewport;
   const h=viewport?.height??innerHeight,w=viewport?.width??innerWidth;
   const top=viewport?.offsetTop??0,left=viewport?.offsetLeft??0;
   if(!target?.isConnected)target=null;
   if(!target){
    if(performance.now()-begin>7000){cancelAnimationFrame(frame);warn(true);return}
    if(cursor<index){
      const [prev,,,act]=steps[cursor];
      const el=find(prev);
      if(act&&!el)return;
      if(el&&act){
        target=el;
        if(act==="click"){
          // During replay use only the same isolated forms as during practice.
          el.click();
        }else{
          const proto=el instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;
          Object.getOwnPropertyDescriptor(proto,"value")?.set?.call(el,act);
          el.dispatchEvent(new Event("input",{bubbles:true}));
        }
        target=null;
      }
      root.dataset.cursor=String(++cursor);
      return;
    }
    const el=find(id);
    if(!el||!el.getClientRects().length)return;
    target=el;
    root.dataset.cursor=String(index+1);
    el.inert=false;
    if(action==="click"&&el.tagName==="SUMMARY")(el.parentElement as HTMLDetailsElement).open=false;

    root.querySelectorAll<HTMLElement>("button,input,select,textarea,summary,a").forEach(x=>{x.inert=x!==el;x.tabIndex=x===el?0:-1});
    el.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"});
    box.scrollTop=0;
    if(action==="click")el.focus({preventScroll:true});else box.focus({preventScroll:true});
   }

   const rect=target.getBoundingClientRect();
   const pad=5;
   const x=Math.max(left+4,rect.left-pad),y=rect.top-pad;
   const width=Math.min(rect.right+pad,left+w-4)-x,height=rect.height+pad*2;
   box.style.width=Math.min(w-20,360)+"px";
   const below=top+h-y-height-14,above=y-top-14;
   const space=Math.max(above,below);
   if(space<Math.min(245,h*.47)&&rect.height<h*.55){
     const offset=rect.top-top-12;
     const parent=target.closest<HTMLElement>(".modal")??root;
     if(Math.abs(offset)>2)parent.scrollTop+=offset;
   }
   if(y<top-5||y+height>top+h+5)target.scrollIntoView({block:"center",behavior:"instant"});
   Object.assign(spot.style,{left:x+"px",top:y+"px",width:width+"px",height:height+"px",visibility:"visible"});
   box.style.maxHeight=Math.max(60,space-6)+"px";
   const bh=box.offsetHeight;
   Object.assign(box.style,{left:Math.min(left+w-box.offsetWidth-10,Math.max(left+10,x+width/2-box.offsetWidth/2))+"px",top:(below>=above?y+height+10:y-bh-10)+"px",visibility:"visible"});
  }
  timeout=window.setTimeout(position,0);
  return ()=>{
   disposed=true;cancelAnimationFrame(frame);clearTimeout(timeout);clearTimeout(delay);
   root.removeEventListener("keydown",keyboard,true);
   for(const name of ["click","input","compositionend","submit"])root.removeEventListener(name,guard,true);
   spot.style.visibility=box.style.visibility="hidden";
  };
 },[id,index,steps,action,advance]);
 return <>
  <div className="gd-surface" ref={surface}><Suspense fallback={<p>연습 화면 준비 중…</p>}><Practice topic={topic}/></Suspense></div>
  <div className="gd-spot" ref={ring}/>
  <section className="gd-card gd-coach" ref={card} tabIndex={-1} aria-live="polite">
   <div><small>저장 없는 연습　{index+1} / {steps.length}</small><button onClick={close}>종료</button></div>
   <progress value={index+1} max={steps.length}/>
   <h2>{title}</h2><p>{copy}</p>
   <footer><button disabled={!index} onClick={back}>이전</button><button onClick={skip}>건너뛰기</button>{!action&&<button className="go" onClick={advance}>{index===steps.length-1?"마치기":"다음"}</button>}</footer>
  </section>
  {missing&&<div className="gd-center"><section className="gd-card"><h2>화면을 불러오지 못했어요</h2><button onClick={replay}>다시 시작</button><button onClick={close}>종료</button></section></div>}
 </>
}
