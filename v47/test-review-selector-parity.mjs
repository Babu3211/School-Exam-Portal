import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const expectedClasses=['ECD','LKG','UKG',...Array.from({length:12},(_,i)=>String(i+1))];
const expectedTerms=['weekly','monthly','1st','2nd','3rd','final'];
for(const filename of ['marks-entry.html','marks-preview.html','ledger-exceptions.html']){
 const html=readFileSync(new URL(filename,import.meta.url),'utf8');
 const classOptions=html.match(/<select id="schoolClass">([\s\S]*?)<\/select>/)?.[1]??'';
 const termOptions=html.match(/<select id="term">([\s\S]*?)<\/select>/)?.[1]??'';
 const classes=[...classOptions.matchAll(/<option(?: value="[^"]+")?>([^<]+)<\/option>/g)].map(m=>m[1]);
 const terms=[...termOptions.matchAll(/<option value="([^"]+)">/g)].map(m=>m[1]);
 assert.deepEqual(classes,expectedClasses,filename+' class list must match V47 catalog');
 // Marks Entry prioritizes the three current school terms; historical
 // terms remain available exactly once. Other review pages retain their order.
 const requiredOrder=filename==='marks-entry.html'?['1st','2nd','final','3rd','weekly','monthly']:expectedTerms;
 assert.deepEqual([...terms].sort(),[...expectedTerms].sort(),filename+' must retain all supported terms exactly once');
 assert.deepEqual(terms,requiredOrder,filename+' must retain the reviewed display order');
 if(filename==='marks-entry.html')assert.match(html,/आधिकारिक नतिजा प्रकाशन बन्द छ/,filename+' must remain clearly non-official');
 else assert.match(html,/आधिकारिक|परीक्षणका लागि/,filename+' must remain clearly non-official');
 if(filename!=='marks-entry.html')assert.match(html,/नतिजा प्रकाशित नगर्नुहोस्|यी आधिकारिक CDC\/IEMIS नतिजा होइनन्/,filename+' must explicitly prohibit publication');
}
console.log('V47 raw review selectors and non-official warnings passed');
