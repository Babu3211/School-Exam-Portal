// Only fixed reason codes may leave the diagnostic. Never emit error messages,
 // arbitrary detail metadata, project identifiers or credentials from API errors.
const reasonCodes=new Set(['SERVICE_DISABLED','API_DISABLED','IAM_PERMISSION_DENIED','ACCESS_TOKEN_SCOPE_INSUFFICIENT','ACCESS_TOKEN_EXPIRED','CONSUMER_INVALID','BILLING_DISABLED','RATE_LIMIT_EXCEEDED','QUOTA_EXCEEDED','RESOURCE_EXHAUSTED','PERMISSION_DENIED','UNAUTHENTICATED']);
export function safeGoogleReadFailure(http,body){
 const code=Number.isInteger(http)&&http>=400&&http<=599?http:null;
 const details=Array.isArray(body?.error?.details)?body.error.details:[];
 const reasons=[...new Set(details.filter(d=>d?.['@type']==='type.googleapis.com/google.rpc.ErrorInfo'&&d.domain==='googleapis.com'&&reasonCodes.has(d.reason)).map(d=>d.reason))].sort();
 const status=reasonCodes.has(body?.error?.status)?body.error.status:null;
 // Older APIs may omit ErrorInfo details. Inspect only fixed phrases locally.
 const msg=typeof body?.error?.message==='string'?body.error.message.slice(0,4096):'';
 const hints=[];
 if(/billing (?:is |has been )?(?:disabled|not enabled|required)|requires (?:an active |a valid )?billing account|enable billing/i.test(msg))hints.push('BILLING_REQUIRED_HINT');
 if(/monitoring\.timeSeries\.list/i.test(msg))hints.push('TIME_SERIES_PERMISSION_HINT');
 if(/serviceusage\.services\.use/i.test(msg))hints.push('SERVICE_USAGE_PERMISSION_HINT');
 if(/insufficient authentication scopes|insufficient (?:oauth |access token )?scope/i.test(msg))hints.push('TOKEN_SCOPE_HINT');
 let category='UNKNOWN';
 if(reasons.some(r=>r==='SERVICE_DISABLED'||r==='API_DISABLED'))category='API_DISABLED';
 else if(reasons.includes('IAM_PERMISSION_DENIED'))category='IAM_PERMISSION_DENIED';
 else if(reasons.includes('ACCESS_TOKEN_SCOPE_INSUFFICIENT'))category='TOKEN_SCOPE_INSUFFICIENT';
 else if(code===401||status==='UNAUTHENTICATED')category='AUTHENTICATION_REQUIRED';
 else if(code===429||reasons.some(r=>r==='RATE_LIMIT_EXCEEDED'||r==='QUOTA_EXCEEDED'))category='RATE_OR_QUOTA_LIMIT';
 else if(code===403)category='FORBIDDEN_UNCLASSIFIED';
 else if(code!==null&&code>=500)category='SERVICE_UNAVAILABLE';
 return {available:false,http:code,category,reasons,status,hints};
}

/**
 * Cloud Monitoring may require project billing to expose Firestore operation
 * metrics. When the project is independently confirmed billing-disabled,
 * accept only a consistent, sanitized 403 billing-required response as
 * expected unavailability. This never treats unknown metrics as zero.
 */
export function isExpectedBillingDisabledMetrics({billingStatus,observed}){
 if(billingStatus?.available!==true||billingStatus.billingEnabled!==false||!Array.isArray(observed)||observed.length===0)return false;
 return observed.every(window=>['read','write','delete'].every(name=>{
  const metric=window?.metrics?.[name];
  return metric?.available===false&&metric.http===403&&metric.category==='FORBIDDEN_UNCLASSIFIED'&&
   Array.isArray(metric.reasons)&&metric.reasons.length===0&&
   Array.isArray(metric.hints)&&metric.hints.length===1&&metric.hints[0]==='BILLING_REQUIRED_HINT';
 }));
}
