// Portal preflight, not a certified import encoder. Never accept arbitrary
// headers as proof of an official template. No portal transmission.
import {FUND_SCHEDULES} from './nepal-payroll-fund-report.mjs';
const deny=()=>{throw Error('अनलाइन दाखिला तयारी विवरण मिलेन।');};
const sources={
 tax:{portal:'https://taxpayerportalb.ird.gov.np/e-tds',source:'https://ird.gov.np/faq/?gid=97',format:'Excel 97–2003 (.xls)',status:'sample-required'},
 epf:{portal:'https://officelogin.epf.org.np/',source:'https://epf.org.np/resources/fatwari-data-import-format-excel-file/',format:'Excel 97–2003 (.xls) — आधिकारिक नमुनाको संरचना परीक्षण सफल',status:'sample-listed',templateStructureVerified:true,templateSha256:'0199282a571bda5a56d56ad209b05517e2032daac57613830f7857b5e4f4953f',templateSheet:'Sheet1',templateDownload:'https://epf.org.np/wp-content/uploads/2025/06/Fatwari-Data-Import-Form-4f1f.xls'},
 ssf:{portal:'https://sosys.ssf.gov.np/',source:'https://sosys.ssf.gov.np/manual/collection_manual.pdf',format:'SOSYS Collection — Online Entry रुजु Excel',status:'sample-required',collectionManualVerified:true,collectionFields:['SSFID','Contributor Name','Basic Salary + Grade','Amount'],collectionImportTemplateVerified:false,historicalBulkWorkflowVerified:true,historicalBulkWorkflowSource:'https://www.ssf.gov.np/images/news/16185856575175_newsletter-vol-2.pdf#page=9',historicalBulkWorkflowDate:'2020-05/06',historicalBulkWorkflowPrintedPage:8,currentPortalBulkWorkflowVerified:false},
 teacherInsurance:{portal:'https://nlk.org.np/',source:'https://nlk.org.np/content/download',format:'बीमा फाँटवारी नमुना आवश्यक',status:'sample-required'},
 savingsGrowth:{portal:'https://nlk.org.np/',source:'https://nlk.org.np/content/download',format:'बचत वृद्धि फाँटवारी नमुना आवश्यक',status:'sample-required'},
 citPension:{portal:'https://eservice.nlk.org.np/',source:'https://www.nlk.org.np/program/citizen-pension-scheme',procedureListing:'https://www.nlk.org.np/content/working-procedure',procedurePublishedBS:'2083-01-02',onlineEntryManual:'https://www.nlk.org.np/content/detail/online-phatwari-sending-process-manula',format:'नागरिक पेन्सन — स्वैच्छिक योगदान रुजु Excel',status:'sample-required',schemeVerified:true,amendedProcedureListed:true,amendedProcedureContentVerified:false,contributionImportTemplateVerified:false}
};
export function fundImportReadiness(report){
 if(!report||!FUND_SCHEDULES.some(x=>x.id===report.fundId)||report.officialImportVerified!==false||report.uploadReady!==false||report.postingAuthorized!==false||report.paymentAuthorized!==false||!Array.isArray(report.rows)||!Number.isSafeInteger(report.participantCount)||report.participantCount!==report.rows.length||report.participantCount>200||!Number.isSafeInteger(report.identifierCount)||report.identifierCount<0||report.identifierCount>report.participantCount||report.missingIdentifierCount!==report.participantCount-report.identifierCount)deny();
 const {fundId,participantCount,identifierCount}=report,col=['tax','ssf'].includes(fundId)?0:3;
 const ids=report.rows.map(r=>r[col]);
 if(ids.some(x=>typeof x!=='string'||x!==''&&!/^[A-Za-z0-9][A-Za-z0-9/-]{0,39}$/.test(x)||fundId==='tax'&&x!==''&&!/^\d{9}$/.test(x))||ids.filter(Boolean).length!==identifierCount||new Set(ids.filter(Boolean).map(x=>x.toUpperCase())).size!==identifierCount)deny();
 const source=sources[fundId]??{portal:null,source:null,format:'सम्बन्धित संस्थाको नमुना आवश्यक',status:'sample-required'};
 const blockers=[];
 if(!participantCount)blockers.push('दाखिला गर्नुपर्ने कर्मचारी छैनन्।');
 if(report.missingIdentifierCount)blockers.push(report.missingIdentifierCount+' कर्मचारीको सदस्य नम्बर बाँकी।');
 if(fundId==='tax')blockers.push('वास्तविक भुक्तानी मिति, रकम र TDS प्रकार पुष्टि आवश्यक।');
 if(fundId==='epf')blockers.push('मूल .xls नमुना भेटियो। कार्यालय कोड, दाखिला मिति, सदस्य नम्बरको प्रकार र बाँकी स्तम्भ रुजु गरी फाइल निर्माण तथा प्रत्यक्ष Import परीक्षण आवश्यक।');
 else if(fundId==='ssf')blockers.push('कोषको जेठ २०७७ को आधिकारिक प्रकाशनमा Collection बाट Export to Excel गरी प्राप्त फाइलमा आधारभूत तलब भरेर Choose File बाट फिर्ता राख्ने विधि उल्लेख छ। हालको पोर्टलबाट प्राप्त नमुनाको वास्तविक स्तम्भ, प्रकार र गणना रुजु गर्नुहोस्। यो रुजु Excel सीधै Upload गर्न प्रमाणित छैन। बक्यौता र जरिवाना अलग जाँच्नुहोस्।');
 else if(fundId==='citPension')blockers.push('नागरिक पेन्सन स्वैच्छिक योजना हो। पेन्सन खाता, सहभागीको मञ्जुरी, योगदान अवधि र वास्तविक रकम रुजु गर्नुहोस्। सरकारी योगदानमा आधारित निवृत्तभरणसँग नमिसाउनुहोस्। तेस्रो संशोधनको पूर्ण पाठ र Import नमुना पुष्टि बाँकी।');
 else blockers.push('मूल पोर्टल नमुना र प्रत्यक्ष Import परीक्षण बाँकी।');
 return {...source,fundId,participantCount,identifierCount,missingIdentifierCount:report.missingIdentifierCount,blockers,officialImportVerified:false,uploadReady:false,postingAuthorized:false,paymentAuthorized:false};
}
