// Computer-width presentation only. Phones, print, saved data and permissions are unchanged.
// On a wide screen each field keeps a readable fixed width and fields flow side by side,
// so Class/Term boxes no longer stretch across the page. Applied last to every module.
const field=':is(label:has(>input:not([type=checkbox]):not([type=radio]):not([type=hidden])),label:has(>select),label:has(>textarea)):not([hidden])';
const skip=':not(td *):not(th *):not(.marks-grid-import):not(.iemis-subject-picker *):not(.settings-component-row *)';
const control=':is(input:not([type=checkbox]):not([type=radio]):not([type=hidden]),select)';
const scope='main:not(#desktopA):not(#desktopB)';
export const DESKTOP_FIELD_WIDTH=280;
export const desktopLayoutStyle=`@media screen and (min-width:851px){
 :host{background:transparent!important}
 ${scope} ${field}${skip}{display:inline-flex;flex-direction:column;align-items:stretch;gap:5px;box-sizing:border-box;width:${DESKTOP_FIELD_WIDTH}px;max-width:100%;margin:6px 14px 6px 0;vertical-align:bottom;font-size:13px;font-weight:600;line-height:1.4}
 ${scope} ${field}${skip}>${control}{display:block;box-sizing:border-box;width:100%!important;max-width:100%!important;min-width:0;flex:none;height:44px;min-height:44px;margin:0!important;padding:8px 10px;background-color:#fff;border:1px solid #c3d2e2;border-radius:8px;font-size:14px;font-weight:400}
 ${scope} ${field}${skip}>${control}:disabled{background-color:#f3f6fa}
 ${scope} label:has(>textarea):not([hidden])${skip}{width:100%;max-width:720px}
 ${scope} :is(.marks-filters,.report-filters,.attendance-filters){display:flex!important;flex-wrap:wrap;align-items:flex-end;justify-content:flex-start;gap:10px 14px}
 ${scope} :is(.marks-filters,.report-filters,.attendance-filters)>${field}${skip}{flex:0 0 220px;width:220px;margin:0}
 ${scope} :is(.marks-filters,.report-filters)>label:has(#subjectId,#reportSource):not([hidden]){flex-basis:${DESKTOP_FIELD_WIDTH}px;width:${DESKTOP_FIELD_WIDTH}px}
 ${scope} label:has(>:is(#nameEnglish,#nameNepali,#addressEnglish,#addressNepali)):not([hidden]){width:440px}
 ${scope} :is(#manualStaffForm,#staffEditForm){grid-template-columns:repeat(auto-fill,${DESKTOP_FIELD_WIDTH}px);gap:10px 14px;align-items:end}
 ${scope} :is(#manualStaffForm,#staffEditForm)>label:not([hidden]){margin:0}
 ${scope} :is(section,form,div):not(.record-actions):not(.marks-excel)>label:not([hidden])~button:not([hidden]):not(td *){vertical-align:bottom;min-height:44px;margin-block:6px}
 ${scope} button:not([hidden]):has(+label:not([hidden])){margin-inline-end:14px}
 ${scope} :is(.bar,.record-actions,.student-list-actions,.subject-list-actions):has(>label:not([hidden])){align-items:flex-end}
 ${scope} :is(.bar,.record-actions,.student-list-actions,.subject-list-actions)>label:not([hidden]){margin:0}
 ${scope} :is(.bar,.record-actions,.student-list-actions,.subject-list-actions)>button:not([hidden]){margin-block:0;min-height:44px}
 ${scope} .student-form-grid:not([hidden]){display:flex;flex-wrap:wrap;gap:10px 14px;align-items:flex-end}
 ${scope} .student-form-grid>label:not([hidden]){margin:0}
 ${scope} .student-group-button{width:440px;max-width:100%}
 ${scope} textarea{max-width:720px}
}`;
