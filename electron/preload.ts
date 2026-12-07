import { contextBridge, ipcRenderer } from 'electron';
import type { AppApi } from '../src/shared/types';
const api: AppApi = {
  snapshot: () => ipcRenderer.invoke('hub:snapshot'),
  saveClient: (input) => ipcRenderer.invoke('hub:saveClient', input),
  archiveClient: (id, archived) => ipcRenderer.invoke('hub:archiveClient', id, archived),
  saveDeal: (input) => ipcRenderer.invoke('hub:saveDeal', input),
  saveDealPayment: (dealId, input) => ipcRenderer.invoke('hub:saveDealPayment', dealId, input),
  deleteDealPayment: (dealId, paymentId) => ipcRenderer.invoke('hub:deleteDealPayment', dealId, paymentId),
  archiveDeal: (id, archived) => ipcRenderer.invoke('hub:archiveDeal', id, archived),
  moveDeal: (id, stageId) => ipcRenderer.invoke('hub:moveDeal', id, stageId),
  saveTask: (input) => ipcRenderer.invoke('hub:saveTask', input),
  saveNote: (input) => ipcRenderer.invoke('hub:saveNote', input),
  deleteTask: (id) => ipcRenderer.invoke('hub:deleteTask', id),
  deleteNote: (id) => ipcRenderer.invoke('hub:deleteNote', id),
  saveStage: (input) => ipcRenderer.invoke('hub:saveStage', input),
  reorderStages: (ids) => ipcRenderer.invoke('hub:reorderStages', ids),
  deleteStage: (id) => ipcRenderer.invoke('hub:deleteStage', id),
  settings: () => ipcRenderer.invoke('hub:settings'),
  setTextScale: (scale) => ipcRenderer.invoke('hub:setTextScale', scale),
  exportBackup: () => ipcRenderer.invoke('hub:exportBackup'),
  restoreBackup: () => ipcRenderer.invoke('hub:restoreBackup'),
};
contextBridge.exposeInMainWorld('appApi', Object.freeze(api));
