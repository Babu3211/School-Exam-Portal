import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fiscalYearOf,normaliseLetter,filterLetters,registerHtml,today,timeNow,typedNumber,nepaliNumber} from './letters-book.mjs';
const now='2083-09-13',base={date:'२०८३-९-१',party:' नमुना   नगरपालिका ',subject:'बैठक',letterNo:'२०८३/८४',letterDate:'2083/08/29'};
assert.equal(today(new Date('2026-12-28T03:00:00Z')),now);assert.equal(timeNow(new Date('2026-12-28T03:00:00Z')),'08:45');
assert.deepEqual(['2083-04-01','2083-12-30','2084-03-31','2099-12-01'].map(fiscalYearOf),['2083-84','2083-84','2083-84','2099-00']);
const l=normaliseLetter('in',base,'2083-84',now);
assert.deepEqual([l.date,l.party,l.letterDate,l.peon,l.personDate],['2083-09-01','नमुना नगरपालिका','2083-08-29','','']);
assert.equal(normaliseLetter('in',{...base,letterDate:'2026-12-10'},'2083-84',now).letterDate,'2026-12-10','A.D. date of a letter');
assert.equal(normaliseLetter('in',{...base,letterDate:''},'2083-84',now).letterDate,'');
for(const [bad,why] of [[{party:' '},/कसले/],[{subject:''},/विषय/],[{date:'2083-09-14'},/आजभन्दा/],[{date:'2083-03-10'},/आर्थिक वर्ष/],[{date:'2083-04-32'},/पात्रो/],[{letterDate:'2083-09-02'},/भन्दा पछि/],[{letterDate:'भदौ'},/पत्रको मिति/],[{time:'25:00'},/समय/],[{personDate:'2083-08-01'},/अघि/]])
 assert.throws(()=>normaliseLetter('in',{...base,...bad},'2083-84',now),why);
assert.throws(()=>normaliseLetter('out',{...base,party:''},'2083-84',now),/कसलाई/);
const row=(kind,no,more)=>({...l,kind,no,status:'active',cancelReason:'',...more}),list=[row('in',2,{subject:'<b>तालिम</b>',date:'2083-08-05'}),row('in',1),row('out',7,{status:'cancelled',cancelReason:'दोहोरियो',peon:'४'})];
assert.deepEqual(filterLetters(list,{kind:'in',text:'नगर तालिम'}).map(x=>x.no),[2]);assert.deepEqual(filterLetters(list,{kind:'in',month:'09'}).map(x=>x.no),[1]);assert.equal(filterLetters(list,{kind:'out',text:'७'}).length,1);
const school={name:'नमुना विद्यालय',address:'धादिङ'},inHtml=registerHtml({kind:'in',letters:list.slice(0,2),fy:'2083-84',school}),outHtml=registerHtml({kind:'out',letters:list.slice(2),fy:'2083-84',school});
for(const [html,columns] of [[inHtml,11],[outHtml,13]]){assert.equal(html.split('<col style').length-1,columns);assert.equal(html.match(/<tbody><tr[^>]*>(.*?)<\/tr>/)[1].split('<td>').length-1,columns);assert.equal([...html.matchAll(/width:(\d+)%"/g)].reduce((a,m)=>a+ +m[1],0),100)}
assert.ok(inHtml.indexOf('<td>१</td>')<inHtml.indexOf('<td>२</td>')&&inHtml.includes('&lt;b&gt;'));assert.match(outHtml,/रद्द: दोहोरियो/);
const index=readFileSync(new URL('./index.html',import.meta.url),'utf8');for(const k of ['in','out'])assert.match(index,new RegExp('data-required-role="school_admin"[^>]*href="\\./letters\\.html#'+k+'"'));
const typed=(keys,type)=>[...keys].reduce((v,c)=>typedNumber(v+c,type),'');
assert.deepEqual(['20830913','2083-09-13','२०८३/९/१३','2083913','20261201','2083-1-5'].map(k=>typed(k,'date')),['2083-09-13','2083-09-13','2083-09-13','2083-09-13','2026-12-01','2083-1-5']);assert.equal(typedNumber('20830913','date'),'2083-09-13','pasted');
assert.deepEqual(['1430','14:30','916','9:16','0005'].map(k=>typed(k,'time')),['14:30','14:30','09:16','09:16','00:05']);
assert.deepEqual([nepaliNumber('2083/84'),nepaliNumber('14:30'),nepaliNumber('Ref-12')],['२०८३/८४','१४:३०','Ref-12']);
{const x=normaliseLetter('in',{...base,date:'२०८३०९०१',letterDate:'20830829',time:'९:१६'},'2083-84',now);assert.deepEqual([x.date,x.letterDate,x.time],['2083-09-01','2083-08-29','09:16'])}
console.log('PASS Darta / Chalani: dates, fiscal year, search and the printed columns');
