// UI preference only; the report reader and Rules independently authorize access.
export function reviewedSaveReportAvailable({school,actor,classId,term}){
 return school?.id===actor?.schoolId && school?.active===true && school.rosterManifestMode==='ready' && school.sparkReviewedClassSavesEnabled===true
  && actor?.active===true && ['school_admin','teacher','viewer'].includes(actor.role)
  && /^(?:ECD|LKG|UKG|[1-9]|1[012])$/.test(classId) && ['weekly','monthly','1st','2nd','3rd','final'].includes(term);
}
