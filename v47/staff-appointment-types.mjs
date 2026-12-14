export const APPOINTMENT_TYPES=Object.freeze({
 permanent:'स्थायी',temporary:'अस्थायी',contract:'करार',relief:'राहत',teachingGrant:'शिक्षण सहयोग अनुदान',
 higherSecondary:'कक्षा ११–१२',technical:'प्राविधिक धार',ecd:'बालविकास सहजकर्ता',municipal:'पालिका शिक्षक',
 privateSource:'निजी स्रोत',schoolAssistant:'विद्यालय सहायक/लेखापाल',officeHelper:'कार्यालय सहयोगी',
 partTime:'आंशिक/घण्टी शिक्षक',substitute:'सट्टा शिक्षक',volunteer:'स्वयंसेवक शिक्षक',cook:'विद्यालय भान्छे',specialEducation:'विशेष शिक्षा शिक्षक',resourceTeacher:'स्रोत कक्षा शिक्षक',supportStaff:'अन्य सहयोगी कर्मचारी',other:'अन्य स्वीकृत नियुक्ति'
});
const normalize=x=>typeof x==='string'?x.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' '):'';
const aliases={permanent:['permanent teacher','स्थायी शिक्षक'],temporary:['temporary teacher','अस्थायी शिक्षक'],contract:['contract teacher','करार शिक्षक'],relief:['relief teacher','राहत शिक्षक'],teachingGrant:['teaching grant','शिक्षण अनुदान','अनुदान शिक्षक'],higherSecondary:['higher secondary','उच्च माध्यमिक','कक्षा ११-१२'],technical:['technical teacher','प्राविधिक शिक्षक'],ecd:['ecd teacher','eced','बाल विकास','बालविकास','बाल विकास सहजकर्ता','बालविकास शिक्षक'],municipal:['municipal teacher','पालिका अनुदान','पालिका स्रोत','स्थानीय तह शिक्षक'],privateSource:['private source','निजी स्रोत शिक्षक'],schoolAssistant:['school assistant','accountant','लेखापाल','विद्यालय सहायक','विद्यालय लेखापाल','लेखा पाल'],officeHelper:['office helper','office assistant','कार्यालय सहयोगी','का.स.'],partTime:['part time','part-time'],substitute:['substitute teacher','सट्टा'],volunteer:['volunteer teacher'],cook:['school cook','भान्छे'],specialEducation:['special education'],resourceTeacher:['resource teacher'],supportStaff:['support staff'],other:['other']};
const lookup=new Map();
for(const [id,name] of Object.entries(APPOINTMENT_TYPES))for(const text of [id,name,...(aliases[id]??[])]){const key=normalize(text);if(lookup.has(key)&&lookup.get(key)!==id)throw Error('Ambiguous appointment alias');lookup.set(key,id);}
export function resolveStaffAppointment(value){return lookup.get(normalize(value))??null;}
export const FIXED_PAY_SUGGESTIONS=Object.freeze(['ecd','schoolAssistant','officeHelper','municipal','privateSource','partTime','cook','supportStaff','other']);
export function suggestedPayBasis(appointment){return FIXED_PAY_SUGGESTIONS.includes(appointment)?'fixed':null;}
