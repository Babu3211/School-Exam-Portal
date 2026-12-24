// UI preference only; the report reader and Rules independently authorize access.
export function reviewedSaveReportAvailable({school,actor,classId,term}){
 return school?.id===actor?.schoolId && school?.active===true && school.rosterManifestMode==='ready' && school.sparkReviewedClassSavesEnabled===true
  && actor?.active===true && ['school_admin','teacher','viewer'].includes(actor.role)
  && /^(?:[1-9]|1[0-2])$/.test(classId) && ['1st','2nd','3rd','final'].includes(term);
}
