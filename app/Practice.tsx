"use client";
import {useState} from "react";
import {LiveDashboard,LiveRecords,LiveSettings,LivePrediction,LiveVariables,LiveSimilar,LiveSharing,LiveExternal} from "./LiveApp";
import {Onboarding} from "./Onboarding";
import {PrepPlanner} from "./PrepPlanner";
import {WastePrediction} from "./WastePrediction";
import type {LiveSchool,LiveMeal,LiveShare} from "../lib/live-types";
const school:LiveSchool={id:"practice",name:"한일고등학교",schoolCode:"연습",level:"고등학교",province:"충남",district:"공주",students:420,targets:420,boys:420,girls:0,genderType:"남학교",commute:"기숙형",meals:["아침","점심","저녁"]};
const meal:LiveMeal={id:"sample",schoolId:school.id,date:"2026-04-01",mealTime:"점심",target:420,menu:"쌀밥",categories:["밥류"],tags:[],weather:"맑음",temp:20,rain:false,prepared:400,actual:360,waste:12};
const share:LiveShare={id:"sample",requesterId:school.id,providerId:"other",requesterName:school.name,providerName:"예시고",purpose:"연습",message:"",requestedMeals:["점심"],requestedStart:meal.date,requestedEnd:meal.date,status:"승인됨",createdAt:meal.date,permissionId:"sample",grantedMeals:["점심"],allowedVariables:[],blockActive:false,predictionEnabled:false,deleted:false,validEnd:"2027-03-01",recordCount:12};
const base={school,refresh:async()=>{},flash:()=>{},variables:[],shares:[]};
export default function Practice({topic}:{topic:string}){
 const [rows,set]=useState<LiveMeal[]>([]);
 const [example,edit]=useState(meal);
 switch(topic){
 case "대시보드":return <LiveDashboard {...base} meals={[meal]}/>;
 case "학교 등록":return <Onboarding context={{school:null,user:{id:"sample",name:"연습",email:"",avatar:""}}} onComplete={base.refresh} onLogout={base.flash}/>;
 case "학교 설정":return <LiveSettings {...base} onSaved={base.refresh}/>;
 case "비슷한 학교 찾기":return <LiveSimilar {...base} schools={[{...school,id:"other",name:"예시고"}]} goShare={base.flash}/>;
 case "외부 데이터셋":return <LiveExternal {...base} shares={[share]}/>;
 case "데이터 공유함":return <LiveSharing {...base}/>;
 case "맞춤 변수 관리":return <LiveVariables {...base}/>;
 case "잔반 분석":return <WastePrediction school={school} practice/>;
 case "식수 인원 예측":return <LivePrediction {...base} own={[meal]}/>;
 case "급식 기록 입력":return <LiveRecords {...base} meals={[example]} practice={edit}/>;
 default:return <PrepPlanner practice pilot={process.env.NEXT_PUBLIC_MULTI_SCHOOL!=="true"} kitchen={school.name} records={rows} save={async r=>set([{...meal,...r}])}/>;
 }
}
