/* Procura, sozinho, o sistema antigo da clínica:
   - programas abertos agora (nome do processo e, no Windows, o título da janela);
   - bancos de dados guardados no computador (SQLite, Access, Firebird, dBase);
   - sistemas na internet conhecidos (Clinicorp, UniClinika), abertos depois no navegador do próprio robô. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const { TIPOS } = require('./leitores');

const SISTEMAS_WEB = [
  { id: 'clinicorp', nome: 'Clinicorp', endereco: 'https://sistema.clinicorp.com/', alternativo: 'https://www.clinicorp.com/', processo: /clinicorp/i,
    dica: 'No Clinicorp, a exportação fica em Configurações ou Relatórios, opção Exportar Dados. O robô pega os arquivos sozinho assim que forem baixados.' },
  { id: 'uniclinika', nome: 'UniClinika', endereco: '', processo: /uniclinika|uniclinica|t4i/i,
    dica: 'O UniClinika é usado pela internet, com endereço próprio de cada clínica. O robô lê as listas de pacientes, agenda e financeiro conforme as telas abrem e pega os arquivos exportados.' }
];

const PASTAS_IGNORADAS = /[\\/](windows|system32|syswow64|winsxs|\$recycle\.bin|node_modules|\.git|google|chrome|chromium|microsoft|edge|mozilla|firefox|opera|brave|vivaldi|apple|com\.apple|icloud|onedrive|dropbox|spotify|steam|discord|slack|whatsapp|telegram|zoom|teams|adobe|nvidia|intel|amd|python\d*[\\/]lib|site-packages|packages|caches?|cache|temp|tmp|logs?|crashpad|blackflow|robo-bf-|robô de transferência|robo de transferencia)([\\/]|$)/i;
const NOMES_PROCESSO_SISTEMA = /^(svchost|explorer|dwm|csrss|wininit|winlogon|lsass|services|smss|system|registry|runtimebroker|searchhost|sihost|taskhostw|ctfmon|conhost|fontdrvhost|audiodg|spoolsv|msedge|chrome|firefox|code|electron|node|teams|onedrive|securityhealth.*|widgets.*|phoneexperiencehost|startmenuexperiencehost|textinputhost|shellexperiencehost|applicationframehost|launchd|kernel_task|windowserver|finder|dock|loginwindow|systemuiserver|spotlight|mds.*|cfprefsd|distnoted|usernoted|trustd|coreaudiod|safari)$/i;

function exec(cmd, args) {
  return new Promise(res => execFile(cmd, args, { maxBuffer: 32 * 1024 * 1024, windowsHide: true, timeout: 20000 }, (e, out) => res(e ? '' : String(out))));
}

/* Programas abertos: nome, caminho do executável e título da janela (Windows). */
async function programasAbertos() {
  if (process.platform === 'win32') {
    const cmd = "$t=@{}; Get-Process | Where-Object { $_.MainWindowTitle } | ForEach-Object { $t[[int]$_.Id]=$_.MainWindowTitle }; " +
      "Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath } | ForEach-Object { [pscustomobject]@{Name=$_.Name;Path=$_.ExecutablePath;Cmd=$_.CommandLine;Title=$t[[int]$_.ProcessId]} } | ConvertTo-Json -Compress";
    const out = await exec('powershell.exe', ['-NoProfile', '-Command', cmd]);
    try { const a = JSON.parse(out || '[]'); return (Array.isArray(a) ? a : [a]).map(p => ({ nome: String(p.Name || '').replace(/\.exe$/i, ''), caminho: p.Path, comando: p.Cmd || '', titulo: p.Title || '' })); } catch (e) { return []; }
  }
  const out = await exec('ps', ['-axo', 'args=']);
  return out.split('\n').map(s => s.trim()).filter(Boolean).map(c => { const exe = (c.match(/^(\/.*?\.app\/\S+|\S+)/) || [c])[0]; return { nome: path.basename(exe), caminho: exe, comando: c, titulo: '' }; });
}

function pastasParaProcurar(programas) {
  const home = os.homedir();
  const p = new Set();
  const add = d => { try { if (d && path.resolve(d) !== path.parse(path.resolve(d)).root && path.resolve(d) !== home && fs.existsSync(d) && !PASTAS_IGNORADAS.test(d + path.sep)) p.add(path.resolve(d)); } catch (e) { /* nada */ } };
  programas.forEach(pr => {
    if (!pr.caminho || NOMES_PROCESSO_SISTEMA.test(pr.nome.replace(/\.exe$/i, ''))) return;
    if (/[\\/](windows|system32)[\\/]/i.test(pr.caminho)) return;
    let d = path.dirname(pr.caminho);
    if (process.platform === 'darwin') { const m = pr.caminho.match(/^(.*?\.app)\//); if (m) d = m[1]; else return; }
    add(d); add(path.dirname(d));
    /* Programas em Python, Java ou Node: a pasta do script costuma guardar o banco. */
    (String(pr.comando || '').match(/(?:[A-Za-z]:\\|\/)[^"]*?\.(?:py|pyw|jar|js)\b/gi) || []).forEach(sc => { add(path.dirname(sc)); add(path.dirname(path.dirname(sc))); });
  });
  if (process.platform === 'win32') {
    const env = process.env;
    [env.PROGRAMDATA, env.APPDATA, env.LOCALAPPDATA, env['ProgramFiles'], env['ProgramFiles(x86)'], path.join(home, 'Documents'), path.join(home, 'Desktop'), path.join(home, 'Downloads'), 'C:\\Users\\Public'].forEach(add);
    try { fs.readdirSync('C:\\').forEach(n => { if (!/^(windows|program files|program files \(x86\)|programdata|users|\$|perflogs|recovery|system volume information|msocache|intel|amd|nvidia)/i.test(n)) add('C:\\' + n); }); } catch (e) { /* nada */ }
    ['D:\\', 'E:\\'].forEach(d => { try { fs.readdirSync(d).forEach(n => add(d + n)); } catch (e) { /* nada */ } });
  } else {
    [path.join(home, 'Library', 'Application Support'), path.join(home, 'Documents'), path.join(home, 'Desktop'), path.join(home, 'Downloads'), '/Users/Shared', '/Applications', path.join(home, 'Applications')].forEach(add);
  }
  return [...p];
}

/* Varre as pastas atrás de arquivos de banco de dados. */
function procurarBancos(pastas, opts) {
  opts = opts || {};
  const maxProf = opts.profundidade || 5;
  const achados = new Map();
  const visitados = new Set();
  let contador = 0;
  const andar = (d, prof) => {
    if (prof > maxProf || contador > 25000) return;
    let real; try { real = fs.realpathSync(d); } catch (e) { return; }
    if (visitados.has(real)) return; visitados.add(real);
    let itens; try { itens = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
    for (const it of itens) {
      contador++;
      const c = path.join(d, it.name);
      if (it.isDirectory()) { if (!PASTAS_IGNORADAS.test(c + path.sep) && !it.name.startsWith('.')) andar(c, prof + 1); continue; }
      if (!it.isFile()) continue;
      const ext = path.extname(it.name).toLowerCase();
      if (!TIPOS[ext]) continue;
      let st; try { st = fs.statSync(c); } catch (e) { continue; }
      if (st.size < (ext === '.dbf' ? 64 : 2048)) continue;
      achados.set(c, { caminho: c, ext, tamanho: st.size, modificado: st.mtimeMs });
    }
  };
  pastas.forEach(p => { contador = 0; andar(p, 0); });
  /* Pastas com vários .dbf viram um banco só (sistemas em Clipper e dBase). */
  const lista = []; const dbfPorPasta = new Map();
  achados.forEach(a => { if (a.ext === '.dbf') { const d = path.dirname(a.caminho); (dbfPorPasta.get(d) || dbfPorPasta.set(d, []).get(d)).push(a); } else lista.push(a); });
  dbfPorPasta.forEach((arqs, d) => lista.push({ caminho: d, ext: '.dbf', pasta: true, arquivos: arqs.map(a => a.caminho), tamanho: arqs.reduce((s, a) => s + a.tamanho, 0), modificado: Math.max(...arqs.map(a => a.modificado)) }));
  lista.sort((a, b) => b.modificado - a.modificado);
  return lista.slice(0, opts.max || 80);
}

function sistemasWebAbertos(programas) {
  const nomes = programas.map(p => (p.nome + ' ' + p.titulo + ' ' + (p.caminho || '') + ' ' + (p.comando || '')));
  return SISTEMAS_WEB.filter(s => nomes.some(n => s.processo.test(n)));
}

module.exports = { programasAbertos, pastasParaProcurar, procurarBancos, sistemasWebAbertos, SISTEMAS_WEB, PASTAS_IGNORADAS };
