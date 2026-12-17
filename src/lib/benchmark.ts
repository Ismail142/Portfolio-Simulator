export type AnnualReturns = Record<number,number>;
export function cumulative(data:AnnualReturns,years:number[]):number|null {
 if(!years.length || years.some(y=>!Number.isFinite(data[y])||data[y]<-100)) return null;
 const wealth=years.reduce((w,y)=>w*(1+data[y]/100),1);
 return Number.isFinite(wealth)?(wealth-1)*100:null;
}
export function annualized(data:AnnualReturns,years:number[]):number|null {
 const result=cumulative(data,years); return result===null?null:((1+result/100)**(1/years.length)-1)*100;
}
export function range(start:number,end:number){return Array.from({length:Math.max(0,end-start+1)},(_,i)=>start+i);}
export function periods(data:AnnualReturns,current:number){
 const years=Object.keys(data).map(Number).filter(y=>y<=current).sort((a,b)=>a-b);
 return [{label:'YTD',years:[current],annual:false},{label:'5YR',years:range(current-5,current-1),annual:true},{label:'10YR',years:range(current-10,current-1),annual:true},{label:'ALL',years:years.length?range(years[0],years[years.length-1]):[],annual:false},{label:'ALL CAGR',years:years.length?range(years[0],Math.min(current-1,years[years.length-1])):[],annual:true}];
}
