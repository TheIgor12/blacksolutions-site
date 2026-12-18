/* Teste da ponte com o BlackFlow, usando o código real do BlackFlow servido localmente.
   Uso: node test/teste-blackflow.js <pasta do repositório blacksolutions> */
'use strict';
const assert = require('assert/strict');
const http = require('http');
const fs = require('fs');
const path = require('path');
const BF = require('../lib/blackflow');
const { montarPlanilha } = require('../lib/pipeline');

const RAIZ = process.argv[2];
const PW = process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright';

(async () => {
  const { chromium } = require(PW);
  const srv = http.createServer((q, r) => {
    let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
    const f = path.join(RAIZ, p);
    if (!f.startsWith(RAIZ) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    const tipo = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json' }[path.extname(f)] || 'application/octet-stream';
    r.writeHead(200, { 'content-type': tipo }); r.end(fs.readFileSync(f));
  }).listen(8097);
  const b = await chromium.launch();
  const page = await b.newPage({ serviceWorkers: 'block' });
  const erros = []; page.on('pageerror', e => erros.push(e.message)); page.on('dialog', d => { console.log('caixa aberta pela página:', d.type(), d.message().slice(0, 120)); d.accept(); });
  await page.route('**/*', r => { const u = r.request().url(); return u.startsWith('http://127.0.0.1:8097') || /cdn\.jsdelivr|cdnjs/.test(u) ? r.continue() : r.abort(); });
  await page.goto('http://127.0.0.1:8097/');
  await page.waitForFunction(() => typeof loteLer === 'function' && typeof XLSX !== 'undefined', null, { timeout: 60000 });
  const win = { isDestroyed: () => false, webContents: { executeJavaScript: code => page.evaluate(code) } };

  let e = await BF.estado(win);
  assert.equal(e.logado, false, 'apareceu logado sem login');
  await page.evaluate(() => { UI.auth = null; NV.ativa = false; NV.sessao = { user: { id: 'u' } }; NV.clinicaId = 'c'; NV.papel = 'admin'; S.config.clinica = 'Clínica Teste'; render(); });
  e = await BF.estado(win);
  assert.ok(e.logado && e.pode, 'não reconheceu o login: ' + JSON.stringify(e));
  assert.equal(e.clinica, 'Clínica Teste');

  const tabs = [{ origem: 'clinica.db', nome: 'tb_paciente', colunas: ['id_paciente', 'nm_paciente', 'nr_cpf', 'dt_nasc', 'fone_cel'], linhas: [[1, 'Maria da Silva', '52998224725', '1980-03-15', '47999991111'], [2, 'João Souza', '', '1975-07-02', '47988887777']] },
    { origem: 'clinica.db', nome: 'tb_agenda', colunas: ['id', 'id_paciente', 'dt_agend', 'hr_ini', 'hr_fim', 'ds_proc'], linhas: [[1, 1, '2026-12-20', '09:00', '09:40', 'Podoprofilaxia']] }];
  const m = montarPlanilha(tabs);
  const itens = await BF.preparar(win, [{ nome: 'modelo_importacao_blackflow.xlsx', dados: m.dados }]);
  const tipos = itens.filter(i => i.tipo !== 'ignorar').map(i => i.tipo);
  assert.ok(tipos.includes('pacientes') && tipos.includes('agendamentos'), 'BlackFlow não reconheceu as abas: ' + JSON.stringify(itens));
  assert.equal(itens.find(i => i.tipo === 'pacientes').linhas, 2);
  assert.equal(await page.evaluate(() => UI.view), 'importar');
  assert.equal(await page.evaluate(() => UI.lote.mode), 'substituir');

  const antes = await page.evaluate(() => S.pacientes.length);
  const r = await BF.gravar(win, () => {}, { esperarNuvemMs: 0 });
  const depois = await page.evaluate(() => ({ pac: S.pacientes.map(p => p.nome), ag: S.agendamentos.length }));
  assert.equal(depois.pac.length - antes, 2, 'pacientes não foram gravados: ' + JSON.stringify(depois));
  assert.ok(depois.pac.includes('Maria da Silva'));
  assert.equal(depois.ag, 1);
  const graves = erros.filter(x => !/supabase|fetch|network|Failed to load/i.test(x));
  assert.deepEqual(graves, [], 'erros na página: ' + graves.join(' | '));
  console.log('  ok   ponte com o BlackFlow: login, tela de importação, reconhecimento e gravação');
  await b.close(); srv.close(); process.exit(0);
})().catch(e => { console.log('  FALHA ponte com o BlackFlow: ' + e.message); process.exit(1); });
