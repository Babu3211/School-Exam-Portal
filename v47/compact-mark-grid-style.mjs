// Presentation only: the V46 grid, permissions and marks values stay unchanged.
export const compactMarkGridStyle=`
#v46GridBody .iemis-subject-picker{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));gap:3px 8px;margin:6px 0 8px;padding:4px 0}
#v46GridBody .iemis-subject-picker>label,#v46GridBody .iemis-subject-picker>.grid-subject-unavailable{display:flex!important;align-items:center;gap:6px!important;min-width:0;min-height:36px;margin:0!important;padding:3px 2px!important;font-size:13px!important;line-height:1.25;white-space:normal;overflow-wrap:anywhere;box-sizing:border-box}
#v46GridBody .iemis-subject-picker input[type=checkbox]{width:18px!important;height:18px!important;flex:none;margin:0!important}
#v46GridBody .iemis-subject-picker>.grid-subject-unavailable{color:#64748b;background:none!important;border:0!important;opacity:.75;cursor:help}
#v46GridBody .iemis-subject-picker>.grid-subject-unavailable:before{content:'–';flex:none;width:18px;text-align:center}
#v46GridStatus:empty,#subjectScopeNotice:empty,#v46GridMissingSettings[hidden],#subjectScopeNotice[hidden]{display:none!important}
#v46GridStatus{font-size:12px!important;line-height:1.35!important;margin:4px 0!important}
@media(max-width:700px){
 main .compact-marks-workspace .marks-entry-mode,main .compact-marks-workspace .marks-grid-tools{gap:6px!important;margin:6px 0!important}
 #v46GridBody th,#v46GridBody td{padding:5px 6px!important;font-size:12px!important}
 #v46GridBody input[type=checkbox]{width:18px;height:18px}
 .marks-student-search{margin:5px 0!important}
}
`;