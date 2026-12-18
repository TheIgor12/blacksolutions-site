/* Sistemas na internet (Clinicorp, UniClinika e qualquer outro):
   o robô abre o sistema numa janela própria, com o login da própria clínica, e
   1. guarda sozinho todo arquivo que o sistema baixar (exportações em Excel, CSV ou PDF);
   2. lê as listas que o próprio sistema carrega nas telas (pacientes, agenda, financeiro);
   3. destaca em dourado os botões de exportar, para a pessoa saber onde clicar se precisar.
   Nada é enviado a terceiros: os dados ficam no computador até irem para o BlackFlow. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const MAX_LINHAS_POR_LISTA = 200000;
const RX_EXPORTAR = /export|backup|baixar (os )?dados|download (dos|de) dados|planilha/i;
const RX_PERIGO = /exclu|apag|delet|remov|cancel|sair|logout/i;

function planificar(o, pre, out) {
  out = out || {};
  Object.entries(o || {}).forEach(([k, v]) => {
    const kk = pre ? pre + '.' + k : k;
    if (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length <= 30 && kk.split('.').length < 3) planificar(v, kk, out);
    else if (Array.isArray(v)) { if (v.length && typeof v[0] !== 'object') out[kk] = v.join(', '); }
    else out[kk] = v;
  });
  return out;
}

/* Acha listas de objetos dentro de uma resposta JSON qualquer. */
function listasNoJSON(j, caminho, out) {
  out = out || [];
  if (Array.isArray(j)) {
    const objs = j.filter(x => x && typeof x === 'object' && !Array.isArray(x));
    if (objs.length && objs.length >= j.length * 0.8) {
      const amostra = objs.slice(0, 20).map(o => Object.keys(planificar(o)));
      const media = amostra.reduce((s, k) => s + k.length, 0) / amostra.length;
      if (media >= 3) out.push({ caminho, objs });
    }
    j.slice(0, 5).forEach((x, i) => { if (x && typeof x === 'object') listasNoJSON(x, caminho + '[' + i + ']', out); });
  } else if (j && typeof j === 'object') {
    Object.entries(j).forEach(([k, v]) => { if (v && typeof v === 'object') listasNoJSON(v, caminho ? caminho + '.' + k : k, out); });
  }
  return out;
}

class CapturaWeb {
  constructor(win, aviso) {
    this.win = win; this.aviso = aviso || (() => {});
    this.listas = new Map(); /* chave -> { nome, colunas:Set, linhas:Map(json->obj) } */
    this.arquivos = [];
    this.pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'robo-bf-web-'));
    this._ligar();
  }
  _ligar() {
    const wc = this.win.webContents;
    const pend = new Map();
    try { wc.debugger.attach('1.3'); } catch (e) { /* já ligado */ }
    wc.debugger.sendCommand('Network.enable', { maxTotalBufferSize: 200 * 1024 * 1024, maxResourceBufferSize: 50 * 1024 * 1024 }).catch(() => {});
    wc.debugger.on('message', async (_e, metodo, p) => {
      if (metodo === 'Network.responseReceived') {
        const mt = (p.response && p.response.mimeType) || '';
        if (/json/i.test(mt) && p.response.status < 400) pend.set(p.requestId, p.response.url);
      } else if (metodo === 'Network.loadingFinished' && pend.has(p.requestId)) {
        const url = pend.get(p.requestId); pend.delete(p.requestId);
        try {
          const r = await wc.debugger.sendCommand('Network.getResponseBody', { requestId: p.requestId });
          const texto = r.base64Encoded ? Buffer.from(r.body, 'base64').toString('utf8') : r.body;
          if (texto.length > 80 * 1024 * 1024) return;
          this._guardarJSON(url, JSON.parse(texto));
        } catch (e) { /* resposta que não é lista: ignora */ }
      }
    });
    wc.session.on('will-download', (_e, item) => {
      const destino = path.join(this.pasta, Date.now() + '-' + item.getFilename().replace(/[^\w.\- ]+/g, '_'));
      item.setSavePath(destino);
      item.once('done', (_ev, estado) => {
        if (estado === 'completed') { this.arquivos.push({ nome: item.getFilename(), caminho: destino }); this.aviso({ tipo: 'arquivo', nome: item.getFilename(), total: this.arquivos.length }); }
      });
    });
    wc.on('did-finish-load', () => this.destacarExportar());
    wc.on('did-navigate-in-page', () => setTimeout(() => this.destacarExportar(), 800));
  }
  _guardarJSON(url, j) {
    let rota = url; try { const u = new URL(url); rota = u.hostname + u.pathname.replace(/\/\d+(?=\/|$)/g, '/:id').replace(/\/[0-9a-f-]{20,}(?=\/|$)/gi, '/:id'); } catch (e) { /* nada */ }
    listasNoJSON(j, '').forEach(({ caminho, objs }) => {
      const chave = rota + (caminho ? '#' + caminho : '');
      let L = this.listas.get(chave);
      if (!L) { L = { nome: chave.replace(/^[^/]+\//, '').replace(/[/#.:\[\]]+/g, ' ').trim().slice(0, 60) || 'lista', colunas: new Set(), linhas: new Map() }; this.listas.set(chave, L); }
      objs.forEach(o => {
        if (L.linhas.size >= MAX_LINHAS_POR_LISTA) return;
        const f = planificar(o); Object.keys(f).forEach(k => L.colunas.add(k));
        L.linhas.set(JSON.stringify(f), f);
      });
    });
    this.aviso({ tipo: 'listas', total: this.totalRegistros() });
  }
  totalRegistros() { let n = 0; this.listas.forEach(L => { n += L.linhas.size; }); return n; }
  tabelas(origem) {
    const out = [];
    this.listas.forEach(L => {
      if (!L.linhas.size) return;
      const colunas = [...L.colunas];
      out.push({ origem, nome: L.nome, colunas, linhas: [...L.linhas.values()].map(o => colunas.map(k => o[k] == null ? '' : (typeof o[k] === 'object' ? JSON.stringify(o[k]) : o[k]))) });
    });
    return out;
  }
  destacarExportar() {
    const js = `(() => {
      const RX = ${RX_EXPORTAR}, PERIGO = ${RX_PERIGO};
      if (!document.getElementById('robo-bf-estilo')) {
        const st = document.createElement('style'); st.id = 'robo-bf-estilo';
        st.textContent = '.robo-bf-alvo{outline:3px solid #d9b45e!important;outline-offset:2px!important;border-radius:6px!important;box-shadow:0 0 0 6px rgba(217,180,94,.25)!important}';
        document.head.appendChild(st);
      }
      let n = 0;
      document.querySelectorAll('a,button,[role=button],[role=menuitem],li,span').forEach(el => {
        const t = (el.innerText || el.getAttribute('aria-label') || el.title || '').trim();
        if (!t || t.length > 40 || PERIGO.test(t) || !RX.test(t)) return;
        if (el.closest('.robo-bf-alvo')) return;
        el.classList.add('robo-bf-alvo'); n++;
      });
      return n;
    })()`;
    this.win.webContents.executeJavaScript(js, true).catch(() => 0);
  }
  limpar() { try { fs.rmSync(this.pasta, { recursive: true, force: true }); } catch (e) { /* nada */ } }
}

module.exports = { CapturaWeb, listasNoJSON, planificar };
