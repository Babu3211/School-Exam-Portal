import {qrcode} from './qrcode-generator.mjs';

// Encode UTF-8 locally without browser APIs or network access.
const utf8Bytes=value=>{
 const bytes=[];
 for(const character of String(value??'')){
  const cp=character.codePointAt(0);
  if(cp<0x80)bytes.push(cp);
  else if(cp<0x800)bytes.push(0xc0|(cp>>6),0x80|(cp&0x3f));
  else if(cp<0x10000)bytes.push(0xe0|(cp>>12),0x80|((cp>>6)&0x3f),0x80|(cp&0x3f));
  else bytes.push(0xf0|(cp>>18),0x80|((cp>>12)&0x3f),0x80|((cp>>6)&0x3f),0x80|(cp&0x3f));
 }
 return bytes;
};
qrcode.stringToBytes=utf8Bytes;

export function idCardQrSvg(fields){
 const lines=Object.entries(fields??{}).filter(([,value])=>value!==''&&value!==null&&value!==undefined);
 if(!lines.length)return '';
 const payload=lines.map(([key,value])=>key+': '+String(value)).join('\n');
 const qr=qrcode(0,'L');
 qr.addData(payload,'Byte');
 qr.make();
 return qr.createSvgTag({cellSize:3,margin:12,scalable:true,title:'SMSS ID card QR code',alt:'SMSS identity card details'});
}
