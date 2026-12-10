'use strict';
const {contextBridge,ipcRenderer}=require('electron');
// Only the bundled shell gets these fixed commands; remote views have no preload.
contextBridge.exposeInMainWorld('smssDesktop',Object.freeze({
 command:(action,overwrite=false,subject='',attendanceTerm='')=>ipcRenderer.invoke('smss:desktop:command',action,overwrite,subject,attendanceTerm),
 status:fn=>{ipcRenderer.on('smss:desktop:status',(_e,data)=>fn(data));}
}));
