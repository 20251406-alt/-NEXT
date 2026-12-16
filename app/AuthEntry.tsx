"use client";

import { useEffect, useState, type ReactNode } from "react";
import { getSupabase, hasSupabaseConfig } from "../lib/supabase/client";
import { loadContext, signInWithGoogle } from "../lib/supabase/live-service";
import type { LiveContext } from "../lib/live-types";
import {GuideButton} from "./GuideButton";
import { PrepPlanner } from "./PrepPlanner";
import { LiveApp } from "./LiveApp";

type Mode = "선택" | "데모" | "운영";

export function AuthEntry({ demo }: { demo: ReactNode }) {
  const [mode, setMode] = useState<Mode>("선택");
  const [context, setContext] = useState<LiveContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy,setBusy]=useState(false);
  const [signup,setSignup]=useState(false);
  const [notice,setNotice]=useState("");
  const [access,openAccess]=useState("");
  const configured = hasSupabaseConfig();

  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    queueMicrotask(() => {
      const saved =
        (localStorage.getItem("geupsik-next-mode") as Mode | null) || "선택";
      setMode(saved==="데모"?"선택":saved);
      if (saved !== "운영" || !configured) {
        setLoading(false);
        return;
      }
      const supabase = getSupabase();
      loadContext()
        .then(setContext)
        .catch((e) =>
          setError(
            e instanceof Error
              ? e.message
              : "로그인 정보를 확인하지 못했습니다.",
          ),
        )
        .finally(() => setLoading(false));
      const { data } = supabase!.auth.onAuthStateChange((_event, session) => {
        if (!session) setContext(null);
        else setTimeout(() => { void loadContext().then(setContext).catch(() => setContext(null)); },0);
      });
      unsubscribe = () => data.subscription.unsubscribe();
    });
    return () => unsubscribe?.();
  }, [configured]);

  const choose = (next: Mode) => {
    localStorage.setItem("geupsik-next-mode", next);
    setMode(next);
    setLoading(false);
  };
  const login = async () => {
    try {
      setError("");
      localStorage.setItem("geupsik-next-mode", "운영");
      await signInWithGoogle();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Google 로그인을 시작하지 못했습니다.",
      );
    }
  };
  if (loading)
    return (
      <main className="loading">
        <div className="loader" />
        <b>로그인 상태 확인 중</b>
        <span>안전하게 사용자 정보를 확인하고 있습니다.</span>
      </main>
    );
  if (mode === "데모")
    return (
      <>
        <div className="mode-ribbon demo-mode">
          <b>데모 체험 모드</b>
          <span>이 브라우저에만 저장됩니다.</span>
          <button onClick={() => choose("선택")}>로그인 화면으로</button>
        </div>
        {demo}
      </>
    );
  if (mode === "운영" && context)
    return (
      <LiveApp
        context={context}
        onContext={setContext}
        onExit={() => choose("선택")}
      />
    );
  if(!access && !error) return <PrepPlanner kitchen="한일고등학교" open={openAccess}/>;
  return (
    <main className="auth-screen">
      <section className="auth-hero">
        <span className="auth-kicker">기후위기 × 학교 급식 데이터</span>
        <h1>급식 NEXT</h1>
        <p>오늘의 데이터를, 내일의 지속가능한 급식으로.</p>
        <div className="auth-problem">
          <b>필요 이상으로 준비되는 급식과 잔반을 줄입니다.</b>
          <span>
            메뉴·날씨·학사일정과 유사 학교의 익명 기록을 함께 참고해 식수 인원을
            예측하세요.
          </span>
        </div>
        <div className="auth-features">
          <div>
            <b>01</b>
            <span>급식 기록 관리</span>
          </div>
          <div>
            <b>02</b>
            <span>데이터 기반 예측</span>
          </div>
          <div>
            <b>03</b>
            <span>학교 간 안전한 공유</span>
          </div>
        </div>
      </section>
      <section className="auth-panel">
        <div className="logo auth-logo">N</div>
        <button className="ghost" onClick={()=>{openAccess("");setError("")}}>← 준비량 보기</button><GuideButton topic="학교 등록"/><h2>{access==="기록"?"급식 기록 확인":"학교 담당자 로그인"}</h2>
        <p>같은 학교로 연결한 계정끼리 급식 기록을 공유합니다.</p>
        {configured && <form style={{display:"grid",gap:12,width:"100%"}} onSubmit={async e=>{
          e.preventDefault();
          const form=new FormData(e.currentTarget);
          const credentials={email:String(form.get("email")).trim(),password:String(form.get("password"))};
          setBusy(true);setError("");setNotice("");
          try {
            const auth=getSupabase()!.auth;
            const result=signup?await auth.signUp(credentials):await auth.signInWithPassword(credentials);
            if(result.error){setError(signup?"가입 정보를 확인하거나 잠시 뒤 다시 시도하세요.":"이메일과 비밀번호, 이메일 인증 여부를 확인하세요.");return;}
            if(!result.data.session){setNotice("받은 메일의 인증 링크를 누른 뒤 이 화면에서 로그인하세요.");setSignup(false);return;}
            localStorage.setItem("geupsik-next-mode","운영");
            window.location.reload();
          }catch{setError("서버에 연결하지 못했습니다.");}finally{setBusy(false);}
        }}>
          <label>이메일<input name="email" type="email" autoComplete="email" required /></label>
          <label>비밀번호<input name="password" type="password" minLength={signup?8:1} autoComplete={signup?"new-password":"current-password"} required /></label>
          {signup && <small>비밀번호는 8자 이상으로 설정하세요.</small>}
          <button className="primary" disabled={busy}>{busy?"처리 중…":signup?"가입하기":"이메일로 로그인"}</button>
          <button type="button" className="ghost" disabled={busy} onClick={()=>{setSignup(!signup);setError("");setNotice("")}}>{signup?"로그인으로 돌아가기":"새 계정 만들기"}</button>
          <span role="status">{notice}</span>
        </form>}
        {error && (
          <div className="alert red" role="alert">
            {error}
          </div>
        )}
        {!configured && (
          <div className="alert amber" role="alert">
            이메일 로그인을 사용하려면 Supabase 인증 설정이 필요합니다. 현재는
            데모 모드로 이용할 수 있습니다.
          </div>
        )}
        {configured && process.env.NEXT_PUBLIC_GOOGLE_LOGIN === "true" && <button
          className="google-button"
          disabled={!configured}
          onClick={login}
        >
          <span>G</span>Google 계정으로 로그인
        </button>}
        <button className="ghost demo-enter" onClick={() => choose("데모")}>
          데모로 둘러보기
        </button>
        <small>
          운영 모드에서는 다른 학교 담당자의 개인정보를 볼 수 없습니다.
        </small>
      </section>
    </main>
  );
}
