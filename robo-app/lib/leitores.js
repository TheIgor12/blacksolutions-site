/* Leitores de banco de dados de sistemas instalados no computador.
   Tudo é lido de uma CÓPIA do arquivo, em modo somente leitura: o sistema antigo nunca é alterado. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const LIMITE_LINHAS = 500000;
const MAX_BYTES = 1.5 * 1024 * 1024 * 1024;

function copiaTemporaria(arq) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'robo-bf-'));
  const dest = path.join(dir, path.basename(arq));
  fs.copyFileSync(arq, dest);
  for (const suf of ['-wal', '-shm', '-journal']) { if (fs.existsSync(arq + suf)) fs.copyFileSync(arq + suf, dest + suf); }
  return { dest, limpar: () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* nada */ } } };
}

function valor(v) {
  if (v == null) return '';
  if (v instanceof Date) return isNaN(v) ? '' : v.toISOString().slice(0, 10).split('-').reverse().join('/') + (v.getUTCHours() || v.getUTCMinutes() ? ' ' + v.toISOString().slice(11, 16) : '');
  if (typeof v === 'bigint') return v.toString();
  if (Buffer.isBuffer(v) || v instanceof Uint8Array) return '';
  if (typeof v === 'object') return JSON.stringify(v);
  return v;
}

/* ---------- SQLite (sistemas em Python, Electron, Java e muitos outros) ---------- */
let SQL = null;
async function sqlite(arq) {
  if (!SQL) SQL = await require('sql.js')();
  const c = copiaTemporaria(arq);
  try {
    const db = new SQL.Database(fs.readFileSync(c.dest));
    const nomes = db.exec("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'");
    const tabs = [];
    for (const [nome] of (nomes[0] ? nomes[0].values : [])) {
      const r = db.exec(`SELECT * FROM "${String(nome).replace(/"/g, '""')}" LIMIT ${LIMITE_LINHAS}`);
      if (!r[0]) { tabs.push({ nome, colunas: [], linhas: [] }); continue; }
      tabs.push({ nome, colunas: r[0].columns, linhas: r[0].values.map(l => l.map(valor)) });
    }
    db.close();
    return tabs;
  } finally { c.limpar(); }
}

/* ---------- Microsoft Access (.mdb, .accdb), comum em sistemas antigos do Windows ---------- */
async function access(arq, senha) {
  const MDBReader = (await import('mdb-reader')).default;
  const c = copiaTemporaria(arq);
  try {
    const reader = new MDBReader(fs.readFileSync(c.dest), senha ? { password: senha } : undefined);
    return reader.getTableNames().map(nome => {
      const t = reader.getTable(nome);
      const colunas = t.getColumnNames();
      const linhas = t.getData({ rowLimit: LIMITE_LINHAS }).map(o => colunas.map(k => valor(o[k])));
      return { nome, colunas, linhas };
    });
  } finally { c.limpar(); }
}

/* ---------- dBase / Clipper (.dbf) ---------- */
function dbf(arq) {
  const b = fs.readFileSync(arq);
  const n = b.readUInt32LE(4), hlen = b.readUInt16LE(8), rlen = b.readUInt16LE(10);
  const campos = [];
  for (let p = 32; p < hlen - 1 && b[p] !== 0x0D; p += 32) {
    campos.push({ nome: b.toString('latin1', p, p + 11).replace(/\0.*$/, '').trim(), tipo: String.fromCharCode(b[p + 11]), tam: b[p + 16] });
  }
  const linhas = [];
  for (let i = 0; i < n && i < LIMITE_LINHAS; i++) {
    const ini = hlen + i * rlen; if (ini + rlen > b.length) break;
    if (b[ini] === 0x2A) continue; /* registro apagado */
    let p = ini + 1; const l = [];
    for (const f of campos) {
      let s = b.toString('latin1', p, p + f.tam).trim(); p += f.tam;
      if (f.tipo === 'D' && /^\d{8}$/.test(s)) s = `${s.slice(6, 8)}/${s.slice(4, 6)}/${s.slice(0, 4)}`;
      else if (f.tipo === 'L') s = /[YyTtSs]/.test(s) ? 'Sim' : /[NnFf]/.test(s) ? 'Não' : '';
      l.push(s);
    }
    linhas.push(l);
  }
  return [{ nome: path.basename(arq).replace(/\.dbf$/i, ''), colunas: campos.map(f => f.nome), linhas }];
}

/* ---------- Firebird / InterBase (.fdb, .gdb), padrão de muitos sistemas em Delphi ---------- */
function firebird(arq, opts) {
  opts = opts || {};
  const Firebird = require('node-firebird');
  const tentativas = (opts.senhas || ['masterkey', 'masterke']).map(password => ({ host: '127.0.0.1', port: 3050, database: arq, user: opts.usuario || 'SYSDBA', password, lowercase_keys: false, encoding: 'WIN1252' }));
  const q = (db, sql) => new Promise((res, rej) => db.query(sql, (e, r) => e ? rej(e) : res(r || [])));
  const conectar = o => new Promise((res, rej) => Firebird.attach(o, (e, db) => e ? rej(e) : res(db)));
  return (async () => {
    let db = null, ultimo = null;
    for (const o of tentativas) { try { db = await conectar(o); break; } catch (e) { ultimo = e; } }
    if (!db) throw new Error('O banco Firebird não abriu com a senha padrão. Detalhe: ' + (ultimo && ultimo.message));
    try {
      const rel = await q(db, "SELECT TRIM(RDB$RELATION_NAME) AS NOME FROM RDB$RELATIONS WHERE COALESCE(RDB$SYSTEM_FLAG,0)=0 AND RDB$VIEW_BLR IS NULL");
      const tabs = [];
      for (const r of rel) {
        const nome = String(r.NOME).trim();
        const linhas = await q(db, `SELECT FIRST ${LIMITE_LINHAS} * FROM "${nome}"`);
        const colunas = linhas.length ? Object.keys(linhas[0]) : [];
        tabs.push({ nome, colunas, linhas: linhas.map(o => colunas.map(k => valor(o[k]))) });
      }
      return tabs;
    } finally { db.detach(); }
  })();
}

const TIPOS = {
  '.db': 'sqlite', '.sqlite': 'sqlite', '.sqlite3': 'sqlite', '.s3db': 'sqlite', '.db3': 'sqlite',
  '.mdb': 'access', '.accdb': 'access', '.dbf': 'dbf', '.fdb': 'firebird', '.gdb': 'firebird'
};

function ehSqlite(arq) {
  try { const fd = fs.openSync(arq, 'r'); const b = Buffer.alloc(16); fs.readSync(fd, b, 0, 16, 0); fs.closeSync(fd); return b.toString('latin1') === 'SQLite format 3\0'; }
  catch (e) { return false; }
}

async function lerBanco(arq, opts) {
  const ext = path.extname(arq).toLowerCase();
  const st = fs.statSync(arq);
  if (st.size > MAX_BYTES) throw new Error('Arquivo grande demais para ler de uma vez (' + Math.round(st.size / 1048576) + ' MB).');
  let tipo = TIPOS[ext];
  if (ehSqlite(arq)) tipo = 'sqlite';
  if (!tipo) throw new Error('Tipo de banco não reconhecido: ' + ext);
  let tabs;
  if (tipo === 'sqlite') tabs = await sqlite(arq);
  else if (tipo === 'access') tabs = await access(arq, opts && opts.senha);
  else if (tipo === 'dbf') tabs = dbf(arq);
  else tabs = await firebird(arq, opts);
  return { tipo, tabs: tabs.map(t => Object.assign(t, { origem: path.basename(arq) })) };
}

module.exports = { lerBanco, TIPOS, ehSqlite, dbf, sqlite, access };
