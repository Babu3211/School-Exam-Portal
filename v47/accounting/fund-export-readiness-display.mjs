// Readiness labels are evidence requirements, not a grant or a submission mechanism.
// Existing source verification is not certification of the current portal template.
const specs={
 epfFatwari:['EPF Fatwari — सञ्चयकोष फाँटवारी','.xls — रुजु मस्यौदा','पुरानो सार्वजनिक नमुना ढाँचा परीक्षण भएको; वर्तमान Import प्रमाणित छैन।',['स्वीकृत पूर्ण महिनाको तलब तथा प्रमाणित सदस्य नम्बर','कार्यालय कोड, दाखिला मिति र रकमको प्रमाण','वर्तमान आधिकारिक खाली फाइल र अनुमति प्राप्त परीक्षण']],
 ssfCollection:['SSF Collection — सामाजिक सुरक्षा कोष','.xlsx — रुजु मस्यौदा','पुरानो Collection कार्यविधि अध्ययन भएको; वर्तमान Excel ढाँचा प्रमाणित छैन।',['प्रमाणित SSFID र मूल तलब + ग्रेड','SOSYS बाट प्राप्त योगदान, जरिवाना र बक्यौताको रुजु','वर्तमान पोर्टलबाट प्राप्त खाली Excel र अनुमति प्राप्त परीक्षण']],
 insuranceFatwari:['Teacher Insurance — शिक्षक सावधिक जीवन बीमा','.xlsx — अनुसूची २ रुजु','अनुसूची २ को रुजु मस्यौदा; वर्तमान Import प्रमाणित छैन।',['प्रमाणित बीमा नम्बर, सिटरोल र सदस्य अवस्था','नियमित/थप कट्टी, सरकारी योगदान तथा बैंक प्रमाण','वर्तमान आधिकारिक फाँटवारी र अनुमति प्राप्त परीक्षण']],
 savingsFatwari:['Savings Growth — कर्मचारी बचत वृद्धि','.xlsx — प्रविष्टि / दाखिला रुजु','मञ्जुरीमा आधारित रुजु; वर्तमान Import प्रमाणित छैन।',['कोष सदस्य नम्बर, मञ्जुरी र सरुवा प्रमाण','कार्यालय कोड, प्रविष्टि नम्बर तथा दाखिला प्रमाण (दाखिला चरणमा)','वर्तमान आधिकारिक फाइल र अनुमति प्राप्त परीक्षण']],
 citPensionReview:['Citizen Pension — नागरिक पेन्सन','.xlsx — योगदान रुजु','स्वैच्छिक योगदानको रुजु; सरकारी निवृत्तभरण अलग।',['प्रमाणित पेन्सन सदस्य नम्बर र योगदान अवधि','मञ्जुरी, संस्थागत योगदान भए स्वीकृति, दाखिला प्रमाण','वर्तमान कार्यविधि र आधिकारिक फाइलको परीक्षण']],
 irdReview:['IRD e-TDS — पारिश्रमिक कर','.xlsx / .xls — रुजु मात्र','पुरानो सात स्तम्भको ढाँचा परीक्षण भएको; वर्तमान IRD Import प्रमाणित छैन।',['प्रमाणित PAN, भुक्तानी मिति, रकम र TDS प्रकार','Withholder PAN र स्वीकृत कोडको प्रमाण (पुरानो ढाँचा रुजुका लागि)','वर्तमान IRD Download Sample, मिति/प्रकार मिलान तथा अनुमति प्राप्त परीक्षण']],
 fundIndividual:['Fund Excel / Online Entry — छुट्टाछुट्टै कोष','.xlsx — प्रविष्टि तयारी','यो सामान्य कोष रुजु हो, सम्बन्धित पोर्टलको प्रमाणित Import फाइल होइन।',['स्वीकृत पूर्ण महिनाको तलब, सही कोष र प्रमाणित सदस्य नम्बर','कर्मचारी कट्टी, संस्था योगदान तथा जम्मा रुजु','सम्बन्धित कोषको वर्तमान आधिकारिक ढाँचा र अनुमति प्राप्त परीक्षण']]
};
export function fundExportReadiness(kind){
 if(typeof kind!=='string'||!Object.hasOwn(specs,kind))return null;
 const [title,fileType,evidenceStatus,requirements]=specs[kind];
 return {title,fileType,evidenceStatus,requirements:[...requirements],officialImportVerified:false,uploadReady:false,paymentAuthorized:false};
}

const templates=Object.freeze({
 epfFatwari:{portal:'https://officelogin.epf.org.np/',source:'https://epf.org.np/resources/fatwari-data-import-format-excel-file/',officialSample:'https://epf.org.np/wp-content/uploads/2025/06/Fatwari-Data-Import-Form-4f1f.xls',instruction:'आधिकारिक सार्वजनिक .xls नमुना डाउनलोड गर्नुहोस्।'},
 ssfCollection:{portal:'https://sosys.ssf.gov.np/',source:'https://sosys.ssf.gov.np/manual/collection_manual.pdf',headers:['SSFID','Contributor Name','Basic + Grade (Payroll)','Basic + Grade (SOSYS)','Employee','Employer','Payroll Amount','SOSYS Amount','Difference','Review'],instruction:'SOSYS Collection बाट हालको Excel Export लिनुहोस्। यो रकम रुजु नमुना हो।'},
 insuranceFatwari:{portal:'https://eservice.nlk.org.np/',source:'https://nlk.org.np/content/download',headers:['सि. नं.','पद','नाम, थर','सिटरोल नं.','बीमा परिचयपत्र नं.','मासिक कट्टी रु.','थप कट्टी रु.','सरकारी योगदान रु.','जम्मा रु.','कोड','कैफियत'],instruction:'शिक्षक सावधिक जीवन बीमा अनुसूची २ को रुजु नमुना।'},
 savingsFatwari:{portal:'https://eservice.nlk.org.np/',source:'https://nlk.org.np/content/download',headers:['कोष परिचयपत्र नं.','कर्मचारीको नाम, थर','स्वीकृत कोष कट्टी रु.','मञ्जुरी प्रमाण','सदस्य अवस्था','सरुवा जानकारी प्रमाण'],instruction:'कर्मचारी बचत वृद्धि अवकाश कोषको रुजु नमुना।'},
 citPensionReview:{portal:'https://eservice.nlk.org.np/',source:'https://www.nlk.org.np/program/citizen-pension-scheme',headers:['पेन्सन सदस्य नं.','कर्मचारी','योगदान आवृत्ति','अवधि सुरु','अवधि अन्त्य','कर्मचारी कट्टी रु.','संस्था योगदान रु.','जम्मा रु.','मञ्जुरी प्रमाण','संस्था योगदान स्वीकृति'],instruction:'स्वैच्छिक नागरिक पेन्सनको योगदान रुजु नमुना।'},
 irdReview:{portal:'https://taxpayerportalb.ird.gov.np/e-tds',source:'https://ird.gov.np/faq/?gid=97',headers:['Pan','Name','T Date','Date Type','Payment Amount','TDS Amount','TDS Type'],instruction:'पुरानो सात स्तम्भको रुजु नमुना (.xlsx)। हालको IRD Download Sample .xls पुष्टि आवश्यक।'}
});
export function fundTemplateDirectory(kind){
 if(typeof kind!=='string'||!Object.hasOwn(templates,kind))return null;
 const t=templates[kind];return {...t,headers:t.headers?[...t.headers]:null,filename:t.headers?'SMSS-'+kind+'-REVIEW-ONLY.xlsx':null,uploadReady:false,officialImportVerified:false};
}
export function renderFundTemplateDirectory(root,kind,{workbook}={}){
 root.replaceChildren();const t=fundTemplateDirectory(kind);root.hidden=!t;if(!t)return;
 const node=(tag,value)=>{const e=document.createElement(tag);e.textContent=value;return e;};
 root.append(node('h3','Excel Sample / Online Portal'),node('p',t.instruction));
 for(const [label,url] of [['सम्बन्धित Online Portal',t.portal],['आधिकारिक निर्देशिका / नमुना',t.source],['आधिकारिक .xls नमुना डाउनलोड',t.officialSample]]){if(!url)continue;const a=node('a',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';const p=node('p','');p.append(a);root.append(p);}
 if(t.headers&&typeof workbook==='function'){const btn=node('button','Excel रुजु नमुना डाउनलोड (.xlsx)');btn.type='button';btn.addEventListener('click',()=>{const blob=workbook(t.headers,[Array(t.headers.length).fill('')],{sheetName:'REVIEW ONLY'}),url=URL.createObjectURL(blob),a=node('a','');a.href=url;a.download=t.filename;document.body.append(a);try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}});root.append(btn);}
 root.append(node('p','SMSS बाट निकालिने रुजु फाइल हाल प्रत्यक्ष Upload का लागि प्रमाणित छैन।'));
}
