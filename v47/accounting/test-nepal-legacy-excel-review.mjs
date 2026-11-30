import assert from 'node:assert/strict';
import {legacyExcelReviewWorkbook} from './nepal-legacy-excel-review.mjs';
// Inspect compound FAT, workbook directory, BOF, SST/CONTINUE, worksheet
// offset and every typed cell independently of the writer's helpers.
async function inspect(blob){
 const b=new Uint8Array(await blob.arrayBuffer()),v=new DataView(b.buffer);
 const u16=o=>v.getUint16(o,true),u32=o=>v.getUint32(o,true);
 assert.deepEqual([...b.slice(0,8)],[208,207,17,224,161,177,26,225]);assert.equal(u16(26),3);assert.equal(u16(30),9);
 const sector=n=>(n+1)*512,dir=sector(u32(48)),fatCount=u32(44),fat=[];
 for(let i=0;i<fatCount;i++){const o=sector(u32(76+i*4));for(let j=0;j<128;j++)fat.push(u32(o+j*4));}
 const name=new TextDecoder('utf-16le').decode(b.slice(dir+128,dir+128+u16(dir+192)-2));assert.equal(name,'Workbook');
 const size=u32(dir+248),pieces=[],seen=new Set();let next=u32(dir+244);
 while(next!==0xfffffffe){assert.ok(!seen.has(next)&&next<fat.length);seen.add(next);pieces.push(b.slice(sector(next),sector(next)+512));next=fat[next];}
 assert.equal(pieces.length*512,size);const w=new Uint8Array(size);pieces.forEach((p,i)=>w.set(p,i*512));
 const d=new DataView(w.buffer),s16=o=>d.getUint16(o,true),s32=o=>d.getUint32(o,true),records=[];
 for(let p=0;p<size;){const type=s16(p),len=s16(p+2);if(!type)break;assert.ok(len<=8224&&p+4+len<=size);records.push({type,p,o:p+4,len});p+=len+4;}
 assert.equal(records[0].type,0x0809);assert.equal(s16(records[0].o),0x0600);
 const bs=records.find(r=>r.type===0x0085),sheetOffset=s32(bs.o);assert.equal(s16(sheetOffset),0x0809);assert.equal(s16(sheetOffset+6),0x0010);
 const strings=[];let expected=0,total=0,continued=0,active=false;
 for(const r of records){if(r.type===0xfc){active=true;total=s32(r.o);expected=s32(r.o+4);}else if(r.type===0x3c&&active)continued++;else{active=false;continue;}
  let p=r.o+(r.type===0xfc?8:0);while(p<r.o+r.len){const n=s16(p),flag=w[p+2];assert.equal(flag,1);p+=3;assert.ok(p+n*2<=r.o+r.len);strings.push(new TextDecoder('utf-16le').decode(w.slice(p,p+n*2)));p+=n*2;}
 }
 assert.equal(strings.length,expected);const cells=[];let textCount=0;
 for(const r of records.filter(r=>r.p>=sheetOffset)){if(r.type!==0xfd&&r.type!==0x203)continue;const i=s16(r.o),j=s16(r.o+2);cells[i]??=[];if(r.type===0xfd){textCount++;cells[i][j]=strings[s32(r.o+6)];}else cells[i][j]=d.getFloat64(r.o+6,true);}
 assert.equal(textCount,total);assert.ok(!records.some(r=>r.type===0x0006));return {cells,continued,fatCount};
}
const headers=['PAN','नाम','TDS रु.'],rows=[['012345678','नमुना शिक्षक',1000.25],['000001234','=1+1',0],['012345678','',-10]];
const file=legacyExcelReviewWorkbook(headers,rows,{sheetName:'IRD review draft'});
assert.equal(file.type,'application/vnd.ms-excel');
const small=await inspect(file);assert.deepEqual(small.cells,[headers,...rows]);
const bigRows=Array.from({length:200},(_,i)=>[String(i).padStart(9,'0'),'शिक्षक '+i+'क'.repeat(240),i+0.25]);
const big=await inspect(legacyExcelReviewWorkbook(headers,bigRows));
assert.deepEqual(big.cells,[headers,...bigRows]);assert.ok(big.continued>0);assert.ok(big.fatCount>1);
for(const bad of [[[1,2]],[[NaN,'x',3]],[[null,'x',3]],[['a','x'.repeat(501),3]],[['a','x\n',3]]])assert.throws(()=>legacyExcelReviewWorkbook(headers,bad));
assert.throws(()=>legacyExcelReviewWorkbook(headers,rows,{sheetName:'bad/name'}));
console.log('PASS BIFF8 legacy review workbook: FAT, Unicode SST continuation, leading zero strings, numeric cells, inert formula text and input bounds');
