// Run only in the isolated mobile preview CI checkout, before/after cap add.
// Never change the checked-in production Capacitor config or distribute as live APK.
import {readFileSync,writeFileSync,mkdirSync,copyFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {buildReaderSource,buildMarkObserverSource} from '../build-reader.mjs';
import {buildMobileWriterSource} from '../build-mobile-writer.mjs';
import {buildMobileRefreshSource} from '../build-mobile-refresh.mjs';
import {buildMobileSubjectScopeSource} from '../mobile-subject-scope.mjs';
import {buildMobileAttendanceObserverSource} from '../build-mobile-attendance-observer.mjs';
import {buildMobileAttendanceWriterSource} from '../build-mobile-attendance-writer.mjs';
import {buildMobileAttendanceCompareSource,buildMobileAttendanceFillSource} from '../mobile-attendance-compare.mjs';
import {buildMobileMarkReviewSource} from '../mobile-mark-review.mjs';
import {buildOfficialMarksLayoutSource,buildOfficialMarksScrollSource,buildOwnOfficialScrollSource,buildAutoOfficialScrollSource} from '../mobile-official-layout.mjs';
import {buildMobileManualEditSource} from '../build-mobile-manual-edit.mjs';
import {buildPortalMobileLayoutSource} from '../portal-mobile-layout.mjs';
import {buildMobileExcelSource} from '../build-mobile-excel.mjs';
import {allowSelectedYear,buildMobileSavedProviderSource} from '../build-mobile-selected-year.mjs';
const nativeCurrentForm=s=>allowSelectedYear(s).replace('observation.loadConfirmed!==true&&!(allowSnapshot','observation.loadConfirmed!==true&&observation.currentFormConfirmed!==true&&!(allowSnapshot');
const phase=process.argv[2];
const here=process.cwd();
const configPath=resolve(here,'capacitor.config.json');
if(process.env.SMSS_MOBILE_PREVIEW_BUILD!=='1')throw Error('Preview build opt-in required');
if(phase==='configure'){
 const cfg=JSON.parse(readFileSync(configPath,'utf8'));
 if(cfg.appId!=='com.smss.examportal'||cfg.appName!=='SMSS Exam Portal')throw Error('Unexpected application identity');
 cfg.server={...cfg.server,url:'https://exam-portal-smss-95016.web.app/',cleartext:false};
 writeFileSync(configPath,JSON.stringify(cfg,null,2)+'\n');
}else if(phase==='patch'){
 const base=resolve(here,'android/app/src/main');
 const dir=resolve(base,'java/np/smss/iemis/mobile');
 mkdirSync(dir,{recursive:true});
 for(const name of ['ConnectorBrowser.java','SmssIemisBrowserPlugin.java','IemisBrowserActivity.java','AsyncPageCall.java','MobileMarkGrid.java','MobileExcelFiles.java'])copyFileSync(resolve(here,'../mobile-iemis-connector/android',name),resolve(dir,name));
 const assets=resolve(base,'assets');
 mkdirSync(assets,{recursive:true});
 writeFileSync(resolve(assets,'smss-portal-mobile-layout.js'),buildPortalMobileLayoutSource()+'\n');
 copyFileSync(resolve(here,'../node_modules/exceljs/dist/exceljs.min.js'),resolve(assets,'smss-exceljs.js'));
 copyFileSync(resolve(here,'../iemis-importer/transfer.js'),resolve(assets,'smss-excel-transfer.js'));
 writeFileSync(resolve(assets,'smss-excel-codec.js'),'globalThis.SMSSExcel='+buildMobileExcelSource()+';\n');

 writeFileSync(resolve(assets,'smss-iemis-reader.js'),nativeCurrentForm(buildReaderSource())+'\n');
 writeFileSync(resolve(assets,'smss-iemis-observer.js'),buildMarkObserverSource()+'\n');
 writeFileSync(resolve(assets,'smss-iemis-attendance-observer.js'),allowSelectedYear(buildMobileAttendanceObserverSource())+'\n');
 writeFileSync(resolve(assets,'smss-iemis-attendance-compare.js'),buildMobileAttendanceCompareSource()+'\n');
 writeFileSync(resolve(assets,'smss-iemis-attendance-fill.js'),allowSelectedYear(buildMobileAttendanceFillSource())+'\n');
 writeFileSync(resolve(assets,'smss-iemis-attendance-writer.js'),nativeCurrentForm(buildMobileAttendanceWriterSource().replace('const manual=false;',"const manual=h.sourceKind==='excel';"))+'\n');
 writeFileSync(resolve(assets,'smss-iemis-mark-review.js'),allowSelectedYear(buildMobileMarkReviewSource())+'\n');
 writeFileSync(resolve(assets,'smss-iemis-official-layout.js'),buildOfficialMarksLayoutSource()+'\n');
 writeFileSync(resolve(assets,'smss-iemis-official-scroll.js'),buildOfficialMarksScrollSource()+'\n');
 writeFileSync(resolve(assets,'smss-iemis-own-scroll.js'),buildOwnOfficialScrollSource()+'\n');
 writeFileSync(resolve(assets,'smss-iemis-auto-scroll.js'),buildAutoOfficialScrollSource()+'\n');
 writeFileSync(resolve(assets,'smss-iemis-manual-edit.js'),nativeCurrentForm(buildMobileManualEditSource())+'\n');
 writeFileSync(resolve(assets,'smss-iemis-writer.js'),nativeCurrentForm(buildMobileWriterSource())+'\n');
 writeFileSync(resolve(assets,'smss-iemis-saved-provider.js'),buildMobileSavedProviderSource()+'\n');
 let refresh=buildMobileRefreshSource().replace("subject=''){","subject='',grid=null){").replace('const check=async()=>{','const provider=('+buildMobileSavedProviderSource()+')(grid,handoff.request.context.year);const check=async()=>{').replace('await globalThis.__SMSS_IEMIS_MOBILE_SESSION_V1__()','await provider.session()').replace("s.year!=='2083'","s.year!==handoff.request.context.year").replace('r=>globalThis.__SMSS_IEMIS_READ_SAVED_V1__(r)','r=>provider.readSaved(r)');
 writeFileSync(resolve(assets,'smss-iemis-refresh.js'),refresh+'\n');
 writeFileSync(resolve(assets,'smss-iemis-subject-scope.js'),buildMobileSubjectScopeSource()+'\n');
 const main=resolve(base,'java/com/smss/examportal/MainActivity.java');
 let java=readFileSync(main,'utf8');
 const anchor='public class MainActivity extends BridgeActivity {';
 if(!java.includes(anchor)||!java.includes('SMSS_RELAUNCH_RECOVERY'))throw Error('Existing recovery must be installed first');
 if(!java.includes('registerPlugin(np.smss.iemis.mobile.SmssIemisBrowserPlugin.class)')){
  java=java.replace(anchor,anchor+'\n  @Override public void onCreate(Bundle savedInstanceState) {\n    registerPlugin(np.smss.iemis.mobile.SmssIemisBrowserPlugin.class);\n    super.onCreate(savedInstanceState);\n  }\n');
  writeFileSync(main,java);
 }
 const manifest=resolve(base,'AndroidManifest.xml');
 let xml=readFileSync(manifest,'utf8');
 if(!xml.includes('np.smss.iemis.mobile.IemisBrowserActivity')){
  if(!xml.includes('</application>'))throw Error('Invalid generated manifest');
  xml=xml.replace('</application>','<activity android:name="np.smss.iemis.mobile.IemisBrowserActivity" android:exported="false" android:taskAffinity="com.smss.examportal.iemis" android:excludeFromRecents="true" />\n    </application>');
  writeFileSync(manifest,xml);
 }
 const gradle=resolve(here,'android/app/build.gradle');
 let g=readFileSync(gradle,'utf8');
 if(!g.includes('applicationIdSuffix ".iemispreview"')){
  if(!/debug\s*\{/.test(g)){
   if(!/buildTypes\s*\{/.test(g))throw Error('Unexpected Gradle buildTypes');
   g=g.replace(/buildTypes\s*\{/,'buildTypes {\n        debug { applicationIdSuffix ".iemispreview" }');
  }else g=g.replace(/debug\s*\{/,'debug {\n            applicationIdSuffix ".iemispreview"');
  writeFileSync(gradle,g);
 }
 console.log('Mobile preview plugin registered; debug APK identity isolated from installed SMSS.');
}else throw Error('Expected configure or patch');
