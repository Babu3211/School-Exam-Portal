// Today in Nepal in words: weekday, day, month and year (Bikram Sambat) and the tithi, all in Nepali.
// The tithi is that of sunrise in Kathmandu, as printed calendars give it, worked out from the positions of the sun and
// the moon (Meeus, Astronomical Algorithms, chapters 25 and 47, the larger terms). On some days the calendar in use in
// Nepal prints the neighbouring tithi; those days of 2083 are in PRINTED. A later year needs its own days there, or
// about one day in twelve differs by one tithi. test-nepali-day.mjs compares both with the calendar of 2083.
import {nepalGregorianDate} from './nepal-date.mjs';
import {bsToday} from './bs-today.mjs';
const RAD=Math.PI/180,DAY=86400000,sin=d=>Math.sin(d*RAD),cos=d=>Math.cos(d*RAD),turn=d=>((d%360)+360)%360;
export const WEEKDAYS=Object.freeze(['आइतबार','सोमबार','मङ्गलबार','बुधबार','बिहीबार','शुक्रबार','शनिबार']);
export const MONTHS=Object.freeze(['वैशाख','जेठ','असार','साउन','भदौ','असोज','कात्तिक','मंसिर','पुस','माघ','फागुन','चैत']);
const TITHI=Object.freeze(['प्रतिपदा','द्वितीया','तृतीया','चतुर्थी','पञ्चमी','षष्ठी','सप्तमी','अष्टमी','नवमी','दशमी','एकादशी','द्वादशी','त्रयोदशी','चतुर्दशी']);
// Number of the tithi (1 to 30) on the days the calendar of 2083 marks with a star (hamropatro.com, read 2026-12-29).
const PRINTED=Object.freeze({'2026-05-16':30,'2026-05-24':8,'2026-05-25':9,'2026-07-18':4,'2026-07-19':5,'2026-07-20':6,'2026-07-21':7,'2026-10-18':8,'2026-10-28':17,'2027-01-10':3,
 '2027-01-18':11,'2027-01-19':12,'2027-01-26':19,'2027-01-27':20,'2027-01-28':21,'2027-01-29':22,'2027-01-30':23,'2027-01-31':24,'2027-03-17':10,'2027-04-06':30});
export const nepaliDigits=value=>String(value).replace(/\d/g,d=>'०१२३४५६७८९'[d]);
// Terms of the moon's longitude: multiples of D, M (sun), M' (moon), F and the size in degrees.
const MOON=[[0,0,1,0,6.288774],[2,0,-1,0,1.274027],[2,0,0,0,.658314],[0,0,2,0,.213618],[0,1,0,0,-.185116],[0,0,0,2,-.114332],[2,0,-2,0,.058793],[2,-1,-1,0,.057066],[2,0,1,0,.053322],[2,-1,0,0,.045758],[0,1,-1,0,-.040923],[1,0,0,0,-.03472],[0,1,1,0,-.030383],[2,0,0,-2,.015327],[0,0,1,2,-.012528],[0,0,1,-2,.01098],[4,0,-1,0,.010675],[0,0,3,0,.010034],[4,0,-2,0,.008548],[2,1,-1,0,-.007888],[2,1,0,0,-.006766],[1,0,-1,0,-.005163],[1,1,0,0,.004987],[2,-1,1,0,.004036],[2,0,2,0,.003994],[4,0,0,0,.003861],[2,0,-3,0,.003665]];
const century=time=>(time/DAY+2440587.5+70/86400-2451545)/36525; // 70 s: clock time to the time of the tables
function sun(T){const M=357.52911+35999.05029*T;return {M,longitude:280.46646+36000.76983*T+(1.914602-.004817*T)*sin(M)+.019993*sin(2*M)+.000289*sin(3*M)-.00569}}
// How far the moon is ahead of the sun, 0 to 360 degrees. Every 12 degrees is one tithi.
export function moonAhead(time){
 const T=century(time),s=sun(T),D=297.8501921+445267.1114034*T,m=134.9633964+477198.8675055*T,F=93.272095+483202.0175233*T;
 return turn(218.3164477+481267.88123421*T+MOON.reduce((sum,[d,a,b,f,size])=>sum+size*sin(d*D+a*s.M+b*m+f*F),0)-s.longitude);
}
// Sunrise in Kathmandu (27.7172 N, 85.324 E) of a date written 2026-12-29.
export function kathmanduSunrise(date){
 const noon=Date.parse(date+'T12:00:00Z')-85.324/360*DAY,s=sun(century(noon)),tilt=23.4393,L=turn(s.longitude),declination=Math.asin(sin(tilt)*sin(L))/RAD;
 const right=Math.atan2(cos(tilt)*sin(L),cos(L))/RAD,mean=280.46646+36000.76983*century(noon),equation=turn(mean-right+180)-180;
 const half=Math.acos((sin(-.833)-sin(27.7172)*sin(declination))/(cos(27.7172)*cos(declination)))/RAD;
 return noon-(equation+half)/360*DAY;
}
export function tithiOf(date){
 const n=PRINTED[date]?PRINTED[date]-1:Math.floor(moonAhead(kathmanduSunrise(date))/12),bright=n<15;
 return Object.freeze({number:n+1,paksha:bright?'शुक्ल':'कृष्ण',name:n===14?'पूर्णिमा':n===29?'औंसी':TITHI[n%15]});
}
// null outside the years of bs-today.mjs, rather than a guess.
export function nepaliDay(now=new Date()){
 const ad=nepalGregorianDate(now),bs=bsToday(now);if(!bs)return null;
 const [year,month,day]=bs.split('/').map(Number),tithi=tithiOf(ad);
 return Object.freeze({weekday:WEEKDAYS[new Date(ad+'T00:00:00Z').getUTCDay()],date:nepaliDigits(year)+' '+MONTHS[month-1]+' '+nepaliDigits(day)+' गते',tithi:tithi.name.match(/पूर्णिमा|औंसी/)?tithi.name:tithi.paksha+' पक्ष '+tithi.name,bs:bs.replaceAll('/','-')});
}
