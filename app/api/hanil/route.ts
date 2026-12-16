import {NextResponse} from "next/server";

async function read(url:string){
  const response=await fetch(url,{next:{revalidate:3600},signal:AbortSignal.timeout(4500)});
  if(!response.ok)throw Error("upstream");
  return response.json();
}

async function neis(service:string,params:Record<string,string>){
  const query=new URLSearchParams({Type:"json",pIndex:"1",pSize:"5",ATPT_OFCDC_SC_CODE:"N10",...params});
  if(process.env.NEIS_API_KEY)query.set("KEY",process.env.NEIS_API_KEY);
  const data=await read("https://open.neis.go.kr/hub/"+service+"?"+query);
  return (data[service]?.[1]?.row??[]) as Record<string,string>[];
}

export async function GET(request:Request){
  const date=new URL(request.url).searchParams.get("date")??"";
  if(!/^20\d\d-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)
    return NextResponse.json({error:"날짜 오류"},{status:400});
  const ymd=date.replaceAll("-","");
  const school=neis("schoolInfo",{SCHUL_NM:"한일고등학교"}).then(rows=>{
    const code=rows.find(r=>r.SCHUL_NM==="한일고등학교"&&r.ORG_RDNMA?.includes("공주시"))?.SD_SCHUL_CODE;
    if(!code)throw Error("school");
    return code;
  });
  const weather=read("https://api.open-meteo.com/v1/forecast?latitude=36.59&longitude=127.12&daily=precipitation_sum&timezone=Asia%2FSeoul&start_date="+date+"&end_date="+date)
    .then(data=>data.daily?.time?.[0]===date?data.daily.precipitation_sum?.[0]:null);
  const [mm,meals,events]=await Promise.all([
    weather.catch(()=>null),
    school.then(code=>neis("mealServiceDietInfo",{SD_SCHUL_CODE:code,MLSV_YMD:ymd})).catch(()=>[]),
    school.then(code=>neis("SchoolSchedule",{SD_SCHUL_CODE:code,AA_YMD:ymd})).catch(()=>[])
  ]);
  const menus:Record<string,string>={};
  for(const r of meals)if(r.MLSV_YMD===ymd&&r.DDISH_NM)
    menus[r.MMEAL_SC_CODE]=r.DDISH_NM.replace(/<br\s*\/?>/gi," · ").replace(/\([0-9. ]+\)/g,"");
  const schedule=events.filter(r=>r.AA_YMD===ymd).map(r=>r.EVENT_NM).filter(Boolean).join(", ");
  const event=/귀성/.test(schedule)?"귀성":/고사|시험|평가/.test(schedule)?"시험":/축제|체육대회|행사/.test(schedule)?"행사":undefined;
  return NextResponse.json({date,rain:typeof mm==="number"?mm:undefined,menus,schedule,event});
}
