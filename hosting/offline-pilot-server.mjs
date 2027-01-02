// Explicit invented-data own-hosting pilot. Never enable this on a real school database.
import {createPrivateKey} from 'node:crypto';
import {createExperimentalOfflineDevices,experimentalDeviceHandlers} from './offline-device-server.mjs';
import {createExperimentalClassAttendanceReplay} from './offline-class-attendance-replay.mjs';
import {experimentalOfflineHandlers} from './offline-academic-replay.mjs';
import {createExperimentalAdminMarksReplay} from './offline-admin-marks-replay.mjs';
import {createExperimentalTeacherMarksReplay} from './offline-teacher-marks-replay.mjs';
import {createOfflineMarksCatalog} from './offline-marks-catalog.mjs';

export function createOfflinePilotHandlers({storage,rules,site,config,inventedData}={}){
 if(site===undefined)return {};
 if(!inventedData||!config||!Array.isArray(config.allowSchools)||!config.allowSchools.length||
    config.allowSchools.some(id=>typeof id!=='string'||!/^\d{5,20}$/.test(id))||
    typeof config.replayKey!=='string'||!(/^[a-f0-9]{64}$/.test(config.replayKey)))throw Error('Offline pilot requires explicitly isolated invented schools and signing keys');
 const allowSchool=id=>config.allowSchools.includes(id);
 const devices=createExperimentalOfflineDevices({storage,rules,allowSchool,signingKey:createPrivateKey(config.devicePrivateKey)});
 if(devices.publicKey!==site.publicKey)throw Error('Offline pilot server key mismatch');
 const opts={storage,rules,allowSchool,signingKey:Buffer.from(config.replayKey,'hex')};
 const handlers=experimentalOfflineHandlers(null,createExperimentalTeacherMarksReplay(opts),{classAttendance:createExperimentalClassAttendanceReplay(opts),adminMarks:createExperimentalAdminMarksReplay(opts)});
 // Do not expose the unfinished individual-attendance or other experimental routes.
 const names=['classAttendanceBasis','classAttendanceReplay','teacherMarksBasis','teacherMarksReplay','adminMarksBasis','adminMarksReplay'];
 return {...experimentalDeviceHandlers(devices),'offline:marksCatalog':createOfflineMarksCatalog(opts),...Object.fromEntries(names.map(n=>['offline:'+n,handlers['offline:'+n]]))};
}
