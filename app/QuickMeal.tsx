"use client";
import {useState} from "react";
type Meal="아침"|"점심"|"저녁";
export type Entry={date:string;mealTime:Meal;prepared:number;actual:number;waste:number;target:number;menu:string};
export function QuickMeal({previous,pilot,date,rows,save,existing,practice}:{previous?:{mealTime:string;prepared:number;actual:number;target:number;menu?:string;waste:number|null}[];pilot?:boolean;practice?:boolean;date:string;rows:{meal:Meal;basis:number;menu:string}[];save:(entry:Entry)=>Promise<void>;existing:string[]}){
  const [msg,set]=useState(""),[busy,lock]=useState(false);
  const [index,choose]=useState(0);
  const row=rows[index];
  const prev=previous?.find(r=>r.mealTime===row.meal);
  return <section className="card prep-card">
    <h2>오늘 실측 입력 · {date}</h2>
    <label>끼니<select value={index} onChange={e=>{choose(Number(e.target.value));set("")}} disabled={busy}>
      {rows.map((r,i)=><option key={i} value={i}>{r.meal}</option>)}</select></label>
    {!pilot&&existing.includes(row.meal)?<p>이미 기록했습니다. 수정은 ‘기록 입력·수정’에서 해 주세요.</p>:
    <form key={index} onSubmit={async e=>{
      e.preventDefault();
      const data=new FormData(e.currentTarget);
      lock(true);
      try{
        await save({date,mealTime:row.meal,menu:String(data.get("menu")).trim()||"미입력",target:Number(data.get("target")),prepared:Number(data.get("prepared")),actual:Number(data.get("actual")),waste:pilot&&!data.get("waste")?NaN:Number(data.get("waste"))});
        set(pilot?"이 브라우저에 저장했습니다.":practice?"연습 완료 · 실제 저장되지 않습니다.":"저장 완료 · 내일부터 보정에 반영됩니다.");
      }catch{set(pilot?"기기 저장 공간을 확인하세요.":"저장 실패 · 로그인과 학교 권한을 확인하세요.");}
      finally{lock(false)}
    }}>
      <div className="form-grid three">
        <label>계획 인원<input name="target" type="number" defaultValue={prev?.target??row.basis} required min="1"/></label>
        <label>준비 인분<input data-tour="prepared" defaultValue={prev?.prepared??""} name="prepared" type="number" required min="1"/></label>
        <label>실제 식사 인원<input data-tour="actual" defaultValue={prev?.actual??""} name="actual" type="number" required min="1"/></label>
        <label>이 끼니 잔반(kg){pilot?" · 선택":""}<input data-tour="waste" defaultValue={prev?.waste??""} name="waste" type="number" required={!pilot} min="0" step="0.01"/></label>
        <label>식단<input name="menu" defaultValue={prev?.menu??row.menu}/></label>
      </div>
      <p>여러 날 합산한 수거량은 제외하세요. 미측정은 0으로 입력하지 마세요.</p>
      <button data-tour="storeMeal" disabled={busy}>{busy?"저장 중":pilot&&existing.includes(row.meal)?"이 끼니 기록 수정":"오늘 기록 저장"}</button>
    </form>}
    <p role="status">{msg}</p>
  </section>
}
