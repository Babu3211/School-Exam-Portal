// V46's finished IEMIS importer (portal pages, Android app, Windows app, browser extension) is used as it is.
// Only the portal's address changes, plus the few attendance lines named below. Node only: never published itself.
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
export const OLD_ORIGIN='https://exam-portal-smss-95016.web.app',NEW_ORIGIN='https://smss.babukrishnakhanal.com.np';
const root=new URL('../',import.meta.url);
// Served at the same addresses as in V46: the Android and Windows apps import them by these names.
export const WEB_FILES=Object.freeze(['iemis-importer/transfer.js','iemis-importer/vendor/exceljs.min.js','iemis-inline-importer.js','iemis-direct-attendance.js',
 ...['portal-entry','portal-session','preview','capture-review','manual-workbook','fill-handoff','mobile-fill-handoff'].map(n=>'mobile-iemis-connector/'+n+'.mjs')]);
const swap=(text,old,next,times)=>{if(text.split(old).length!==times+1)throw Error('V46 IEMIS source changed: '+old.slice(0,60));return text.replaceAll(old,next)};
export function portText(name,text,origin=NEW_ORIGIN){
 let out=text.replaceAll(OLD_ORIGIN,origin).replaceAll(OLD_ORIGIN.slice(8),origin.replace(/^https?:\/\//,''));
 if(name==='iemis-direct-attendance.js'){
  // V47 students leave through their enrolment status; the calendar keeps the name both apps look for.
  out=swap(out,'selectedYear=false,convertToBs','selectedYear=false,activeStudent=s=>s.active!==false,convertToBs',1);
  out=swap(out,'s.active!==false&&(allSections','activeStudent(s)&&(allSections',1);
  out=swap(out,'JSON.stringify([version,uid,',"JSON.stringify(['v46',uid,",1);
 }
 if(out.includes('exam-portal-smss-95016'))throw Error('Old address left in '+name);
 return out;
}
export async function copyWebFiles(dist,origin=NEW_ORIGIN){
 for(const name of WEB_FILES){
  const to=new URL(name,dist);await mkdir(dirname(fileURLToPath(to)),{recursive:true});
  await writeFile(to,portText(name,await readFile(new URL(name,root),'utf8'),origin));
 }
 await writeFile(new URL('iemis-importer/rules.mjs',dist),"import './transfer.js';\nexport const T=globalThis.SmssIemisTransfer;\n");
 return WEB_FILES.length+1;
}
