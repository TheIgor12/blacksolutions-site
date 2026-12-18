'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('robo', {
  procurar: () => ipcRenderer.invoke('procurar'),
  escolherBanco: caminho => ipcRenderer.invoke('escolherBanco', caminho),
  escolherArquivo: () => ipcRenderer.invoke('escolherArquivo'),
  abrirWeb: (id, endereco) => ipcRenderer.invoke('abrirWeb', id, endereco),
  montar: () => ipcRenderer.invoke('montar'),
  blackflow: () => ipcRenderer.invoke('blackflow'),
  confirmar: () => ipcRenderer.invoke('confirmar'),
  abrirPasta: p => ipcRenderer.invoke('abrirPasta', p),
  aoEtapa: f => ipcRenderer.on('etapa', (_e, d) => f(d)),
  aoCaptura: f => ipcRenderer.on('captura', (_e, d) => f(d))
});
