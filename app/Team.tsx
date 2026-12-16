"use client";
import {useState,useEffect} from "react";
import {getSupabase} from "../lib/supabase/client";

export function AddMember(){
 const [message,set]=useState("");
 return <form className="card" onSubmit={async e=>{
  e.preventDefault();
  const email=String(new FormData(e.currentTarget).get("email")).trim();
  if(!confirm(email+" 계정에 이 학교의 급식 기록 조회·수정·삭제 권한을 줄까요?"))return;
  const {error}=await getSupabase()!.rpc("add_team_member",{member_email:email});
  set(error?error.message:"팀원을 추가했습니다. 팀원 화면에서 새로고침하세요.");
 }}>
 <h2>팀원 추가 · 학교 관리자 전용</h2><p>학교를 등록하지 않은 팀원의 인증된 이메일을 입력하세요.</p>
 <input aria-label="팀원 이메일" type="email" name="email" required/>
 <button className="primary">팀원 추가</button><p role="status">{message}</p></form>
}

export function useTeam<T>(id:string|undefined,kind:string,initial:T){
 const [value,set]=useState(initial);
 const [rev,version]=useState(-1);
 const [message,notify]=useState("");
 const [busy,lock]=useState(false);
 const [baseline,record]=useState("");
 const dirty=rev>=0 && baseline!==JSON.stringify(value);
 useEffect(()=>{
  if(!id)return;
  let active=true;
  void getSupabase()!.from("school_analysis").select("payload,revision").eq("school_id",id).eq("kind",kind).maybeSingle().then(({data,error})=>{
    if(!active)return;
    if(error){notify("공유 자료를 불러오지 못했습니다. DB 설정과 연결을 확인하세요.");return;}
    const v=data?.payload??initial;
    set(v);record(JSON.stringify(v));version(data?.revision??0);
  });
  return ()=>{active=false};
 },[id,kind,initial]);
 useEffect(()=>{
  if(!dirty)return;
  const warn=(e:BeforeUnloadEvent)=>e.preventDefault();
  window.addEventListener("beforeunload",warn);
  return ()=>window.removeEventListener("beforeunload",warn);
 },[dirty]);
 async function save(){
  lock(true);
  try{
   const table=getSupabase()!.from("school_analysis");
   const q=rev===0?table.insert({school_id:id,kind,payload:value}):table.update({payload:value,revision:rev+1}).eq("school_id",id).eq("kind",kind).eq("revision",rev);
   const {data,error}=await q.select("revision").maybeSingle();
   if(error||!data){notify("저장 실패: 팀원 변경 또는 연결 오류입니다. 입력을 복사한 뒤 메뉴를 다시 열어 확인하세요.");return}
   record(JSON.stringify(value));version(data.revision);notify("학교 공유 자료에 저장했습니다.");
  }finally{lock(false)}
 }
 const panel=id?<section className="card"><p>메뉴를 다시 열면 최신 자료가 표시됩니다. 이동 전 저장하세요. {kind==="prep"?"계산 기준만 공유하며 날짜별 시뮬레이션은 개인용입니다.":""}</p><button disabled={!dirty||busy} className="primary" onClick={save}>학교 자료 저장</button> <span role="status">{dirty?"미저장 변경 있음 · ":""}{message || (rev<0?"불러오는 중…":"")}</span></section>:null;
 return {value,set,panel,loaded:rev>=0};
}
