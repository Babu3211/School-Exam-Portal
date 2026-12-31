import {qrcode} from './qrcode-generator.mjs';

// QR payloads are UTF-8 encoded locally. No third-party QR service or network request is used.
qrcode.stringToBytes=value=>Array.from(new TextEncoder().encode(String(value??'')));

export function idCardQrSvg(fields){
 const lines=Object.entries(fields??{}).filter(([,value])=>value!==''&&value!==null&&value!==undefined);
 if(!lines.length)return '';
 const payload=lines.map(([key,value])=>key+': '+String(value)).join('\n');
 const qr=qrcode(0,'L');
 qr.addData(payload,'Byte');
 qr.make();
 return qr.createSvgTag({cellSize:3,margin:12,scalable:true,title:'SMSS ID card QR code',alt:'SMSS identity card details'});
}
