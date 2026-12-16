type Sample={date:string;mealTime:string;actual:number;target:number};
const weekend=(date:string)=>[0,6].includes(new Date(date).getUTCDay());
export function fit(records:Sample[],meal:string,date:string,today:string){
  const map=new Map<string,Sample|null>();
  for(const r of records){
    if(r.mealTime!==meal||r.date>=date||r.date>=today||!(r.target>0&&r.actual>0&&r.actual<=r.target))continue;
    map.set(r.date,map.has(r.date)?null:r);
  }
  const rows=[...map.values()].filter((r):r is Sample=>!!r).sort((a,b)=>a.date.localeCompare(b.date));
  // Recent attendance ratio, fitted separately by meal and, when possible, day type.
  function model(i:number,d:string){
    const all=rows.slice(Math.max(0,i-60),i);
    const same=all.filter(r=>weekend(r.date)===weekend(d));
    const data=(same.length>=5?same:all).slice(-28);
    return {n:data.length,rate:data.length<5?null:data.reduce((s,r)=>s+r.actual/r.target,0)/data.length};
  }
  const errors:number[]=[];
  for(let i=5;i<rows.length;i++){
    const r=rows[i],rate=model(i,r.date).rate;
    if(rate!==null)errors.push(Math.abs(Math.round(rate*r.target)-r.actual));
  }
  return {...model(rows.length,date),tests:errors.length,mae:errors.length?errors.reduce((a,b)=>a+b,0)/errors.length:null};
}
