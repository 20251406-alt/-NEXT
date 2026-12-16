export function kitchenMode(teamId?:string, kitchen?:string, practice=false){
 const storage="meal-forecast-v1:";
 if(practice)return {mode:"practice",badge:"연습용",key:null,info:"연습 입력은 저장하지 않습니다."};
 if(teamId)return {mode:"school",badge:"학교 자료",key:storage+teamId,info:"날짜별로 이 브라우저에만 저장됩니다."};
 if(kitchen)return {mode:"example",badge:"예시 데이터",key:null,info:"예시 화면이라 저장하지 않습니다."};
 return {mode:"demo",badge:"데모",key:storage+"demo",info:"데모 입력은 이 브라우저에만 저장됩니다."};
}

type Counts={basis:number;game:number;store:number;away:number;expected:number};
export function reason({basis,game,store,away,expected}:Counts,unknown=false,samples=0){
 if(!basis)return "급식 없음";
 const raw=basis-game-store-away;
 if(!samples&&unknown)return "결식 정보 없음 · 계획 인원";
 if(raw<=0&&!expected)return "계획 인원 이상 차감 · 0명 예상";
 if(!samples&&raw===basis)return "차감 없음 · 계획 "+basis+"명";
 const parts=["계획 "+basis];
 if(game)parts.push("운동장 "+game);
 if(store)parts.push("매점 "+store);
 if(away)parts.push("빠질 인원 "+away);
 const delta=expected-Math.max(0,raw);
 const base=raw<0?"차감 후 0":parts.join(" − ");
 return base+(samples?" · 실측 "+samples+"건 보정 "+(delta>0?"+":"")+delta:"")+" = "+expected+"명";
}
