// The writer of accounting/nepal-legacy-excel-review.mjs (review drafts there) with an optional look; kept here because the page server opens only listed accounting files.
// Minimal BIFF8 / Compound File Binary writer for bounded review tables.
// This is a real legacy Excel workbook, not a renamed .xlsx, HTML or CSV.
// No macros, formulas, external links, imported templates or official filing.
const FREE=0xffffffff,END=0xfffffffe,FAT=0xfffffffd;
const fail=()=>{throw Error('Excel 97–2003 रुजु फाइल बनाउन मिलेन।');};
const bytes=n=>new Uint8Array(n),view=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
const u16=(b,o,n)=>view(b).setUint16(o,n,true);
const u32=(b,o,n)=>view(b).setUint32(o,n,true);
const cat=parts=>{const out=bytes(parts.reduce((n,p)=>n+p.length,0));let o=0;for(const p of parts){out.set(p,o);o+=p.length;}return out;};
function rec(id,b=bytes(0)){if(b.length>8224)fail();const h=bytes(4);u16(h,0,id);u16(h,2,b.length);return cat([h,b]);}
function bof(type){const b=bytes(16);u16(b,0,0x0600);u16(b,2,type);u16(b,4,0x0dbb);u16(b,6,0x07cc);u32(b,8,0x41);u32(b,12,0x06);return rec(0x0809,b);}
function wide(s){const b=bytes(s.length*2);for(let i=0;i<s.length;i++)u16(b,i*2,s.charCodeAt(i));return b;}
function str(s){if(s.length>500||/[\u0000-\u001f]/.test(s))fail();const h=bytes(3);u16(h,0,s.length);h[2]=1;return cat([h,wide(s)]);}
function sst(strings,count){const first=bytes(8);u32(first,0,count);u32(first,4,strings.length);let parts=[first],size=8,type=0x00fc;const records=[];for(const s of strings){const b=str(s);if(size+b.length>8224){records.push(rec(type,cat(parts)));parts=[];size=0;type=0x003c;}parts.push(b);size+=b.length;}records.push(rec(type,cat(parts)));return records;}
function font(bold=false){const name='Arial',b=bytes(16+name.length);u16(b,0,200);u16(b,4,0x7fff);u16(b,6,bold?700:400);b[12]=0;b[14]=name.length;b[15]=0;for(let i=0;i<name.length;i++)b[16+i]=name.charCodeAt(i);return rec(0x0031,b);}
function xf(style){const b=bytes(20);u16(b,4,style?0xfff5:0x0001);return rec(0x00e0,b);}
// Look of a published sample: bold, centred heading in boxes, column widths, amounts as 16,205.80.
function headXf(){const b=bytes(20);u16(b,0,1);u16(b,4,0x0001);b[6]=0x1a;b[9]=0x38;u32(b,10,0x1111|0x40<<16|0x40<<23);u32(b,14,0x40|0x40<<7);u16(b,18,0x20c0);return rec(0x00e0,b);}
function moneyXf(){const b=bytes(20);u16(b,2,4);u16(b,4,0x0001);b[9]=0x04;return rec(0x00e0,b);}
function column(i,chars){const b=bytes(12);u16(b,0,i);u16(b,2,i);u16(b,4,Math.round(chars*256));u16(b,6,1);return rec(0x007d,b);}
function headRow(columns){const b=bytes(16);u16(b,4,columns);u16(b,6,520);u16(b,12,0x0140);u16(b,14,0x0f);return rec(0x0208,b);}
function bound(offset,name){const b=bytes(8+name.length*2);u32(b,0,offset);b[6]=name.length;b[7]=1;b.set(wide(name),8);return rec(0x0085,b);}
function biff(headers,rows,sheetName,skipEmptyCells=false,emptySheetNames=[],look=null){
 const cellXf=(i,j,v)=>!look?1:i===0&&look.head?2:typeof v==='number'&&look.money.includes(j)?3:1;
 if(!Array.isArray(emptySheetNames)||emptySheetNames.length>2||new Set([sheetName,...emptySheetNames]).size!==emptySheetNames.length+1||emptySheetNames.some(n=>!['Sheet2','Sheet3'].includes(n)))fail();
 if(!Array.isArray(headers)||!headers.length||headers.length>32||!Array.isArray(rows)||rows.length>500||rows.some(r=>!Array.isArray(r)||r.length!==headers.length)||typeof sheetName!=='string'||!sheetName.length||sheetName.length>31||/[\\/*?:\[\]\u0000-\u001f]/.test(sheetName))fail();
 const strings=[],index=new Map(),cells=[];let count=0;
 for(const [i,row] of [headers,...rows].entries())for(const [j,v] of row.entries()){
  if(skipEmptyCells&&v==='')continue;
  if(typeof v==='number'){
   if(!Number.isFinite(v)||Math.abs(v)>Number.MAX_SAFE_INTEGER)fail();const b=bytes(14);u16(b,0,i);u16(b,2,j);u16(b,4,cellXf(i,j,v));view(b).setFloat64(6,v,true);cells.push(rec(0x0203,b));
  }else{
   if(typeof v!=='string')fail();if(!index.has(v)){index.set(v,strings.length);strings.push(v);}count++;const b=bytes(10);u16(b,0,i);u16(b,2,j);u16(b,4,cellXf(i,j,v));u32(b,6,index.get(v));cells.push(rec(0x00fd,b));
  }
 }
 const cp=bytes(2);u16(cp,0,1200);const win=bytes(18);u16(win,4,0x3fcf);u16(win,6,0x2a4e);u16(win,8,0x0038);u16(win,14,1);u16(win,16,600);
 const style=bytes(4);u16(style,0,0x8000);style[2]=0;style[3]=0xff;
 const globals=[bof(5),rec(0x0042,cp),rec(0x003d,win),font(),...(look?[font(true)]:[]),xf(true),xf(false),...(look?[headXf(),moneyXf()]:[]),rec(0x0293,style),...sst(strings,count)];
 const end=rec(0x000a),names=[sheetName,...emptySheetNames],offset=globals.reduce((n,r)=>n+r.length,0)+names.reduce((n,name)=>n+bound(0,name).length,0)+end.length;
 const dim=bytes(14);u32(dim,4,rows.length+1);u16(dim,10,headers.length);
 const win2=bytes(18);u16(win2,0,0x06b6);
 const sheets=[cat([bof(0x10),...(look?look.widths.map((w,i)=>column(i,w)):[]),rec(0x0200,dim),...(look?.head?[headRow(headers.length)]:[]),...cells,rec(0x023e,win2),end]),...emptySheetNames.map(()=>cat([bof(0x10),rec(0x0200,bytes(14)),rec(0x023e,win2),end]))];
 let pos=offset;const bounds=names.map((name,i)=>{const b=bound(pos,name);pos+=sheets[i].length;return b;});
 return cat([...globals,...bounds,end,...sheets]);
}
function dirEntry(b,o,name,type,child,start,size){
 const n=wide(name+'\0');b.set(n,o);u16(b,o+64,n.length);b[o+66]=type;b[o+67]=1;u32(b,o+68,FREE);u32(b,o+72,FREE);u32(b,o+76,child);u32(b,o+116,start);u32(b,o+120,size);
}
function compound(workbook){
 // Pad to regular stream size so no mini FAT is required.
 const streamSize=Math.max(4096,Math.ceil(workbook.length/512)*512),n=streamSize/512,dir=n;let fatCount=1;
 while(Math.ceil((n+1+fatCount)/128)>fatCount)fatCount++;
 if(fatCount>109)fail();
 const out=bytes((1+n+1+fatCount)*512),h=out.subarray(0,512);
 h.set([0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1]);u16(h,24,0x3e);u16(h,26,3);u16(h,28,0xfffe);u16(h,30,9);u16(h,32,6);u32(h,44,fatCount);u32(h,48,dir);u32(h,56,4096);u32(h,60,END);u32(h,68,END);
 for(let i=0;i<109;i++)u32(h,76+4*i,i<fatCount?dir+1+i:FREE);
 out.set(workbook,512);const d=out.subarray((dir+1)*512,(dir+2)*512);
 dirEntry(d,0,'Root Entry',5,1,END,0);dirEntry(d,128,'Workbook',2,FREE,0,streamSize);
 const f=out.subarray((dir+2)*512);f.fill(0xff);
 for(let i=0;i<n;i++)u32(f,i*4,i+1<n?i+1:END);u32(f,dir*4,END);
 for(let i=0;i<fatCount;i++)u32(f,(dir+1+i)*4,FAT);
 return out;
}
export function legacyExcelReviewWorkbook(headers,rows,{sheetName='Review draft',skipEmptyCells=false,emptySheetNames=[],look=null}={}){
 return new Blob([compound(biff(headers,rows,sheetName,skipEmptyCells,emptySheetNames,look))],{type:'application/vnd.ms-excel'});
}
