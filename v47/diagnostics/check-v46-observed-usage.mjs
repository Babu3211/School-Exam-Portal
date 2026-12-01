// Monitoring GET only. No Firestore documents, billing API, IAM modification,
// API activation or writes. Existing dedicated V46 source credential only.
import {createRequire} from 'node:module';
import {sourceProjectId as projectId,resourceType,metrics,pacificDayWindow,summarizeObservedMetric,summarizeSparkObservedUsage} from './spark-observed-usage.mjs';
if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||process.env.GITHUB_REF!=='refs/heads/smss-v47-multischool-work'||process.env.GITHUB_WORKFLOW_REF!=='Babu3211/School-Exam-Portal/.github/workflows/v47-v46-observed-usage.yml@refs/heads/smss-v47-multischool-work'||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Exact V46 source monitoring workflow required');
const raw=process.env.V46_READ_CREDENTIAL;delete process.env.V46_READ_CREDENTIAL;
const key=JSON.parse(raw??'null');if(key?.type!=='service_account'||key.project_id!==projectId)throw Error('Dedicated V46 source credential required');
const requireAdmin=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const {cert}=requireAdmin('firebase-admin/app');
try{
 const {access_token}=await cert(key).getAccessToken();
 const window=pacificDayWindow(new Date().toISOString()),results={};
 for(const [name,metric] of Object.entries(metrics)){
  const series=[];let pageToken=null;
  for(let page=0;page<10;page++){
   const url=new URL('https://monitoring.googleapis.com/v3/projects/'+projectId+'/timeSeries');
   url.search=new URLSearchParams({filter:'metric.type="'+metric+'" AND resource.type="'+resourceType+'" AND resource.labels.project_id="'+projectId+'" AND resource.labels.database_id="(default)"','interval.startTime':window.startTime,'interval.endTime':window.endTime,view:'FULL',pageSize:'10000',...(pageToken?{pageToken}:{})}).toString();
   const response=await fetch(url,{method:'GET',headers:{Authorization:'Bearer '+access_token},redirect:'error',signal:AbortSignal.timeout(60000)});
   if(!response.ok)throw Error('Monitoring GET HTTP '+response.status+'; stop without changing IAM or enabling APIs');
   const body=await response.json();
   if(body.executionErrors?.length||body.unreachable?.length||!Array.isArray(body.timeSeries??[]))throw Error('Incomplete Monitoring response');
   series.push(...(body.timeSeries??[]));
   const next=body.nextPageToken??null;
   if(!next){pageToken=null;break}
   if(typeof next!=='string'||next===pageToken||page===9)throw Error('Monitoring pagination incomplete');
   pageToken=next;
  }
  // Multiple pages may contain segments of one series; duplicate points
  // are rejected rather than silently counted twice.
  results[name]=summarizeObservedMetric({metric,window,series,expectedProject:projectId});
 }
 console.log('V46 OBSERVED SPARK USAGE (NOT BILLING QUOTA): '+JSON.stringify(summarizeSparkObservedUsage({window,results,expectedProject:projectId})));
 console.log('MONITORING GET ONLY; NO FIRESTORE DOCUMENT READS OR WRITES; NO BILLING OR IAM CHANGE; NO PUBLICATION AUTHORITY');
}catch(e){console.error('Monitoring stopped: '+(String(e.message).match(/^Monitoring GET HTTP \d+/)?.[0]??'unavailable or incomplete observation'));process.exitCode=1}
