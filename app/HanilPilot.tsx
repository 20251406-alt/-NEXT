"use client";
import {useEffect,useState} from "react";
import {PrepPlanner} from "./PrepPlanner";
import type {Entry} from "./QuickMeal";

type Row=Omit<Entry,"waste">&{id:string;waste:number|null};
const key="hanil-pilot:meals";
function read():Row[]{
 const rows=JSON.parse(localStorage.getItem(key)??"[]");
 if(!Array.isArray(rows))throw new Error("Invalid records");
 return rows;
}
export function HanilPilot(){
 const [records,set]=useState<Row[]>([]);
 const [failed,warn]=useState(false);
 useEffect(()=>{
  function refresh(){
   try{set(read());warn(false)}catch{warn(true)}
  }
  queueMicrotask(refresh);
  window.addEventListener("storage",refresh);
  return ()=>window.removeEventListener("storage",refresh);
 },[]);
 async function save(entry:Entry){
  const id=entry.date+entry.mealTime;
  const next=[...read().filter(r=>r.id!==id),{...entry,id,waste:Number.isFinite(entry.waste)?entry.waste:null}];
  localStorage.setItem(key,JSON.stringify(next));
  set(next);
 }
 return <>{failed&&<p role="alert">기기 기록을 읽을 수 없습니다. 예측만 가능합니다.</p>}
  <PrepPlanner kitchen="한일고등학교" pilot records={records} save={failed?undefined:save}/>
 </>;
}
