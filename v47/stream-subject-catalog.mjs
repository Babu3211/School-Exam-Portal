// Subjects of Classes 9 to 12 by stream and group. A starting point: the school may change credit hours and marks.
// Sources: CDC Secondary Education Curriculum 2078 (Classes 9–10, with subject codes 2080) and 2077 (Classes 11–12), CDC
// technical curricula 2078, NEB marks distribution table and Class 12 routine 2083. Credit hours or marks are null where no official source settles them: never fill them by guess.
const rows=(text,credit=null)=>Object.freeze(text.trim().split('\n').map(line=>{const [name,code='',marks='']=line.trim().split('|'),[theory,internal]=marks?marks.split('/').map(Number):[null,null];const [label,own]=name.split('@');return Object.freeze({name:label,creditHour:(own?Number(own):credit)||null,theory,internal,code})}));
const group=(name,subjects)=>Object.freeze({name,subjects});
const tech=(text)=>rows(text.trim().split('\n').map(l=>{const [n,c='']=l.trim().split('|');return n+'|'+c+'|50/50'}).join('\n'),4);
const common11=life=>rows(`Nepali@3|0011|75/25
English@4|0031|75/25
${life?'Biology@3|8101|75/25':'Mathematics@3|8141|75/25'}
Physics@3|8121/8131|75/25
Chemistry@3|8111|75/25`);
const common12=life=>rows(`English@4||75/25
Social Studies@3|9011|75/25
Mathematics@3|9121/9141|75/25
${life?'Biology@3|9101|75/25':'Physics@3|9131|75/25'}
Chemistry@3|9111|75/25`);
const general910=Object.freeze([
 group('Compulsory',rows(`Nepali@5|1021|75/25
English@5|1011|75/25
Mathematics@5|1031|75/25
Science and Technology@5|1041|75/25
Social Studies@4|1051|75/25`)),
 group('Optional I',rows(`Economics|2011
Additional Mathematics|2021
Population Education|2031
Environment Science|2041
Geography|2051
History|2061
Civics|2071
Sociology|2081
Nepali|2091
English|2101
Pali|2111
Urdu|2121
Tibetan|2131
Maithili|2141
Newari|2151
French|2161
Bhojpuri|2171
Russian|2181
Japanese|2191
Arabic|2201
Chinese|2211
German|2221
Korean|2231
Bengali|2241
Latin|2251
Greek|2261
Spanish|2271
Malay|2281
Hebrew|2291
Hindi|2301
Persian|2311
Arabic Language, Literature and Grammar|2321
Urdu Language, Literature and Grammar|2331
Bhot Language|2341
Awadhi|2351
Rural Development|2361
General Law|2371
Human Value Education|2381
Cooperative Education|2391
Business Mathematics|2401
Marketing|2411
Naturopathy|2421
Sanskrit|2431
Ayurveda|2441
Falit Jyotish|2451
Niti Shastra|2461
Vastu Shastra|2471
Yoga Education|2481
Karmakanda|2491
Mother Tongue|2501`,4)),
 group('Optional II',rows(`Office Management and Accountancy|3011
Education|3021
Computer Science|3031|50/50
Health and Physical Education|3041
Agriculture|3051
Science|3061
Home Science|3071
Auditing|3081
Early Childhood Development Education|3091
Photography|3101
Journalism|3111
Visual Arts|3121
Handicraft|3131
Hairdressing|3141
Horticulture|3151
Floriculture|3161
Fruit Farming|3171
Food Science|3181
Needle Work|3191
Sericulture and Bee Keeping|3201
Livestock|3211
Vegetable Farming|3221
Beauty Culture|3231
Fisheries|3241
Buddhist Education|3251
Poultry Farming|3261
Medicinal Herb Farming|3271
Finance and Banking|3281
Hotel Management|3291
Tourism|3301
Music|3311
Buddhist Education|3321
Diniyat|3331
Ved Vyas and Shilpakala|3341
Karmakanda|3351
Vastu Shastra|3361
Rigveda|3371
Jyotish|3381
Yoga|3391
Atharvaveda|3401
Sanskrit Literature|3411
Shukla Yajurveda|3421
Samaveda|3431
Vyakarana|3441
Nyaya|3451
Philosophy|3461
Itihas Puran|3471`,4))
]);
// Classes 11 and 12, from the NEB table "Subject wise Distribution of Theoretical & Internal (Practical) Marks".
// code|name|theory/internal; the code is Class 11's, Class 12's is ten more. "11:" and "12:" mark a subject of one class.
// No marks written = the official sources do not agree, so the school is asked.
const NEB=[
 ['General','Compulsory',null,`0011|Nepali@3|75/25
0031|English@4|75/25
0051|Social Studies and Life Skills Education@5|75/25
0071|Mathematics@5|75/25`],
 ['General','Optional Group I',5,`1011|Physics|75/25
1031|Accountancy|75/25
1051|Rural Development|75/25
11:1071|Jurisprudence and Legal Theories|75/25
12:1101|Nepalese Legal System|75/25
1111|Painting|50/50
11:1151|Child Development and Learning|75/25
12:1181|Instructional Pedagogy and Evaluation|75/25
1191|Psychology|75/25
1211|History|75/25
1231|Gender Studies|75/25
1251|Hospitality Management|50/50
1271|Agronomy|50/50
1291|Naturopathy|50/50
1311|Human Value Education|75/25`],
 ['General','Optional Group II',5,`2011|Biology|75/25
2031|Education and Development|75/25
2051|Geography|75/25
11:2071|Procedural Law|75/25
12:2101|Legal Drafting|50/50
2111|Sociology|75/25
2131|Ayurveda|50/50
2151|Business Studies|75/25
2171|Linguistics|75/25
2191|Political Science|75/25
2211|Philosophy|75/25
2231|Population Studies|75/25
2251|Horticulture|
2271|Food and Nutrition|75/25
2291|Dance|50/50
2311|History of Arts|50/50`],
 ['General','Optional Group III',5,`3011|Chemistry|75/25
3031|Economics|75/25
3051|Tourism and Mountaineering Studies|50/50
3071|Marketing|75/25
3091|Gerontology and Care Taking Education|75/25
3111|Yoga|50/50
3131|Vocal / Instrumental|50/50
3151|Sewing and Knitting|75/25
11:3171|Constitutional Law|75/25
12:3201|Civil and Criminal Law and Justice|75/25
3211|Culinary Arts|50/50
3231|Culture|75/25
3251|Fashion Designing|50/50
3271|Film and Documentary|75/25
3291|Livestock, Poultry and Fish Farming|50/50
3311|Optional Nepali|75/25
3331|Optional English|75/25
3351|Maithili|75/25
3371|Newari|75/25
3391|Hindi|75/25
3411|Chinese|75/25
3431|German|75/25
3451|Japanese|75/25
3471|Korean|75/25
3491|Urdu|75/25
3511|Bhojpuri|75/25
3531|French|75/25
3551|Hebrew|75/25
3571|Arabic|75/25
3591|Sanskrit|75/25
3611|Applied Arts|50/50`],
 ['General','Optional Group IV',5,`4011|Optional Mathematics|75/25
4031|Applied Mathematics|75/25
4051|Business Mathematics|75/25
4071|Human Rights|75/25
4091|Library and Information Science|75/25
4111|Home Science|75/25
4131|Environment Science|75/25
4151|General Law|75/25
4171|Finance|75/25
4191|Cooperative Management|75/25
4211|Buddhist Studies|75/25
4231|Sculpture|50/50
4251|Singing|50/50
4271|Computer Science|50/50
4291|Sericulture and Bee Keeping|50/50
4311|Beautician and Hairdressing|50/50
4331|Medicinal Herbals|50/50
4351|Plumbing and Wiring|50/50
4371|Interior Decoration|75/25
4391|Hotel Management|50/50
4411|Mass Communication and Journalism|75/25
4431|Health and Physical Education|75/25
4451|Sports Science|50/50
4471|Optional Social Studies and Life Skills Education|75/25`],
 ['Traditional','Sanskrit',5,`0111|Sanskrit Rachana@4|75/25
0171|Sanskrit Language and Grammar|75/25
5011|Shukla Yajurveda|75/25
5031|Samaveda|75/25
5051|Rigveda|75/25
5071|Atharvaveda|75/25
5091|Grammar (Vyakarana)|75/25
5111|Siddhanta Jyotish|75/25
5131|Nyaya|75/25
5151|Darshan Shastra|75/25
5171|Sanskrit Literature|75/25
5191|Itihas Puran|75/25
5211|Niti Shastra|75/25
5311|Karmakanda|75/25
5331|Falit Jyotish|75/25
5371|Vastu Shastra|75/25`],
 ['Traditional','Gompa and Madrasa',5,`0211|Buddhist Education@4|75/25
0311|Urdu Grammar and Literature@4|75/25
5271|Buddhist Karmakanda|75/25
6011|Buddhist Philosophy|75/25
6111|Quran|75/25
6211|Jyotish|75/25
6231|Bhaisajya|75/25
6251|Shilpa Vidya|75/25
6311|Pali Language|75/25
6331|Bhot Language|75/25
6511|Hadith and Usul al-Hadith|75/25
6611|Miras Science|75/25`]
];
const nebGroups=(classId,stream)=>Object.freeze(NEB.filter(g=>g[0]===stream).map(([,name,credit,text])=>group(name,rows(text.split('\n').flatMap(line=>{
 const [,only,code,rest]=/^(?:(11|12):)?(\d{4})\|(.+)$/.exec(line.trim()),[label,marks]=rest.split('|');
 return only&&only!==classId?[]:[label+'|'+(only||classId==='11'?code:String(Number(code)+10).padStart(4,'0'))+'|'+marks];
}).join('\n'),credit))));
// Classes 9/10: subjects taken in place of a compulsory one. Marks are 75/25, or 50/50 where the subject is mostly
// practical; the curriculum book does not say which for each, so the school chooses.
const inPlace910=Object.freeze([group('In Place of Nepali (Foreign Students)',rows(`Alternative English@5|1061`))]);
const traditional910=Object.freeze([
 group('Sanskrit',rows(`Sanskrit Rachana@5|1071
Shukla Yajurveda@5|1081
Samaveda@5|1091
Rigveda@5|1101
Atharvaveda@5|1111
Niti Shastra@5|1121
Sanskrit Language and Grammar@4|1131`)),
 group('Madrasa',rows(`Arabic Language@5|1141
Sirat and Islami@5|1151`))
]);
const T=(plant,animal,computer,electrical,civil,music)=>({'Plant Science':plant,'Animal Science':animal,'Computer Engineering':computer,'Electrical Engineering':electrical,'Civil Engineering':civil,...(music?{Music:music}:{})});
const TECH={
 '9':T(`Agriculture Extension and Computer Science
Principle of Agronomy
Basic Horticulture
Plant Protection`,`Veterinary Extension and Computer Science
General LPM and Fodder Production
Veterinary Anatomy and Physiology
Animal Health I`,`Programming Principles and Concept in C Language
Fundamentals of Computer and Application
Fundamentals of Electro-System
Website Design`,`Computer Application
Engineering Drawing
Basic Electrical Engineering
Basic Electrical Installation and Workshop Technology`,`Computer and Drawing
Water Supply and Sanitary Engineering
Construction Technology and Workshop
Water Resource Engineering`,`Classical Music
Nepali Folk Music
Western Music
Singing
Instrument Playing
Dance`),
 '10':T(`Industrial Entomology and Fish Culture|4111
Food Crop Production|4121
Horticultural Crop Production|4131
Floriculture and Nursery Management|4141`,`Animal Health II|4011
Dairy Product Technology|4021
Veterinary Laboratory Technology|4031
Aquaculture and Fisheries|4041`,`Data Structure and OOP Concept Using C++|4211
Computer Hardware, Electronics Repair and Maintenance|4221
Database Management System|4231
Digital Design and Microprocessor|4241`,`Electrical Machine|4411
Basic Electronics|4421
Industrial Installation and Maintenance|4431
Utilization of Electrical Energy|4441`,`Building Construction and Drawing|4311
Highway Engineering|4321
Engineering Surveying I|4331
Estimating, Costing and Supervision I|4341`,`Classical Music|4511
Nepali Folk Music|4521
Western Music|4531
Singing|4541
Instrument Playing|4551
Dance|4561`),
 '11':T(`Farm Machinery and Seed Technology|8221
Soil Fertility and Nutrient Management|8231
Commercial Fruit Crop Production and Post-Harvest Technology|8241
Agricultural Entomology|8251`,`Ruminants Production and Management
Animal Nutrition
Veterinary Pharmacology
Commercial Poultry Farming`,`Programming in Java
Computer Organization and Architecture
Operating System
Web and Mobile Application Development`,`Electrical Measurement and Instruments
Electrical Installation, Estimation and Circuit Design
Electrical Power System
Repair and Maintenance of Electrical Equipments`,`Geo-Technical Engineering|8301
Estimating, Costing and Supervision II|8311
Engineering Surveying II|8321
Applied Mechanics|8331`),
 '12':T(`Industrial Crop Production|9221
Plant Pathology and Mushroom Production|9231
Agri-Economics|9241
Vegetable and Medicinal Plant Production|9251`,`Non-Ruminants Production and Management|9181
Meat Science and Technology|9191
Genetics and Animal Breeding|9201
General Surgery and Radiology|9211`,`Visual Programming|9341
Computer Network|9351
Contemporary Technology|9361
Software Engineering and Project|9371`,`Switch Gear and Protection|9261
Renewable Energy System|9271
Electrical CAD and Based Design|9281
Power Transmission and Distribution|9291`,`Mechanics of Structure|9301
Fluids Mechanics|9311
RCC Structure|9321
Construction Management|9331`)
};
const LIFE=['Plant Science','Animal Science'];
export const STREAM_CLASSES=Object.freeze(['9','10','11','12']);
export const STREAMS=Object.freeze(['General','Technical','Traditional']);
// Every group with its subjects. A Technical group also needs the common subjects of technicalCommon.
export function streamGroups(classId,stream){
 if(!STREAM_CLASSES.includes(classId)||!STREAMS.includes(stream))throw Error('Class 9–12 and stream required');
 if(['9','10'].includes(classId)&&stream!=='Technical')return stream==='General'?[...general910,...inPlace910]:traditional910;
 if(stream!=='Technical')return nebGroups(classId,stream);
 return Object.entries(TECH[classId]).map(([name,text])=>group(name,tech(text)));
}
export function technicalCommon(classId,groupName){
 if(!STREAM_CLASSES.includes(classId))throw Error('Class 9–12 required');
 return classId==='11'?common11(LIFE.includes(groupName)):classId==='12'?common12(LIFE.includes(groupName)):general910[0].subjects;
}
// Classes 9/10: may stand in place of Social Studies in the Technical stream.
export const TECHNICAL_CHOICE_910=rows(`Optional Mathematics@4|2023`);
// In one class both streams may run: a subject whose credit hours differ from the General one carries its own name,
// because marks, ledgers and Grade Sheets tell subjects apart by name.
export const TECHNICAL_MARK=' (Technical)';
export function technicalSubjects(classId,groupName){
 const general=streamGroups(classId,'General')[0].subjects,own=streamGroups(classId,'Technical').find(g=>g.name===groupName)?.subjects;
 if(!own)throw Error('Technical group required');
 return [...technicalCommon(classId,groupName).map(s=>general.some(g=>g.name===s.name&&g.creditHour===s.creditHour)?s:Object.freeze({...s,name:s.name+TECHNICAL_MARK})),...own];
}
// Classes 11/12, General: the streams schools and colleges speak of. The curriculum has one track with four optional
// groups and names no streams, so this is the usual practice (Science, Management, Humanities, Education, Law): "fixed"
// are the subjects every student of the stream takes, "options" those the school offers beside them. Any other subject
// stays under General, and every tick can be changed. A student takes three optional subjects.
export const OPTIONAL_SUBJECTS_OF_A_STUDENT=3;
const GENERAL_STREAMS=[
 ['Science',{11:'Physics|Chemistry',12:'Physics|Chemistry'},'Biology|Computer Science|Optional Mathematics|Environment Science','Mathematics'],
 ['Commerce (Management)',{11:'Accountancy|Economics',12:'Accountancy|Economics'},'Business Studies|Business Mathematics|Computer Science|Hotel Management|Marketing|Finance|Tourism and Mountaineering Studies|Hospitality Management|Cooperative Management'],
 ['Education',{11:'Education and Development',12:'Education and Development'},'Child Development and Learning|Instructional Pedagogy and Evaluation|Health and Physical Education|Population Studies|Psychology|Economics|Optional Nepali|Optional English|Optional Mathematics|Optional Social Studies and Life Skills Education|Geography|History|Sociology|Political Science|Human Value Education'],
 ['Arts (Humanities)',{11:'',12:''},'Sociology|Psychology|Political Science|History|Geography|Mass Communication and Journalism|Rural Development|Economics|Population Studies|Linguistics|Philosophy|Gender Studies|Culture|History of Arts|Home Science|Human Rights|Optional Nepali|Optional English|Tourism and Mountaineering Studies|Computer Science'],
 ['Law',{11:'Jurisprudence and Legal Theories|Procedural Law|Constitutional Law',12:'Nepalese Legal System|Legal Drafting|Civil and Criminal Law and Justice'},'General Law|Human Rights']
];
// [{name, compulsory, fixed, options}] with the subjects themselves; none for Classes 9/10.
export function generalStreams(classId){
 if(!['11','12'].includes(classId))return [];
 const all=new Map(streamGroups(classId,'General').flatMap(g=>g.subjects).map(s=>[s.name,s])),pick=t=>t.split('|').filter(n=>n&&all.has(n)).map(n=>all.get(n));
 return GENERAL_STREAMS.map(([name,fixed,options,third='Social Studies and Life Skills Education'])=>Object.freeze({name,compulsory:pick('Nepali|English|'+third),fixed:pick(fixed[classId]),
  options:pick(options),other:pick(third==='Mathematics'?'Social Studies and Life Skills Education':'Mathematics')}));
}
// The stream a student follows, read from the subjects they take; any subject of a technical group decides. In 11/12
// a General student belongs to the one stream whose fixed subjects are all taken; with several or none it is General.
export function streamOf(classId,names,key=v=>v){
 const has=new Set(names.map(key)),technical=streamGroups(classId,'Technical').find(g=>g.subjects.some(s=>has.has(key(s.name))));
 if(technical)return technical.name;
 const streams=generalStreams(classId),full=streams.filter(g=>g.fixed.length&&g.fixed.every(s=>has.has(key(s.name))));
 if(full.length)return full.length===1?full[0].name:'General';
 const arts=streams.find(g=>!g.fixed.length);if(!arts)return 'General';
 const taken=streamGroups(classId,'General').slice(1).flatMap(g=>g.subjects).filter(s=>has.has(key(s.name))),allowed=new Set(arts.options.map(s=>s.name));
 return taken.length&&taken.length<=OPTIONAL_SUBJECTS_OF_A_STUDENT+1&&taken.every(s=>allowed.has(s.name))?arts.name:'General';
}
