"use client";
export function GuideButton({topic,first}:{topic:string;first?:boolean}){
 return <button type="button" data-help={topic} data-first={first||undefined} className="guide-launch" onClick={()=>window.dispatchEvent(new CustomEvent("meal-guide",{detail:topic}))}>{first?"사용법 안내":"이 기능 사용법 배우기"}</button>
}
