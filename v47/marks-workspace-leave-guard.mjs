// Local UI state only. No credentials, persistence, or school data transfer.
export function marksInputSnapshot(body){
 return JSON.stringify([...body.querySelectorAll('input')].map(input=>input.type==='checkbox'?input.checked:input.value));
}
export function mayLeaveMarksWorkspace({controllers=[],confirmDiscard,onBusy}){
 const active=controllers.filter(Boolean);
 if(active.some(c=>c.hasPendingOperation?.()===true)){onBusy?.();return false}
 return !active.some(c=>c.hasPendingChanges?.()===true)||confirmDiscard()===true;
}
