import assert from 'node:assert/strict';
import {projectId,resourceType,metrics,pacificDayWindow,summarizeObservedMetric,summarizeSparkObservedUsage} from './spark-observed-usage.mjs';
assert.equal(pacificDayWindow('2026-11-30T16:00:00Z').startTime,'2026-11-30T08:00:00.000Z');
assert.equal(pacificDayWindow('2026-07-01T16:00:00Z').startTime,'2026-07-01T07:00:00.000Z');
assert.equal(pacificDayWindow('2026-03-08T20:00:00Z').startTime,'2026-03-08T08:00:00.000Z');
assert.equal(pacificDayWindow('2026-11-01T20:00:00Z').startTime,'2026-11-01T07:00:00.000Z');
const window=pacificDayWindow('2026-11-30T16:00:00Z');
const point=(a,b,n)=>({interval:{startTime:'2026-11-30T'+a+'Z',endTime:'2026-11-30T'+b+'Z'},value:{int64Value:String(n)}});
const row=(type,points)=>({metric:{type:metrics.reads,labels:{type}},resource:{type:resourceType,labels:{project_id:projectId,database_id:'(default)',location:'test'}},metricKind:'DELTA',valueType:'INT64',points});
const series=[row('LOOKUP',[point('07:59:30','08:00:30',999),point('08:00:30','08:01:30',12)]),row('QUERY',[point('08:00:00','08:01:00',7)])];
const out=summarizeObservedMetric({metric:metrics.reads,window,series});assert.equal(out.observed,19);assert.equal(out.pointCount,2);
const missing=summarizeObservedMetric({metric:metrics.writes,window,series:[]});assert.equal(missing.observed,null);
assert.throws(()=>summarizeObservedMetric({metric:metrics.reads,window,series:[...series,series[0]]}),/Duplicate/);
assert.throws(()=>summarizeObservedMetric({metric:metrics.writes,window,series}),/scope/);
const report=summarizeSparkObservedUsage({window,results:{reads:out,writes:missing,deletes:missing}});assert.equal(report.liveQuotaVerified,false);assert.equal(report.remainingQuota,null);assert.equal(report.publicationAuthorized,false);
console.log('PASS observed usage: Pacific DST day boundary, DELTA scope and totals, missing not zero, no quota or publication authority');

{
 const {sourceProjectId}=await import('./spark-observed-usage.mjs');
 const sourceSeries=series.map(s=>({...s,resource:{...s.resource,labels:{...s.resource.labels,project_id:sourceProjectId}}}));
 assert.equal(summarizeObservedMetric({metric:metrics.reads,window,series:sourceSeries,expectedProject:sourceProjectId}).observed,19);
 assert.throws(()=>summarizeObservedMetric({metric:metrics.reads,window,series,expectedProject:sourceProjectId}),/scope/);
 assert.throws(()=>summarizeObservedMetric({metric:metrics.reads,window,series:sourceSeries}),/scope/);
 assert.throws(()=>summarizeObservedMetric({metric:metrics.reads,window,series:[],expectedProject:'other-project'}),/Exact SMSS/);
 const report=summarizeSparkObservedUsage({window,results:{reads:out,writes:missing,deletes:missing},expectedProject:sourceProjectId});
 assert.equal(report.projectId,sourceProjectId);assert.equal(report.liveQuotaVerified,false);assert.equal(report.remainingQuota,null);assert.equal(report.writeAuthorized,false);
 console.log('PASS V46 observation scope: exact source only, V47 remains default, no cross-project metrics or quota claim');
}
