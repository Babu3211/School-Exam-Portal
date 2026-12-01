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
