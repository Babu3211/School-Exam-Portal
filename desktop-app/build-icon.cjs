'use strict';
const {Resvg}=require('@resvg/resvg-js');
const {readFileSync,writeFileSync,mkdirSync}=require('node:fs');
const {join}=require('node:path');
const assert=require('node:assert/strict');
// The APK generator uses this same exact SVG, not a replacement design.
const svg=readFileSync(join(__dirname,'..','icon-book.svg'),'utf8');
const sizes=[16,24,32,48,64,128,256];
const images=sizes.map(size=>{const png=new Resvg(svg,{fitTo:{mode:'width',value:size}}).render();assert.equal(png.width,size);assert.equal(png.height,size);return png.asPng();});
const header=Buffer.alloc(6+sizes.length*16);
header.writeUInt16LE(1,2);header.writeUInt16LE(sizes.length,4);
let offset=header.length;
for(let i=0;i<sizes.length;i++){const at=6+i*16;header[at]=sizes[i]%256;header[at+1]=sizes[i]%256;header.writeUInt16LE(1,at+4);header.writeUInt16LE(32,at+6);header.writeUInt32LE(images[i].length,at+8);header.writeUInt32LE(offset,at+12);offset+=images[i].length;}
mkdirSync(join(__dirname,'build'),{recursive:true});
writeFileSync(join(__dirname,'build','icon.ico'),Buffer.concat([header,...images]));
console.log('PASS Windows ICO generated from exact Android icon-book.svg with seven sizes');
