"use client";
import {menuPreference} from "../lib/menu-preference";
import {GuideButton} from "./GuideButton";
import "./kitchen.css";
import {QuickMeal,type Entry} from "./QuickMeal";
import {kitchenMode,reason} from "../lib/kitchen-mode";
import {fit} from "../lib/meal-fit";
import {useTeam} from "./Team";

import { useEffect, useMemo, useState } from "react";
import { HANIL_APRIL_DAILY, HANIL_APRIL_MEAL_SURVEY } from "../lib/hanil-april-2026";

// 준비량 계산
// ① 예상 식사 인원 = 계획 식수 − 원인별 결식 인원 (운동장, 저녁 매점, 외출·귀성)
// ② 여유분 = z × 오차(σ). σ는 학생 개개인의 무작위 결식과 가정값이 틀릴 수 있는 정도를 합친 값
// ③ 준비 인분 = 예상 식사 인원 + 여유분 (계획 식수를 넘지 않음)
// ④ 선호도가 기준보다 낮은 끼니는 1인분 조리량을 줄임 (4월 잔반 분석에서 구한 값)

type Meal = "아침" | "점심" | "저녁";
const MEALS: Meal[] = ["아침", "점심", "저녁"];

type Settings = {
  basis: Record<Meal, number>; // 평일 계획 식수
  weekendLunch: number; // 주말 점심 계획 식수
  perGame: number; // 경기 1건당 밥을 거르는 인원
  rainCancelMm: number; // 이만큼 비가 오면 경기 취소로 봄
  storeSkipAt100: number; // 매점 지수 100일 때 저녁을 거르는 인원 (임시 가정값)
  paramUncPct: number; // 가정값으로 센 결식 인원이 틀릴 수 있는 정도 (%)
  shortRiskPct: number; // 모자랄 확률 (%)
  prefRef: number; // 선호도 기준 (4월 평균)
  gramsPerPoint: number; // 선호도 1점 낮을 때 1인 1끼에서 더 남는 양 (g)
  servingG: number | null; // 1인분 무게 (g)
};

type Conditions = Partial<Record<"seniors"|"storeLunch"|"storeDinner"|"lunchGames"|"dinnerGames"|"rain"|"store"|Meal| `plan${Meal}` | `pref${Meal}`,number>> & {event?:string;menuLunch?:string;menuDinner?:string};
// Only school-approved aggregate defaults belong in this public bundle.
const pilotMenus:Record<string,string[]>={
  "2026-12-17":[
    "현미찹쌀밥 · 부추달걀국 · 두부팽이버섯두루치기 · 돼지갈비떡찜 · 미니애플코로넷 · 배추김치 · 바나나",
    "친환경강황밥 · 차돌두부청국장찌개 · 청포묵김무침 · 콩나물불고기 · 매생이새우전 · 배추김치 · 밤요거트",
    "친환경찰보리밥 · 우렁된장국 · 꽃맛살콘마요 · 그릴소시지야채볶음 · 고추장닭다리살구이 · 깍두기"
  ],
  "2026-12-18":[
    "차조밥 · 전복살미역국 · 고추장멸치볶음 · 훈제오리양배추볶음 · 보쌈김치 · 사과 · 고칼슘글레이즈츄잉도넛",
    "흑미밥 · 팽이미소장국 · 치커리무침 · 로제감자옹떡 · 간장파닭강정 · 깍두기 · 한라봉",
    "닭가슴살카레볶음밥 · 부대햄볶음 · 미니새송이버섯조림 · 분식집떡꼬치 · 오이소박이 · 자오복주스"
  ],
  "2026-12-19":[
    "친환경백미밥 · 원조장터순대국밥 · 양파어묵볼조림 · 연두부&간장 · 배추김치 · 방울토마토 · 꿀고구마파이",
    "친환경찰보리밥 · 강릉짬뽕순두부 · 모듬열대과일 · 토마토달걀볶음 · 누룽지찹쌀꿔바로우 · 배추김치",
    "칼슘기장밥 · 아욱된장국 · 시금치무침 · 단호박고로케&할리피뇨갈릭마요 · 고추장삼겹살 · 배추김치"
  ],
  "2026-12-20":[
    "소고기야채죽 · 톡톡토네이도소시지 · 깍두기 · 귤 · 원조감자빵 · 첵스초코&우유",
    "친환경백미밥 · 낙지수제비국 · 도토리묵무침 · 백고추등심잡채&꽃빵 · 배추김치 · 가마보꼬야채어묵바",
    "흑미밥 · 쇠고기배추국 · 마라로제찜닭 · 대파고기만두 · 리코타황도샐러드 · 배추김치"
  ],
  "2026-12-21":["친환경찰보리밥 · 경상도식소고기뭇국 · 수제건파래볶음 · 숙주돼지고기볶음 · 배추김치 · 사과 · 잔망루피초코링요거트"]
};
// Pilot assumptions: whole-school counts per meal, not percentages.
function pilotStore(score:number|undefined,dinner:boolean){
  const band=score===undefined?2:score>=4.5?0:score>=4?1:score>=3.5?2:score>=3?3:4;
  return (dinner?[7,10,13,16,20]:[3,5,7,9,10])[band];
}
const pilotDays:Calendar={
  "2026-12-17":{lunchGames:1,dinnerGames:0,pref점심:(4+2)/2,pref저녁:(4.5+5)/2},
  "2026-12-18":{lunchGames:1,dinnerGames:0,pref점심:(4.5+4)/2,pref저녁:(4+5)/2}
};
type Calendar = Record<string,Conditions>;
function forecast(date:string, input:Conditions, settings:Settings){
  const april=HANIL_APRIL_DAILY.filter(d=>d.date.startsWith("2026-04"));
  const ordinary=april.filter(d=>!d.tags.length);
  const same=ordinary.filter(d=>dow(d.date)===dow(date));
  const regular=same.length?same:ordinary.filter(d=>isWeekend(d.date)===isWeekend(date));
  const event=input.event;
  const special=event?april.filter(d=>d.tags.includes(event)):[];
  const sample=special.length?special:regular;
  const avg=(values:number[])=>values.length?values.reduce((a,b)=>a+b,0)/values.length:0;
  const stores=sample.flatMap(d=>d.store==null?[]:[d.store]);
  const store=input.store??Math.round(avg(stores));
  const rain=input.rain;
  const games=(time:"lunch"|"dinner")=>{
    const manual=input[time==="lunch"?"lunchGames":"dinnerGames"];
    if(manual!==undefined)return manual;
    const valid=sample.filter(d=>rain!==undefined||d.rain!=null);
    return avg(valid.map(d=>Number(Boolean(time==="lunch"?d.lunchGame:d.dinnerGame) &&
      (rain!==undefined||(d.rain??0)<settings.rainCancelMm))));
  };
  return {date,store,rain:rain??0,lunchGames:games("lunch"),dinnerGames:games("dinner"),
    reference:special.length?event+" 일정":same.length?"같은 요일":"평일·주말 구분",count:sample.length};
}

const Z: Record<string, number> = { "10": 1.282, "5": 1.645, "2": 2.054, "1": 2.326 };
const DEFAULT_SETTINGS: Settings = {
  basis: { 아침: 378, 점심: 420, 저녁: 378 },
  weekendLunch: 378,
  perGame: 20,
  rainCancelMm: 5,
  storeSkipAt100: 30,
  paramUncPct: 30,
  shortRiskPct: 5,
  prefRef: 3.7,
  gramsPerPoint: 95,
  servingG: null,
};
const STORAGE_KEY = "geupsik-next-prep-v2";
const APRIL_WASTE_KG = 4380;

const num = (v: string, min = 0) => Math.max(min, Number(v) || 0);
const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
const dow = (s: string) => new Date(`${s}T00:00:00Z`).getUTCDay();
const monthDay=(d:string)=>Number(d.slice(5,7))+"월 "+Number(d.slice(8,10))+"일";
const label = (s: string) => (s ? `${Number(s.slice(5, 7))}/${Number(s.slice(8, 10))} (${WEEK[dow(s)]})` : "");
const isWeekend = (s: string) => !!s && (dow(s) === 0 || dow(s) === 6);
const fmt = (n: number, d = 0) => n.toLocaleString("ko-KR", { maximumFractionDigits: d, minimumFractionDigits: d });

type Row = {
  meal: Meal;
  basis: number;
  game: number;
  store: number;
  away: number;
  expected: number;
  sigma: number;
  buffer: number;
  prepare: number;
  diff: number;
  pref: number | null;
  cutG: number;
  cutKg: number;
};

function calcMeal(meal: Meal, basis: number, games: number, rain: number, store: number, away: number, pref: number | null, s: Settings, replacement?:number): Row {
  const game = rain >= s.rainCancelMm ? 0 : Math.round(games * s.perGame);
  const storeSkip = replacement??(meal === "저녁" ? Math.round((store / 100) * s.storeSkipAt100) : 0);
  const expected = Math.max(0, basis - game - storeSkip - away);
  const q = basis > 0 ? expected / basis : 1;
  const sigma = Math.sqrt(basis * q * (1 - q) + ((s.paramUncPct / 100) * (game + storeSkip)) ** 2);
  const z = Z[String(s.shortRiskPct)] ?? 1.645;
  const prepare = Math.min(basis, Math.ceil(expected + z * sigma));
  const gap = pref !== null && pref < s.prefRef ? s.prefRef - pref : 0;
  const cutG = s.gramsPerPoint * gap;
  return { meal, basis, game, store: storeSkip, away, expected, sigma, buffer: prepare - expected, prepare, diff: basis - prepare, pref, cutG, cutKg: (cutG * prepare) / 1000 };
}

const basisFor = (meal: Meal, date: string, s: Settings) => (meal === "점심" && isWeekend(date) ? s.weekendLunch : s.basis[meal]);

function aprilSummary(s: Settings) {
  let plan = 0;
  let prepare = 0;
  let cutKg = 0;
  let lowMeals = 0;
  let meals = 0;
  for (const r of HANIL_APRIL_DAILY.filter((d) => d.date.startsWith("2026-04"))) {
    const p = HANIL_APRIL_MEAL_SURVEY[r.date] ?? [null, null, null];
    MEALS.forEach((meal, i) => {
      const planned = meal === "아침" ? s.basis.아침 : meal === "점심" ? r.plannedLunch : r.plannedDinner;
      if (planned === null || planned === undefined) return;
      const games = meal === "점심" ? (r.lunchGame ? 1 : 0) : meal === "저녁" ? (r.dinnerGame ? 1 : 0) : 0;
      const row = calcMeal(meal, planned, games, r.rain ?? 0, r.store ?? 0, 0, p[i], s);
      plan += row.basis;
      prepare += row.prepare;
      cutKg += row.cutKg;
      meals += 1;
      if (row.cutG > 0) lowMeals += 1;
    });
  }
  return { plan, prepare, cut: plan - prepare, cutKg, lowMeals, meals };
}

function koreanDate(offset=0){
  return new Date(Date.now()+9*3600000+offset*86400000).toISOString().slice(0,10);
}
export function PrepPlanner({pilot,practice,teamId,kitchen,open,records,syncing,save}:{pilot?:boolean;practice?:boolean;save?:(entry:Entry)=>Promise<void>;records?:{id:string;date:string;mealTime:string;prepared:number;actual:number;target:number;menu?:string;waste:number|null}[];syncing?:boolean;teamId?:string;kitchen?:string;open?:(action:string)=>void}) {
  const [history,showHistory]=useState(false);
  const [today,setToday]=useState(koreanDate);
  useEffect(()=>{
    const timer=setInterval(()=>setToday(koreanDate()),30000);
    return ()=>clearInterval(timer);
  },[]);
  const {value:settings,set:setSettings,panel,loaded}=useTeam<Settings>(teamId,"prep",DEFAULT_SETTINGS);
  const [selected,pick]=useState(pilot&&!practice&&pilotMenus[today]?"오늘":"내일");
  const date=selected==="내일"?koreanDate(1):selected==="오늘"?today:selected;
  const mode=pilot&&!practice?{mode:"pilot",badge:"한일고 시범 운영",key:"hanil-pilot:conditions",info:"이 기기의 현재 브라우저에만 저장됩니다."}:kitchenMode(teamId,kitchen,practice);
  const key=mode.key;
  const [calendar,update]=useState<Calendar>({});
  const [saved,status]=useState("");
  useEffect(()=>{queueMicrotask(()=>{
    if(!key)return;
    try{update(JSON.parse(localStorage.getItem(key)??"{}")??{});}
    catch{status("기기 저장소를 읽지 못했습니다.");}
  })},[key]);
  const preset=pilot?pilotDays[date]:undefined;
  const input:Conditions={...preset,...calendar[date]};
  if(input.menuLunch?.trim()&&calendar[date]?.pref점심===undefined)delete input.pref점심;
  if(input.menuDinner?.trim()&&calendar[date]?.pref저녁===undefined)delete input.pref저녁;
  const change=(patch:Conditions,reset=false)=>{
    const next={...calendar,[date]:reset?(preset??{}):{...input,...patch}};
    update(next);
    if(!key){status(mode.info);return;}
    try{localStorage.setItem(key,JSON.stringify(next));status("이 브라우저에 저장됨");}
    catch{status("저장 실패 · 현재 화면에서만 반영됩니다.");}
  };
  const hanil=kitchen?.includes("한일고")??!teamId;
  type Feed={date:string;rain?:number;event?:string;schedule?:string;menus?:Record<string,string>};
  const [feed,receive]=useState<Feed>();
  useEffect(()=>{
    if(!hanil)return;
    const controller=new AbortController();
    const get=()=>fetch("/api/hanil?date="+date,{signal:controller.signal})
      .then(r=>r.ok?r.json():{date}).then(v=>{if(!controller.signal.aborted)receive(v)})
      .catch(()=>{if(!controller.signal.aborted)receive({date})});
    void get();
    const id=setInterval(get,3600000);
    return ()=>{controller.abort();clearInterval(id)};
  },[date,hanil]);
  const auto=hanil&&feed?.date===date?feed:undefined;
  const typed=(i:number)=>i===1?input.menuLunch:i===2?input.menuDinner:undefined;
  const menuFor=(i:number)=>typed(i)?.trim()||auto?.menus?.[i+1]||(pilot&&pilotMenus[date]?.[i])||"";
  const day=forecast(date,{...input,rain:input.rain??auto?.rain,event:input.event??auto?.event},settings);
  if(preset&&input.store===undefined)day.store=forecast(date,{},settings).store;
  const models=MEALS.map(m=>fit(records??[],m,date,today));
  const field=(name:Exclude<keyof Conditions,"event"|"menuLunch"|"menuDinner">,title:string,hint:string,max=999,step=1)=>
    <label>{title}<input data-tour={name} type="number" min={0} max={max} step={step} placeholder={hint} value={input[name]??""}
      onChange={e=>change({[name]:e.target.value===""?undefined:Math.min(max,Number((Math.round(num(e.target.value)/step)*step).toFixed(step===0.01?2:1)))})}/></label>;
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if(teamId||kitchen||practice)return;
    queueMicrotask(() => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) setSettings({ ...DEFAULT_SETTINGS, ...JSON.parse(raw) });
      } catch {}
      setReady(true);
    });
  }, [teamId,setSettings,kitchen,practice]);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {}
  }, [settings, ready]);

  const lunchPerGame=pilot?10:settings.perGame;
  const predicted=MEALS.map((_,i)=>pilot?menuPreference(i,menuFor(i)):null);
  const manual=(i:number)=>input[`pref${MEALS[i]}`];
  const scoreFor=(i:number)=>manual(i)??predicted[i]?.score;
  const lunchEstimate=pilotStore(scoreFor(1),false);
  const dinnerEstimate=pilotStore(scoreFor(2),true);
  // April boarding meal count is a proxy, not an enrolment register.
  const cohort=Math.round(378/3);
  const remaining=input.seniors??25;
  const adjusted=(m:Meal,n:number)=>Math.max(0,basisFor(m,date,settings)-(preset?cohort-n:0));
  const estimate=(m:Meal,i:number,n:number)=>{
    const basis=input[`plan${m}`]??adjusted(m,n);
    const away=pilot&&input[`plan${m}`]!==undefined?0:Math.min(basis,input[m]??0);
    const games=m==="점심"?day.lunchGames:m==="저녁"?day.dinnerGames:0;
    const row=calcMeal(m,basis,games,day.rain,day.store,away,scoreFor(i)??null,m==="점심"?{...settings,perGame:lunchPerGame}:settings,m==="점심"?input.storeLunch??(pilot?lunchEstimate:undefined):m==="저녁"?input.storeDinner??(pilot?dinnerEstimate:undefined):undefined);
    const model=models[i];
    if(model.rate!==null){
      // Blend the learned attendance estimate with the condition-based estimate.
      const weight=model.n/(model.n+5);
      row.expected=Math.min(basis-away,Math.round((1-weight)*row.expected+weight*(basis-away)*model.rate));
      row.prepare=Math.min(basis-away,row.expected+Math.ceil(Math.max(row.sigma*(Z[String(settings.shortRiskPct)]??1.645),model.mae??0)));
      row.buffer=row.prepare-row.expected;
      row.diff=basis-row.prepare;
      row.cutKg=row.cutG*row.prepare/1000;
    }
    if(row.prepare>basis-away){
      const prepare=basis-away;
      return {...row,prepare,diff:basis-prepare,buffer:prepare-row.expected,cutKg:row.cutG*prepare/1000};
    }
    return row;
  };
  const rows=MEALS.map((m,i)=>estimate(m,i,remaining));
  const totalPrepare = rows.reduce((a, r) => a + r.prepare, 0);
  const totalBasis = rows.reduce((a, r) => a + r.basis, 0);
  const rained = day.rain >= settings.rainCancelMm && day.lunchGames + day.dinnerGames > 0;
  const april = useMemo(() => aprilSummary(settings), [settings]);
  const z = Z[String(settings.shortRiskPct)] ?? 1.645;
  const set = (patch: Partial<Settings>) => setSettings({ ...settings, ...patch });

  const changed=Object.values(input).some(v=>v!==undefined);
  const title=day.date===today?"오늘":day.date===koreanDate(1)?"내일":label(day.date);
  const bar=kitchen && <div className="kbar">
    <div><i aria-hidden="true"/>급식 NEXT</div>
    <button data-tour={history?"back":"history"} aria-pressed={history} onClick={()=>showHistory(!history)}>{history?(pilot?"예상 식수 보기":"준비량 보기"):"급식 기록"}</button>
    {!practice&&<GuideButton topic={history?"급식 기록":"준비량 계산"} first/>}{open&&<button data-tour="manage" onClick={()=>open?.("관리")}>{teamId?"전체 메뉴":"로그인"}</button>}
  </div>;
  if(teamId&&!loaded)return <main className="khome">{bar}{panel}</main>;
  return (
    <div className={kitchen?"khome":"kembed"}>
      {bar}
      {history && <section className="khistory">
        <h1>급식 기록</h1>{pilot&&<p>{mode.info} 같은 끼니를 다시 저장하면 기존 기록을 수정합니다.</p>}
        {save&&records&&!syncing&&(date===today?<QuickMeal previous={pilot?records.filter(r=>r.date===today):undefined} pilot={pilot&&!practice} practice={practice} key={today} date={today} save={save} existing={records.filter(r=>r.date===today).map(r=>r.mealTime)} rows={rows.map((r,i)=>({...r,menu:menuFor(i)}))}/>:<button data-tour="quick" onClick={()=>pick("오늘")}>오늘 실측 간편 입력</button>)}
        {records ? <>
          {open&&<button data-tour="edit" onClick={()=>open?.("기록")}>기록 입력·수정</button>}
          {!records.length && <p>{syncing?"불러오는 중…":"표시할 기록이 없습니다."}</p>}
          {[...records].sort((a,b)=>b.date.localeCompare(a.date)).map(r=>
            <div data-tour="saved" key={r.id}><b>{r.date} {r.mealTime}</b><span>준비 {r.prepared}인분 · 식사 {r.actual}명 · 잔반 {r.waste==null?"미측정":r.waste+"kg"}</span></div>)}
        </> : <><p>학교 기록을 보려면 로그인해 주세요.</p><button onClick={()=>open?.("기록")}>학교 계정으로 로그인</button></>}
      </section>}
      <div hidden={history}>
      <div className="kintro">
        <div><p className="kidentity"><b data-mode={mode.mode}>{mode.badge}</b>
          {pilot?"실측 검증 전 추정치":practice?mode.info:teamId?(kitchen??"우리 학교")+" · 예측값 · 실제 식수 기록이 아닙니다":kitchen?kitchen+" · 시범 예측 · 실제 학교 기록이 아닙니다":"데모 화면 · 입력값은 이 브라우저에만 저장됩니다"}</p>
        <h1>{monthDay(day.date)} ({WEEK[dow(day.date)]}) 식수 예측</h1></div>
        <div className="kdays dated">{["오늘","내일"].map(t=><button data-tour={t} key={t} aria-pressed={title===t} onClick={()=>{pick(t);status("")}}>{t} <span>{monthDay(t==="오늘"?today:koreanDate(1))}</span></button>)}</div>
      </div>
      {pilot?<section className="simpleMeals" aria-label="급식 대상 인원">
        {today<="2026-12-21"&&<div className="trialDates" style={{flexWrap:"wrap"}}>{Object.keys(pilotMenus).filter(d=>d!==today&&d!==koreanDate(1)).map(d=><button key={d} aria-pressed={date===d} onClick={()=>{pick(d);status("")}}>{monthDay(d)}</button>)}</div>}
        <h2>귀가·결석자를 뺀 인원을 입력하세요</h2>
        <p>축구·매점 인원은 따로 빼지 마세요. 입력하면 바로 계산돼요.</p>
        <div className="simpleGrid">{[1,2,0].map(i=>{
          const r=rows[i],m=r.meal;
          if(m==="아침")return <article key={m}>
            <h2>아침</h2>
            <div className="mealOutput" style={{marginTop:16}}>
              <b>아침 식수는 아직 예측하지 않습니다.</b>
              <small>아침은 식사 여부가 날마다 달라, 현재 자료로는 인원을 예측하기 어렵습니다.</small>
            </div>
            <details><summary>아침 식단 보기</summary><p>{menuFor(i)||"식단 미확인"}</p></details>
          </article>;
          const prediction=predicted[i];
          const direct=input[`plan${m}`]!==undefined;
          return <article key={m}>
            <label><b>{m}</b> 대상 인원
              <span><input aria-label={m+" 대상 인원"} type="number" inputMode="numeric" min="0" max="9999" data-tour={`plan${m}`} placeholder={String(adjusted(m,remaining))} value={input[`plan${m}`]??""}
              onChange={e=>change({[`plan${m}`]:e.target.value===""?undefined:Math.max(0,Math.min(9999,Math.round(Number(e.target.value))))})}/> 명</span>
            </label>
            <div className="mealOutput" data-tour={m+"결과"} aria-live="polite">
              <small>{direct?"입력한 인원 기준":"임시 인원 기준"}</small>
              {r.basis===0?<p>급식 없음</p>:<p>예상 식수 <span><strong>{fmt(r.expected)}</strong> 명</span></p>}
            </div>
            <details><summary data-tour={m+"근거"}>메뉴 입력 · 선호도와 계산 근거</summary>
              <p>등록 식단: {auto?.menus?.[i+1]||pilotMenus[date]?.[i]||"미확인"}</p>
              <textarea aria-label={m+" 메뉴 입력"} data-tour={m+"메뉴"} rows={2} maxLength={400} style={{width:"100%",fontSize:17,padding:10,border:"1px solid #679685",borderRadius:10,marginTop:10}} placeholder="예: 제육볶음, 달걀말이" value={typed(i)??""}
                onChange={e=>change({[i===1?"menuLunch":"menuDinner"]:e.target.value,[`pref${m}`]:e.target.value.trim()?undefined:preset?.[`pref${m}`]})}/>
              <div role="status" data-tour={m+"선호도"}>
                {prediction&&prediction.count>0?<p><b>한 끼 예상 선호도 {prediction.score.toFixed(2)} / 5점</b><br/>4월 유사 식단 {prediction.count}건 참고</p>:<p>{prediction?"유사 식단 없음 · 끼니 평균 "+prediction.score.toFixed(2)+"점으로 추정":"메뉴를 입력하면 선호도를 추정해요."}</p>}
                {manual(i)!==undefined&&<p>입력된 선호도 {manual(i)}점 우선 적용</p>}
              </div>
              <small>한 끼 전체를 추정한 참고값입니다. 메뉴를 바꾸면 자동으로 계산합니다. 비우면 등록 식단으로 돌아갑니다.</small>
              <p>{reason(r,false,models[i].rate===null?0:models[i].n)}</p>
              {preset&&!direct&&<p>고3 약 {cohort}명 중 {remaining}명 잔류 가정{input.seniors===undefined&&<> · 20~30명 잔류 시 예상 식수 {estimate(m,i,20).expected}~{estimate(m,i,30).expected}명</>}</p>}
            </details>
          </article>
        })}</div>
        <p>빈칸은 임시 인원으로 계산합니다. 급식이 없으면 0을 입력하세요.</p>
        <p role="status">{practice?mode.info:saved||"입력값은 이 기기의 브라우저에만 저장됩니다."}</p>
      </section>:<>
      <p className="knote">4월 {day.reference} {day.count}일 참고{changed?" · 직접 입력 반영":""} · {models.some(m=>m.rate!==null)?"일부 또는 전체 끼니에 실측 보정 적용":"실측 보정 전 추정치"}</p>
      <div className="kmeals" aria-live="polite">{rows.map((r,i)=>
        <article data-tour={r.meal+"결과"} key={r.meal}>
          <h2><svg width="36" height="36" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" aria-hidden="true">
            {i===2?<path d="M27 19A12 12 0 0113 4a12 12 0 1014 15Z"/>:<><path d="M16 2v3M3 16h3M26 16h3M6 6l2 2M26 6l-2 2"/>{i===0?<path d="M9 21a7 7 0 0114 0M3 21h26M8 26h16"/>:<><circle cx="16" cy="16" r="7"/><path d="M16 27v3M6 26l2-2M24 24l2 2"/></>}</>}
          </svg>{r.meal}</h2>
          <div><strong>{fmt(r.expected)}</strong> 명 예상</div>
          <p><b>준비 {fmt(r.prepare)}인분</b> · 여유 {fmt(r.buffer)}인분</p>
          <small className="kreason">{reason(r,r.meal==="아침"&&(input.아침===undefined||(pilot&&input.plan아침!==undefined)),models[i].rate===null?0:models[i].n)}</small>
        </article>)}</div></>}
      <details className="kfold"><summary data-tour="weather">날씨·학사일정·식단 {hanil?(input.rain!==undefined?" · 직접 입력":auto?.rain!=null?" · 강수 "+auto.rain+"mm":auto?" · 예보 없음":" · 조회 중"):""}</summary>
        <section className="card prep-card">
          {hanil&&<><p data-tour="feed">정안면 강수량: {input.rain??auto?.rain??"미확인"} {day.rain||auto?.rain===0||input.rain===0?"mm":""} · <a href="https://open-meteo.com/">Open-Meteo</a></p>
          <p>나이스 일정: {auto?.schedule||"미확인"} · 적용: {(input.event??auto?.event)||"일반"}</p>
          {MEALS.map((m,i)=><p key={m}>{m} · {menuFor(i)||"식단 미확인"}</p>)}
          <p>식단은 확인용입니다. 조회되지 않아도 급식이 없는 것으로 처리하지 않습니다. 휴업·귀성은 계획 인원을 확인하세요.</p></>}
          {pilot&&pilotMenus[date]&&<p>자동 조회가 안 된 끼니는 한일리안 식단표 기준입니다. 알레르기 번호는 생략했습니다.</p>}
          {preset&&<p>축구 예약: 점심 {day.lunchGames}건 · 저녁 {day.dinnerGames}건 / 참고 매출 {day.store}%</p>}
          <h2>실측 보정과 오차</h2>
          {MEALS.map((m,i)=>pilot&&i===0?null:<p key={m}>{m} · {models[i].n}건 · {models[i].mae===null?"검증 대기":"참여율 모형 평균 절대오차 "+fmt(models[i].mae!,1)+"명 ("+models[i].tests+"건)"}</p>)}
          <p>오늘과 예측일 이전의 실제 인원 1명~계획 인원 기록만 사용합니다. 같은 끼니의 중복 날짜는 제외합니다. 5건부터 최근 참여율을 기존 추정에 섞습니다. 오차는 각 날짜 이전 기록으로 계산한 참여율 모형 기준이며 최종 혼합 예측의 오차는 아닙니다.</p>
        </section></details>
      <details className="kfold"><summary data-tour="conditions">{pilot?"추가 설정 · 일정과 예약":"일정·현재 정보 입력"}</summary>
        <section className="card prep-card">
          <h2>{label(date)} 급식 조건</h2>
          <p>빈칸은 자동 추정, 0은 없음입니다. {mode.info}</p>
          <div className="form-grid three">
            <label>급식 날짜<input type="date" value={date} onChange={e=>{if(e.target.value)pick(e.target.value);status("")}}/></label>
            <label>학사일정<select value={input.event??"auto"} onChange={e=>change({event:e.target.value==="auto"?undefined:e.target.value})}>
              <option value="auto">자동</option><option value="">일반 일정</option>{["시험","행사","귀성"].map(t=><option key={t}>{t}</option>)}
            </select></label>
            {field("rain","예상 강수량 (mm)","과거 경기일 강수 반영",1000,0.1)}
            {preset&&field("seniors","고3 잔류 인원 (명)","25명 가정",cohort)}
            {field("lunchGames","점심 운동장 경기 (건)","과거 예약률 적용",20)}
            {field("dinnerGames","저녁 운동장 경기 (건)","과거 예약률 적용",20)}
            {pilot&&field("storeLunch","점심 대신 매점 (명)","시범 추정 "+lunchEstimate+"명",9999)}
            {pilot&&field("storeDinner","저녁 대신 매점 (명)","시범 추정 "+dinnerEstimate+"명",9999)}
            {field("store","예상 매점 매출 (최고 대비 %)","자동 "+day.store+"%",150)}
          </div>
          <p>계산 기준: {pilot&&<>점심 경기당 약 {lunchPerGame}명 결식 가정 · </>}점심 경기 {rows[1].game}명, 점심 매점 {rows[1].store}명, 저녁 경기 {rows[2].game}명, 저녁 매점 {rows[2].store}명 차감. 직접 입력이 자동 조회보다 우선합니다.</p>
          {pilot&&<p>매점 대체 인원은 전교생 기준 시범 추정입니다. 선호도가 낮을수록 점심 3~10명, 저녁 7~20명으로 가정합니다. 선호도 추정 불가 시 점심 7명, 저녁 13명입니다. 직접 입력한 인원이 우선하며 매출은 참고용입니다. 간식 구매는 제외하세요.</p>}
          {preset&&<p>4월 아침 계획 378명을 세 학년으로 나눠 고3을 약 126명으로 추정했습니다. 고3 귀가자는 다시 빼지 마세요. 끼니별 계획을 입력하면 그 인원을 그대로 씁니다.</p>}
          <p>외출·귀성·늦잠 등으로 빠질 인원만 입력하세요. 운동장·매점과 중복 제외하지 마세요. 급식이 없으면 계획을 0으로 설정하세요.</p>
          {MEALS.filter(m=>!pilot||m!=="아침").map(m=><div className="form-grid three" key={m}>
            {!pilot&&field(`plan${m}`,m+" 계획 (명)",String(adjusted(m,remaining)),9999)}
            {pilot&&input[`plan${m}`]!==undefined?<p>{m} 대상 인원 직접 입력 · 추가 결석 차감 없음</p>:field(m,m+" 빠질 인원 (명)","미확인 · 차감 없음",9999)}
            {field(`pref${m}`,m+" 메뉴 선호도 (5점)","선택 · 0~5점",5,0.01)}
          </div>)}
          <button data-tour="reset" className="ghost" onClick={()=>change({},true)}>{preset?"시범일 기본값으로 복원":"이 날짜 자동값으로 복원"}</button>
          <span role="status">{saved}</span>
        </section>
      </details>
      {!pilot&&<details className="kfold"><summary data-tour="math">계산 내역과 기준</summary>
      {panel}
      <section className="prep-result">
        <div data-tour="total" className="prep-head">
          <p>{day.date ? label(day.date) : "날짜 미정"} 권장 준비량</p>
          <strong>
            하루 {fmt(totalPrepare)}인분
            <small>학교 계획 {fmt(totalBasis)}인분보다 {fmt(totalBasis - totalPrepare)}인분 적게</small>
          </strong>
        </div>
        <div className="prep-meals">
          {rows.map((r) => (
            <article key={r.meal}>
              <p>{r.meal}</p>
              <strong>
                {fmt(r.prepare)}
                <small>인분</small>
              </strong>
              <span className={r.diff > 0 ? "down" : ""}>{r.diff > 0 ? `계획 ${r.basis}보다 ${r.diff}인분 줄이기` : `계획 ${r.basis}인분 그대로`}</span>
              {r.cutG > 0 && (
                <em className="prep-cut">
                  선호도 기반 가정: 1인분 {fmt(r.cutG)}g 감소 시 약 {fmt(r.cutKg, 1)}kg 차이 · 실측 검증 전
                </em>
              )}
              {settings.servingG && r.diff > 0 && <em>인원 조정으로 음식 약 {fmt((r.diff * settings.servingG) / 1000, 1)}kg 덜 준비</em>}
            </article>
          ))}
        </div>
        {rained && <p className="prep-note">강수량이 {settings.rainCancelMm}mm 이상이라 운동장 경기는 취소된 것으로 계산했습니다.</p>}
      </section>

      <section className="card">
        <div className="card-head">
          <div>
            <h2>계산 과정</h2>
          </div>
        </div>
        <ol className="prep-steps">
          <li>
            <b>예상 식사 인원</b> = 계획 식수 − 운동장 경기 × {pilot?"(점심 "+lunchPerGame+"명 / 저녁 "+settings.perGame+"명)":settings.perGame+"명"} (비 {settings.rainCancelMm}mm 이상이면 0) − 끼니별 매점 대체 인원{pilot?" (전교생 기준 · 직접 입력 또는 선호도 추정)":<> (저녁 미입력 시 매점 지수 ÷ 100 × {settings.storeSkipAt100}명)</>} − 빠지는 인원
          </li>
          <li>
            <b>오차(σ)</b> = √( 계획 식수 × 먹을 비율 × 안 먹을 비율 + (결식 인원 × {settings.paramUncPct}%)² ). 앞부분은 학생마다 그날 먹을지 말지가 달라지는 정도, 뒷부분은 경기 및 매점 대체 인원 같은 가정값이 틀릴 수 있는 정도입니다.
          </li>
          <li>
            <b>준비 인분</b> = 예상 식사 인원 + {z.toFixed(2)} × σ (모자랄 확률 {settings.shortRiskPct}%). 계획 식수보다 많게는 잡지 않습니다.
          </li>
          <li>
            <b>조리량 조정</b> = 선호도가 {settings.prefRef}보다 낮은 끼니는 1인분을 {settings.gramsPerPoint}g × (기준 − 선호도)만큼 덜 조리. 선호도가 낮은 반찬부터 줄입니다.
          </li>
        </ol>
        <div className="waste-table-wrap">
          <table className="waste-table prep-table">
            <thead>
              <tr>
                <th>끼니</th>
                <th>계획 식수</th>
                <th>결식 (운동장 · 매점 · 외출)</th>
                <th>예상 식사</th>
                <th>오차 σ</th>
                <th>여유분</th>
                <th>준비</th>
                <th>선호도</th>
                <th>1인분 조정</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.meal}>
                  <td>{r.meal}</td>
                  <td>{r.basis}</td>
                  <td>
                    {r.game + r.store + r.away ? `−${r.game + r.store + r.away}` : "0"}
                    <small className="prep-sub">
                      {" "}
                      ({r.game} · {r.store} · {r.away})
                    </small>
                  </td>
                  <td>{r.expected}</td>
                  <td>{fmt(r.sigma, 1)}</td>
                  <td>+{r.buffer}</td>
                  <td>
                    <b>{r.prepare}</b>
                  </td>
                  <td>{r.pref === null ? "-" : r.pref.toFixed(2)}</td>
                  <td>{r.cutG > 0 ? `−${fmt(r.cutG)}g` : "0"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <div>
            <h2>4월에 이 식을 썼다면</h2>
            <p>4월 {april.meals}끼에 지금 계산 기준을 그대로 적용한 결과입니다. 아래 기준을 바꾸면 같이 바뀝니다.</p>
          </div>
        </div>
        <div className="prep-april-grid">
          <article>
            <p>인원 조정</p>
            <strong>{fmt(april.cut)}인분</strong>
            <span>
              계획 {fmt(april.plan)}인분의 {fmt((april.cut / Math.max(1, april.plan)) * 100, 1)}%
              {settings.servingG ? ` · 약 ${fmt((april.cut * settings.servingG) / 1000)}kg` : ""}
            </span>
          </article>
          <article>
            <p>선호도 조리량 조정</p>
            <strong>{fmt(april.cutKg)}kg</strong>
            <span>
              {april.lowMeals}끼 · 4월 잔반 {fmt(APRIL_WASTE_KG)}kg의 {fmt((april.cutKg / APRIL_WASTE_KG) * 100)}%
            </span>
          </article>
        </div>
        <p className="muted-copy">
          인원 조정은 운동장·매점 가정값으로만 계산했고, 아침 결식은 자료가 없어 0명으로 봤습니다. 선호도 1점당 {settings.gramsPerPoint}g은 4월 잔반 13개 구간에서 구한 값이며 범위가 27~163g입니다. 4월 잔반은 1인 1끼 약 135g으로 경기도 평균 순수 잔반(151g)과 비슷해,
          남는 음식 대부분은 먹고 남긴 음식일 가능성이 큽니다.
        </p>
      </section>

      <section className="card">
        <div className="card-head">
          <div>
            <h2>계산 기준</h2>
            <p>학교에 맞게 바꿀 수 있습니다. {!key?mode.info:teamId?"학교 자료 저장을 눌러 공유하세요.":"바꾼 값은 이 브라우저에 저장됩니다."}</p>
          </div>
          <button className="ghost" type="button" onClick={() => setSettings(DEFAULT_SETTINGS)}>
            처음 값으로
          </button>
        </div>
        <div className="form-grid three">
          {MEALS.map((m) => (
            <label key={m}>
              {m} 계획 식수
              <div className="suffix">
                <input type="number" min={0} value={settings.basis[m]} onChange={(e) => set({ basis: { ...settings.basis, [m]: num(e.target.value) } })} />
                <span>명</span>
              </div>
            </label>
          ))}
          <label>
            주말 점심 계획 식수
            <div className="suffix">
              <input type="number" min={0} value={settings.weekendLunch} onChange={(e) => set({ weekendLunch: num(e.target.value) })} />
              <span>명</span>
            </div>
          </label>
          <label>
            {pilot?"저녁 및 4월 비교용 · ":""}경기 1건당 거르는 인원
            <div className="suffix">
              <input type="number" min={0} value={settings.perGame} onChange={(e) => set({ perGame: num(e.target.value) })} />
              <span>명</span>
            </div>
          </label>
          <label>
            이만큼 비가 오면 경기 취소
            <div className="suffix">
              <input type="number" min={0} step="0.5" value={settings.rainCancelMm} onChange={(e) => set({ rainCancelMm: num(e.target.value) })} />
              <span>mm</span>
            </div>
          </label>
          <label>
            {pilot?"4월 비교용 · 시범 예측에는 미적용 · ":""}매점 지수 100일 때 저녁 거르는 인원
            <div className="suffix">
              <input type="number" min={0} value={settings.storeSkipAt100} onChange={(e) => set({ storeSkipAt100: num(e.target.value) })} />
              <span>명</span>
            </div>
          </label>
          <label>
            가정값이 틀릴 수 있는 정도
            <div className="suffix">
              <input type="number" min={0} max={100} value={settings.paramUncPct} onChange={(e) => set({ paramUncPct: num(e.target.value) })} />
              <span>%</span>
            </div>
          </label>
          <label>
            모자랄 확률
            <select value={String(settings.shortRiskPct)} onChange={(e) => set({ shortRiskPct: Number(e.target.value) })}>
              <option value="10">10% (z = 1.28)</option>
              <option value="5">5% (z = 1.65)</option>
              <option value="2">2% (z = 2.05)</option>
              <option value="1">1% (z = 2.33)</option>
            </select>
          </label>
          <label>
            선호도 기준
            <input type="number" min={1} max={5} step="0.1" value={settings.prefRef} onChange={(e) => set({ prefRef: Math.min(5, num(e.target.value, 1)) })} />
          </label>
          <label>
            선호도 1점당 1인분 조정량
            <div className="suffix">
              <input type="number" min={0} value={settings.gramsPerPoint} onChange={(e) => set({ gramsPerPoint: num(e.target.value) })} />
              <span>g</span>
            </div>
          </label>
          <label>
            1인분 무게 (선택)
            <div className="suffix">
              <input type="number" min={0} value={settings.servingG ?? ""} onChange={(e) => set({ servingG: e.target.value === "" ? null : num(e.target.value) })} />
              <span>g</span>
            </div>
          </label>
        </div>
        <p className="muted-copy">
          계획 식수는 화면에 표시된 끼니별 기준값, 경기당 결식 인원은 팀 추정값, {pilot?"매점 대체 인원은 실측 검증 전입니다.":<>매점 저녁 결식 {settings.storeSkipAt100}명은 임시 가정값입니다.</>} 실측 보정 시 기존 계산은 보정 전 기준입니다.</p>
      </section>
      </details>}
      </div>
    </div>
  );
}
