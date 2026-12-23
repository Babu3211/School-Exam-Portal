// Today's Bikram Sambat date in Nepal. Month lengths 2083-2089: three independent calendar tables agree
// (2083 also matches assessment-date-2083.mjs). Outside these years: '' rather than a guess.
import {nepalGregorianDate} from './nepal-date.mjs';
const YEARS=Object.freeze({
 2083:[31,31,32,31,31,31,30,29,30,29,30,30],2084:[31,31,32,31,31,30,30,30,29,30,30,30],2085:[31,32,31,32,30,31,30,30,29,30,30,30],
 2086:[30,32,31,32,31,30,30,30,29,30,30,30],2087:[31,31,32,31,31,31,30,30,29,30,30,30],2088:[30,31,32,32,30,31,30,30,29,30,30,30],2089:[30,32,31,32,31,30,30,30,29,30,30,30]});
const START=Date.UTC(2026,3,14),DAY=86400000,pad=n=>String(n).padStart(2,'0');
export function bsToday(now=new Date()){
 let left=(Date.parse(nepalGregorianDate(now)+'T00:00:00Z')-START)/DAY;if(left<0)return '';
 for(const [year,months] of Object.entries(YEARS))for(const [i,days] of months.entries()){if(left<days)return year+'/'+pad(i+1)+'/'+pad(left+1);left-=days}
 return '';
}
