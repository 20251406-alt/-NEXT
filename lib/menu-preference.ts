import {HANIL_APRIL_MEAL_SURVEY} from "./hanil-april-2026";
type Sample={day:number;meal:number;menu:string;score:number};
// Selected menu terms transcribed from Hanil weekly plans, Apr 6–26. Labels are meal-level.
const menus=[
 [6,1,"우렁된장찌개 콩나물무침 고추장불고기 파래볶음"],
 [7,1,"두부조개탕 들미나리무침 마라로제삼겹 감자그라탕 쿨피스"],
 [8,1,"스파게티 리코타치즈샐러드 방울토마토"],
 [9,1,"곤드레밥 딸기샌드위치 미역국 토마토살사샐러드 켄터키프라이드두부 달걀후라이"],
 [10,1,"쑥된장국 고등어조림 오이부추무침 한일파닭 허니버터카스테라"],
 [11,1,"우동 단무지무침 생도넛 아침에주스"],
 [12,1,"들깨수제비 콩나물무침 제육볶음"],
 [13,1,"김치두부찌개 감자볶음  참치김치전"],
 [14,1,"해산물짜장볶음면 짜사이 매콤사천탕수육 군만두 과수원"],
 [15,1,"쑥된장국 삼겹살수육 모듬쌈 무말랭이무침 콩나물대파채무침"],
 [16,1,"감자탕 파래무침 돈까스 노르웨이자반구이 통새송이버섯무침"],
 [17,1,"쇠고기샤브 아귀콩나물찜 로메인시저샐러드 모듬버섯전"],
 [18,1,"쫄면 단무지무침 대패삼겹살 설레임"],
 [19,1,"감자고추장찌개 시금치프리타타 숙주미나리무침 훈제오리시금치볶음"],
 [20,1,"블루베리밥 한우갈낙탕 부추양파무침 매콤닭어묵볶음 들기름두부구이 김구이"],
 [21,1,"맑은바지락국   이색줄기볶음"],
 [22,1,"카레 두부미소장국 꼬들단무지무침 오꼬노미야끼 사과 도넛"],
 [23,1,"아스파라거스볶음밥 맑은콩나물국 채소자장 양념순두부  자몽쉐이크"],
 [24,1,"오이고추된장무침 주꾸미삼겹볶음 깻잎무쌈 곤약"],
 [25,1,"맑은순두부해물탕 메추리알장조림 양배추찜 대파제육볶음"],
 [26,1,"칼슘기장밥 물만두국 불어묵조림  고추장오리불고기"],
 [6,2,"고니알매운탕  갈비치킨 미역튀각"],
 [7,2,"도토리탕 느타리버섯볶음 야채튀김 초코칩아이스크림"],
 [8,2,"게살탕 쫄방개묵 동전쥐포튀김 주삼불고기 꿀빵"],
 [9,2,"콩나물김치국 양배추부추무침 순살시장닭  등갈비구이"],
 [10,2,"어묵국 달걀장조림 두부김치 오리훈제대파채볶음"],
 [11,2,"황태미역국 타래만두 마라불고기 케이준감자"],
 [12,2,"까르보나라떡볶이 파래돌김자반 달걀후라이 샤인주스"],
 [13,2,"햄짜글이  도토리묵무침 오복채 치킨샐러드"],
 [14,2,"근대된장국 등갈비김치찜 콩나물부추무침 소떡갈비 미니애플파이"],
 [15,2,"감자미역국 깻잎무쌈 콘샐러드 닭고추장구이 크리스피통새우볼"],
 [16,2,"참치김치찌개 로제밀떡볶이 제육볶음 김말이튀김"],
 [17,2,"김밥볶음밥 오이부추무침  뱅글뱅글소시지 납작숯불구이"],
 [18,2,"쇠고기무국 마늘종어묵볶음 매운갈비찜 카야파이"],
 [19,2,"달걀국 미소된장국 아삭이고추무침 버팔로봉"],
 [20,2,"귀리밥 애호박된장국 청포묵무침 쫄깃김치메밀전병 데리야끼등갈비구이"],
 [21,2,"맑은기장밥 돼지고기김치찌개 고추장멸치볶음 미니새송이버섯볶음  요거트"],
 [22,2,"느타리애호박볶음 생선까스 깻잎야채계란말이"],
 [23,2,"낙지수제비국 아삭오이무침 닭봉간장구이"],
 [24,2,"모듬어묵탕 진미채고추장볶음 단호박돼지갈비찜 브로콜리참깨무침"],
 [25,2,"느타리고추장찌개 단호박아몬드꿀찜 시금치무침 언양식바싹불고기 오징어채핫바"],
 [26,2,"차돌된장찌개 잔멸치아몬드볶음 꽃맛살샐러드 순살치킨가라아게"],
] as const;
export const samples:Sample[]=menus.flatMap(([day,meal,menu])=>{
 const score=HANIL_APRIL_MEAL_SURVEY["2026-04-"+String(day).padStart(2,"0")]?.[meal];
 return score==null?[]:[{day,meal,menu,score}];
});
function features(s:string){
 const words=s.replace(/\([^)]*\)|친환경|배추김치|깍두기|흑미밥|백미밥|찰보리밥|쌀밥/g," ").split(/[^가-힣]+/).filter(w=>w.length>1);
 const keys=new Set<string>();
 for(const w of words){
  for(let i=0;i<w.length-1;i++)keys.add(w.slice(i,i+2));
  for(const k of ["닭","빵","떡","면","밥","탕","국","찜","묵","쌈","죽"])if(w.includes(k))keys.add(k);
 }
 const groups=[/돈까스|돈가스|돼지|삼겹|돈육|제육|목살|등갈비|탕수육|꿔바로우/,/닭|치킨|버팔로|파닭|닭강정/,/소고기|쇠고기|한우|차돌|불고기|갈비/,/튀김|탕수육|돈까스|돈가스|치킨|강정|고로케|너겟|꿔바로우/,/짜장|자장|스파게티|파스타|라면|면|국수|우동|짬뽕/,/샐러드|채소|나물|시금치|오이|부추|브로콜리/,/생선|고등어|삼치|갈치|코다리|조기|꽁치|연어/,/주꾸미|쭈꾸미|낙지|오징어|새우|어묵|해물/,/요거트|아이스|초코|케이크|도넛|빵|쿠키|푸딩/,/피자|햄버거|핫도그|소시지|감자튀김|케이준감자/,/된장|청국장|고추장찌개|김치찌개|순두부/,/마라|매운|매콤|불닭|고추장|떡볶이/];
 groups.forEach((re,i)=>{if(re.test(s))keys.add("group"+i)});
 return [...keys];
}
export function predict(rows:Sample[],meal:number,menu:string){
 const sample=rows.filter(r=>r.meal===meal);
 if(!sample.length)throw new Error("No meal samples");
 const avg=sample.reduce((s,r)=>s+r.score,0)/sample.length;
 const keys=features(menu);
 const matches=sample.map(r=>{
   const other=features(r.menu);
   const overlap=keys.filter(k=>other.includes(k)).length;
   return {...r,weight:overlap?overlap/Math.sqrt(keys.length*other.length):0};
 }).filter(r=>r.weight>0).sort((a,b)=>b.weight-a.weight).slice(0,5);
 const weight=matches.reduce((s,r)=>s+r.weight,0);
 const score=(avg+matches.reduce((s,r)=>s+r.weight*r.score,0))/(1+weight);
 return {score:Math.round(score*100)/100,avg,count:matches.length};
}
export function menuPreference(meal:number,menu:string){
 if(!menu.trim()||meal===0)return null;
 return predict(samples,meal,menu);
}
