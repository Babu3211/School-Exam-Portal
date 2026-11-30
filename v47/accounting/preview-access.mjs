// UI-only gate; not a Firestore security boundary. No financial data is read or written.
export function checkAccountingAccess({requestedSchool,selectedSchool,uid,session,currentUid}){
 if(typeof requestedSchool!=="string"||!/^\d{9}$/.test(requestedSchool)||requestedSchool!==selectedSchool||typeof uid!=="string"||!uid||uid!==currentUid||!session||session.schoolId!==requestedSchool||session.uid!==uid||session.role!=="school_admin"||session.authorization!=="firestore-verified-read")throw Error("Accounting खोल्न प्रमाणित School Admin अनुमति आवश्यक छ।");
 return true;
}
