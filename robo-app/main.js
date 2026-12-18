/* Robô de Transferência BlackFlow para computador (Windows e Mac).
   Fluxo: procurar o sistema antigo -> ler os dados -> abrir o BlackFlow -> mostrar o resumo -> gravar após a confirmação. */
'use strict';
const { app, BrowserWindow, ipcMain, shell, dialog } = require('electron');
const fs = require('fs');
const path = require('path');
const detectar = require('./lib/detectar');
const { lerBanco } = require('./lib/leitores');
const { acharCadastro } = require('./lib/relacionar');
const { tabelasDoArquivo, ehClinicorp, montarPlanilha, salvarCopia } = require('./lib/pipeline');
const { CapturaWeb } = require('./lib/web');
const BF = require('./lib/blackflow');

let janela = null, janelaBF = null, janelaWeb = null, captura = null;
const S = { bancos: [], escolhido: null, envio: null };

const enviarUI = (canal, dados) => { if (janela && !janela.isDestroyed()) janela.webContents.send(canal, dados); };
const etapa = (id, texto, extra) => enviarUI('etapa', Object.assign({ id, texto }, extra || {}));
const comLimite = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('demorou demais')), ms))]);

function criarJanela() {
  janela = new BrowserWindow({
    width: 980, height: 720, minWidth: 760, minHeight: 600, title: 'Robô de Transferência BlackFlow', backgroundColor: '#0a1733',
    icon: path.join(__dirname, 'build', 'icone.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false }
  });
  janela.removeMenu();
  janela.loadFile(path.join(__dirname, 'ui', 'index.html'));
  janela.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
}

/* ---------- 1. Procurar ---------- */
async function lerCandidato(c) {
  if (c.pasta) {
    const tabs = [];
    for (const f of c.arquivos) { try { const r = await lerBanco(f); r.tabs.forEach(t => { t.origem = path.basename(c.caminho); tabs.push(t); }); } catch (e) { /* arquivo dbf com defeito: pula */ } }
    return { tipo: 'dbf', tabs };
  }
  return lerBanco(c.caminho);
}

async function procurar() {
  etapa('procurar', 'Procurando o sistema antigo neste computador');
  const programas = await detectar.programasAbertos();
  const web = detectar.sistemasWebAbertos(programas);
  const pastas = detectar.pastasParaProcurar(programas);
  const cands = detectar.procurarBancos(pastas, { max: 60 });
  etapa('procurar', `Achei ${cands.length} arquivo(s) de dados. Conferindo quais são de clínica`, { total: cands.length });
  const bons = [];
  let i = 0;
  for (const c of cands) {
    i++;
    etapa('procurar', `Conferindo ${i} de ${cands.length}: ${path.basename(c.caminho)}`, { feitos: i, total: cands.length });
    try {
      const r = await comLimite(lerCandidato(c), 90000);
      const cad = acharCadastro(r.tabs);
      if (!cad) continue;
      const assinatura = r.tabs.map(t => t.nome.toLowerCase()).sort().join('|');
      bons.push({ caminho: c.caminho, nome: path.basename(c.caminho), tipo: r.tipo, modificado: c.modificado, pacientes: cad.tab.linhas.length, tabelas: r.tabs.length, cadastro: cad.tab.nome, assinatura, tabs: r.tabs });
    } catch (e) { /* protegido por senha ou em uso: segue */ }
  }
  /* Cópias de backup têm a mesma estrutura: fica só a mais recente de cada sistema. */
  const porSistema = new Map();
  bons.forEach(b => { const a = porSistema.get(b.assinatura); if (!a || b.modificado > a.modificado) porSistema.set(b.assinatura, b); });
  S.bancos = [...porSistema.values()].sort((a, b) => (b.pacientes - a.pacientes) || (b.modificado - a.modificado));
  return {
    bancos: S.bancos.map(({ tabs, assinatura, ...resto }) => resto),
    web: web.map(w => ({ id: w.id, nome: w.nome })),
    sistemasWeb: detectar.SISTEMAS_WEB.map(w => ({ id: w.id, nome: w.nome, endereco: w.endereco, dica: w.dica }))
  };
}

/* ---------- 2a. Sistema na internet ---------- */
function abrirWeb(id, endereco) {
  const def = detectar.SISTEMAS_WEB.find(w => w.id === id) || { id: 'outro', nome: 'Sistema na internet' };
  let url = endereco || def.endereco;
  if (!/^https?:\/\//i.test(url || '')) url = 'https://' + String(url || '').replace(/^\/+/, '');
  if (janelaWeb && !janelaWeb.isDestroyed()) janelaWeb.close();
  janelaWeb = new BrowserWindow({ width: 1280, height: 860, title: def.nome + ' (aberto pelo Robô BlackFlow)', webPreferences: { partition: 'persist:sistema-antigo', contextIsolation: true, sandbox: true } });
  janelaWeb.removeMenu();
  captura = new CapturaWeb(janelaWeb, a => enviarUI('captura', Object.assign({ registros: captura ? captura.totalRegistros() : 0, arquivos: captura ? captura.arquivos.length : 0 }, a)));
  janelaWeb.loadURL(url).catch(() => { if (def.alternativo) janelaWeb.loadURL(def.alternativo).catch(() => {}); });
  janelaWeb.on('closed', () => { janelaWeb = null; enviarUI('captura', { tipo: 'fechada' }); });
  S.escolhido = { tipo: 'web', id: def.id, nome: def.nome };
  return { ok: true, dica: def.dica || '' };
}

/* ---------- 3. Montar os arquivos para o BlackFlow ---------- */
function montarEnvio() {
  const arquivos = []; let resumo = null; let tabs = [];
  if (S.escolhido.tipo === 'banco') {
    const b = S.bancos.find(x => x.caminho === S.escolhido.caminho);
    tabs = b.tabs;
  } else {
    if (!captura) throw new Error('O sistema na internet não foi aberto.');
    captura.arquivos.forEach(a => {
      const dados = fs.readFileSync(a.caminho);
      if (ehClinicorp(a.nome, dados)) arquivos.push({ nome: a.nome, dados });
      else { try { tabs = tabs.concat(tabelasDoArquivo(a.nome, dados)); } catch (e) { /* PDF ou formato desconhecido */ } }
    });
    tabs = tabs.concat(captura.tabelas(S.escolhido.nome));
  }
  if (tabs.length) {
    resumo = montarPlanilha(tabs);
    if (Object.values(resumo.contagem).some(n => n > 0)) arquivos.push({ nome: 'modelo_importacao_blackflow.xlsx', dados: resumo.dados });
  }
  if (!arquivos.length) throw new Error('Ainda não encontrei dados para levar. Abra as telas de pacientes, agenda e financeiro do sistema, ou use a opção de exportar dele.');
  let copia = '';
  try {
    const pasta = path.join(app.getPath('documents'), 'Robô BlackFlow', new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-'));
    arquivos.forEach(a => { copia = salvarCopia(pasta, a.nome, a.dados); });
    copia = path.dirname(copia);
  } catch (e) { copia = ''; }
  S.envio = { arquivos, copia };
  return { contagem: resumo ? resumo.contagem : null, avisos: resumo ? resumo.avisos.slice(0, 30) : [], totalAvisos: resumo ? resumo.totalAvisos : 0, clinicorp: arquivos.filter(a => a.nome !== 'modelo_importacao_blackflow.xlsx').map(a => a.nome), copia };
}

/* ---------- 4. BlackFlow ---------- */
async function abrirBlackFlow() {
  if (!janelaBF || janelaBF.isDestroyed()) {
    janelaBF = new BrowserWindow({ width: 1280, height: 860, title: 'BlackFlow (aberto pelo Robô)', webPreferences: { partition: 'persist:blackflow', contextIsolation: true, sandbox: true } });
    janelaBF.removeMenu();
    janelaBF.on('closed', () => { janelaBF = null; });
    await janelaBF.loadURL(BF.ENDERECO);
  }
  janelaBF.show();
  etapa('blackflow', 'Abrindo o BlackFlow');
  const e = await BF.aguardarLogin(janelaBF, a => { if (a.tipo === 'login') etapa('login', 'Entre no BlackFlow com o e-mail e a senha da clínica, na janela que abriu. O robô continua sozinho depois.'); });
  if (!e.pode) throw new Error('Este usuário do BlackFlow não tem permissão para importar dados. Entre com o usuário da proprietária da clínica.');
  etapa('preparando', 'Colocando os dados na tela de importação do BlackFlow');
  const itens = await BF.preparar(janelaBF, S.envio.arquivos);
  if (!itens || !itens.length) throw new Error('O BlackFlow não reconheceu nenhuma aba nos arquivos.');
  janela.focus();
  return { clinica: e.clinica, itens };
}

async function confirmar() {
  etapa('gravando', 'Gravando no BlackFlow');
  const r = await BF.gravar(janelaBF, a => { if (a.tipo === 'sincronizando') etapa('sincronizando', 'Enviando para a nuvem do BlackFlow'); });
  return r;
}

/* ---------- Ligações com a tela ---------- */
const seguro = f => async (_e, ...a) => { try { return { ok: true, r: await f(...a) }; } catch (e) { return { ok: false, erro: e.message || String(e) }; } };
ipcMain.handle('procurar', seguro(procurar));
ipcMain.handle('escolherBanco', seguro(caminho => { S.escolhido = { tipo: 'banco', caminho }; return true; }));
ipcMain.handle('abrirWeb', seguro(abrirWeb));
ipcMain.handle('montar', seguro(montarEnvio));
ipcMain.handle('blackflow', seguro(abrirBlackFlow));
ipcMain.handle('confirmar', seguro(confirmar));
ipcMain.handle('abrirPasta', seguro(p => shell.openPath(p)));
ipcMain.handle('escolherArquivo', seguro(async () => {
  const r = await dialog.showOpenDialog(janela, { title: 'Escolha o arquivo de dados do sistema antigo', properties: ['openFile'], filters: [{ name: 'Bancos de dados', extensions: ['db', 'sqlite', 'sqlite3', 's3db', 'db3', 'mdb', 'accdb', 'fdb', 'gdb', 'dbf'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  const c = r.filePaths[0];
  const lido = await lerBanco(c);
  const cad = acharCadastro(lido.tabs);
  const b = { caminho: c, nome: path.basename(c), tipo: lido.tipo, modificado: fs.statSync(c).mtimeMs, pacientes: cad ? cad.tab.linhas.length : 0, tabelas: lido.tabs.length, cadastro: cad ? cad.tab.nome : '', tabs: lido.tabs };
  S.bancos.unshift(b); S.escolhido = { tipo: 'banco', caminho: c };
  const { tabs, ...resto } = b; return resto;
}));

app.whenReady().then(criarJanela);
app.on('window-all-closed', () => { if (captura) captura.limpar(); app.quit(); });
