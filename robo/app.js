/* Robô de Transferência BlackFlow: interface (4 passos). Tudo roda no navegador. */
(function () {
'use strict';
const R = window.RB;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = s => document.querySelector(s);
const S = { passo: 1, seg: null, itens: [], fichas: [], fotos: null, lendo: null, pdfModo: 'tabela', sug: {}, falhas: [] };
let n = 0; const uid = () => 'i' + (++n);
const seg = () => R.SEGMENTOS.find(s => s.id === S.seg) || R.SEGMENTOS[0];
const pessoa = (pl, mai) => { let p = seg().pessoa; if (pl) p += 's'; return mai ? p[0].toUpperCase() + p.slice(1) : p; };
const NOME_TIPO = { pacientes: () => 'Cadastro de ' + pessoa(true), financeiro: () => 'Financeiro (parcelas)', tratamentos: () => 'Tratamentos e orçamentos', agendamentos: () => 'Agendamentos', anamnese: () => 'Anamnese', contasPagar: () => 'Contas a pagar' };
const FICHA = [['nome', 'Nome'], ['cpf', 'CPF'], ['nascimento', 'Nascimento'], ['celular', 'Celular'], ['telefone', 'Telefone fixo'], ['email', 'E-mail'], ['endereco', 'Endereço'], ['bairro', 'Bairro'], ['cidade', 'Cidade'], ['uf', 'UF'], ['cep', 'CEP']];
const abs = p => new URL(p, location.href).href;
const pausa = () => new Promise(r => setTimeout(r, 15));

/* ---------- Leitura dos arquivos ---------- */
function progresso(msg, pct) { S.lendo = msg ? { msg, pct } : null; const el = $('#prog'); if (el) el.innerHTML = progHTML(); }
function progHTML() { const l = S.lendo; if (!l) return ''; return `<div class="prog"><div class="spin" aria-hidden="true"></div><div><b>${esc(l.msg)}</b>${l.pct != null ? `<div class="bar"><span style="width:${Math.round(l.pct * 100)}%"></span></div>` : ''}</div></div>`; }
function falha(msg) { S.falhas.push(msg); toast(msg, true); }

async function lerDados(files) {
  for (const f of files) {
    try {
      progresso('Lendo ' + f.name);
      await pausa();
      if (/\.pdf$/i.test(f.name)) await lerPDF(f);
      else if (/\.(csv|txt)$/i.test(f.name)) addTabela(f.name, '', R.lerCSV(R.decodificar(await f.arrayBuffer())), 'planilha');
      else if (/\.(xlsx|xlsm|xls|ods)$/i.test(f.name)) {
        const wb = XLSX.read(new Uint8Array(await f.arrayBuffer()), { type: 'array' });
        let k = 0;
        wb.SheetNames.forEach(sn => { const rows = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: true, defval: '', blankrows: true }); if (addTabela(f.name, sn, rows, 'planilha')) k++; });
        if (!k) falha(f.name + ': nenhuma aba com dados.');
      } else if (/\.(jpe?g|png|heic|heif|webp|bmp|gif|tiff?)$/i.test(f.name)) await lerFotoOCR(f);
      else falha(f.name + ' não é planilha, PDF nem foto. Ficou de fora.');
    } catch (e) { console.warn(e); falha('Não foi possível ler ' + f.name + ': ' + (e && e.message || e)); }
  }
  progresso(null); render();
}
function addTabela(arquivo, aba, rows, origem) {
  rows = (rows || []).map(r => Array.isArray(r) ? r : []);
  while (rows.length && !rows[rows.length - 1].some(c => R.txt(c) !== '')) rows.pop();
  if (rows.filter(r => r.some(c => R.txt(c) !== '')).length < 2) return false;
  const it = { id: uid(), arquivo, aba, origem, rows, hr: 0, map: {}, extras: {}, tipo: 'ignorar', sc: 0 };
  const ccp = R.ccpDetect(rows);
  if (ccp) { it.ccp = ccp; it.tipo = R.CCP[ccp].info ? 'ignorar' : 'clinicorp'; it.sc = 9; }
  else { const d = R.detectType(rows, arquivo + ' ' + aba); if (d) Object.assign(it, { tipo: d.tipo, sc: d.sc, hr: d.hr, map: d.map, extras: d.extras || {} }); }
  S.itens.push(it); return true;
}

/* PDF: tabela (relatórios) ou uma ficha por página. PDF escaneado vai para o OCR. */
let pdfjsP = null;
function pdfjs() {
  if (!pdfjsP) pdfjsP = import(abs('vendor/pdfjs/pdf.min.mjs')).then(m => { m.GlobalWorkerOptions.workerSrc = abs('vendor/pdfjs/pdf.worker.min.mjs'); return m; });
  return pdfjsP;
}
async function lerPDF(f) {
  const lib = await pdfjs();
  const doc = await lib.getDocument({ data: new Uint8Array(await f.arrayBuffer()), isEvalSupported: false, disableFontFace: true, useSystemFonts: false, stopAtErrors: false }).promise;
  const paginas = []; let temTexto = false;
  for (let p = 1; p <= doc.numPages; p++) {
    progresso(`Lendo ${f.name}: página ${p} de ${doc.numPages}`, p / doc.numPages);
    const pg = await doc.getPage(p); const tc = await pg.getTextContent();
    const itens = tc.items.filter(i => i.str != null).map(i => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width, h: Math.abs(i.transform[3]) || i.height || 10 }));
    const texto = linhasTexto(itens);
    if (texto.trim()) temTexto = true;
    paginas.push({ itens, texto, pg });
  }
  if (!temTexto) { /* PDF escaneado: cada página vira uma imagem e passa pelo OCR */
    for (let p = 0; p < paginas.length; p++) {
      progresso(`${f.name}: página ${p + 1} é imagem, lendo com OCR`, p / paginas.length);
      const pg = paginas[p].pg; const vp = pg.getViewport({ scale: 2 });
      const cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height;
      await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
      await ocrCanvas(cv, `${f.name} (página ${p + 1})`);
    }
    doc.destroy(); return;
  }
  if (S.pdfModo === 'fichas') {
    paginas.forEach((pg, i) => { if (pg.texto.trim()) S.fichas.push({ id: uid(), arquivo: `${f.name} (página ${i + 1})`, origem: 'pdf', texto: pg.texto, campos: R.extrairCampos(pg.texto), conferido: false }); });
  } else {
    const t = R.pdfTabela(paginas);
    if (!addTabela(f.name, 'PDF', t.rows, 'pdf')) falha(f.name + ': não encontrei uma tabela. Tente a opção "uma ficha por página".');
  }
  doc.destroy();
}
function linhasTexto(itens) { return R.pdfLinhas([{ itens }]).map(l => l.cels.map(c => c.s).join('  ')).join('\n'); }

/* OCR (tesseract.js, português, dentro do navegador) */
let workerP = null;
function ocrWorker() {
  if (!workerP) workerP = Tesseract.createWorker('por', 1, {
    workerPath: abs('vendor/tesseract/worker.min.js'), corePath: abs('vendor/tesseract-core/'), langPath: abs('vendor/tessdata'),
    gzip: true, cacheMethod: 'none', workerBlobURL: true,
    logger: m => { if (m && m.status === 'recognizing text') progresso('Lendo a foto (OCR)', m.progress); }
  });
  return workerP;
}
async function imagemParaCanvas(f) {
  let bmp;
  try { bmp = await createImageBitmap(f); }
  catch (e) {
    bmp = await new Promise((ok, no) => { const u = URL.createObjectURL(f); const im = new Image(); im.onload = () => { URL.revokeObjectURL(u); ok(im); }; im.onerror = () => { URL.revokeObjectURL(u); no(new Error('formato de imagem não suportado neste navegador')); }; im.src = u; });
  }
  const w = bmp.width, h = bmp.height; const k = Math.min(1, 2600 / Math.max(w, h));
  const cv = document.createElement('canvas'); cv.width = Math.round(w * k); cv.height = Math.round(h * k);
  const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(bmp, 0, 0, cv.width, cv.height);
  return cv;
}
async function lerFotoOCR(f) {
  let cv;
  try { cv = await imagemParaCanvas(f); }
  catch (e) { falha(`${f.name}: este navegador não abre esse formato${/\.hei[cf]$/i.test(f.name) ? ' (HEIC). No iPhone, envie a foto como JPG ou abra o robô no Safari' : ''}.`); return; }
  await ocrCanvas(cv, f.name);
}
async function ocrCanvas(cv, nome) {
  progresso('Preparando a leitura de fotos (só na primeira vez)');
  const w = await ocrWorker();
  progresso('Lendo ' + nome + ' (OCR)', 0);
  const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
  const { data } = await w.recognize(blob);
  const t = document.createElement('canvas'); const k = 220 / Math.max(cv.width, cv.height); t.width = Math.round(cv.width * k); t.height = Math.round(cv.height * k);
  t.getContext('2d').drawImage(cv, 0, 0, t.width, t.height);
  S.fichas.push({ id: uid(), arquivo: nome, origem: 'foto', texto: data.text || '', conf: Math.round(data.confidence || 0), thumb: t.toDataURL('image/jpeg', 0.7), campos: R.extrairCampos(data.text || ''), conferido: false });
}

/* Fotos clínicas: uma pasta por paciente */
function lerPasta(files) {
  const lista = [...files].map(f => ({ caminho: f.webkitRelativePath || f.name, f }));
  if (!lista.length) return;
  const ant = S.fotos ? S.fotos.lista : [];
  const todas = ant.concat(lista);
  S.fotos = { lista: todas, plano: R.organizarFotos(todas) };
  render();
}
async function baixarZip() {
  const F = S.fotos; if (!F) return;
  const zip = new JSZip(); const g = F.plano.grupos;
  for (const [pac, arqs] of g) { const pasta = zip.folder(pac); arqs.forEach(a => pasta.file(a.novo, F.lista[a.i].f, { binary: true })); }
  zip.file('indice_fotos.csv', R.indiceCSV(g));
  progresso('Montando o ZIP das fotos', 0);
  const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' }, m => progresso('Montando o ZIP das fotos', m.percent / 100));
  progresso(null);
  salvar(blob, 'fotos_por_paciente.zip');
}

/* ---------- Resultado e download ---------- */
function resultado() { return R.montar(S.itens, S.fichas, { perguntasExtras: Object.keys(S.sug).filter(q => S.sug[q]) }); }
function salvar(blob, nome) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}
function baixarPlanilha() {
  const res = resultado(); const wb = R.gerarPlanilha(res, XLSX);
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  salvar(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'modelo_importacao_blackflow.xlsx');
  toast('Planilha salva na pasta Downloads.');
}

/* ---------- Telas ---------- */
const PASSOS = ['Segmento', 'Arquivos', 'Conferir', 'Baixar'];
function temDados() { return S.itens.length || S.fichas.length || (S.fotos && S.fotos.lista.length); }
function render() {
  const pode = i => i === 1 || (i === 2 && S.seg) || (i >= 3 && S.seg && temDados());
  $('#passos').innerHTML = PASSOS.map((p, i) => `<li><button type="button" class="${S.passo === i + 1 ? 'on' : ''} ${S.passo > i + 1 ? 'feito' : ''}" data-act="ir" data-p="${i + 1}" ${pode(i + 1) ? '' : 'disabled'}><span class="num">${i + 1}</span><span class="lbl">${p}</span></button></li>`).join('');
  const m = $('#main');
  m.innerHTML = [null, tela1, tela2, tela3, tela4][S.passo]();
  if (S.passo === 3) renderPrevia();
  window.scrollTo && window.scrollTo(0, Math.min(window.scrollY, document.body.scrollHeight));
}
function tela1() {
  return `<h1>1. Qual é o segmento da clínica?</h1><p class="sub">O robô usa o segmento para falar a língua certa e sugerir perguntas de anamnese.</p>
  <div class="segs">${R.SEGMENTOS.map(s => `<button type="button" class="seg ${S.seg === s.id ? 'on' : ''}" data-act="seg" data-id="${s.id}"><b>${esc(s.nome)}</b><span>Atende ${s.pessoa}s</span></button>`).join('')}</div>`;
}
function tela2() {
  const nI = S.itens.length, nF = S.fichas.length, F = S.fotos;
  return `<h1>2. Envie os arquivos do sistema antigo</h1>
  <p class="sub">Clinicorp, Uniclínica ou qualquer outro sistema. Pode enviar vários de uma vez. <b>Nada sai do seu computador.</b></p>
  <div id="prog">${progHTML()}</div>
  <div class="cards3">
   <section class="card zona" data-zona="dados"><h2>Planilhas e PDFs</h2><p>Excel (xlsx, xls), CSV ou relatório em PDF.</p>
    <label class="btn big">Escolher planilhas ou PDFs<input id="inDados" type="file" multiple accept=".xlsx,.xlsm,.xls,.ods,.csv,.txt,.pdf" hidden></label>
    <fieldset class="opc"><legend>Quando for PDF:</legend>
     <label><input type="radio" name="pdfModo" value="tabela" data-act="pdfmodo" ${S.pdfModo === 'tabela' ? 'checked' : ''}> É um relatório em tabela (lista de ${pessoa(true)}, financeiro, agenda)</label>
     <label><input type="radio" name="pdfModo" value="fichas" data-act="pdfmodo" ${S.pdfModo === 'fichas' ? 'checked' : ''}> Cada página é a ficha de um ${pessoa()}</label></fieldset>
    <p class="dica">Pode também arrastar os arquivos para cá.</p></section>
   <section class="card zona" data-zona="ocr"><h2>Fotos de fichas</h2><p>Foto de ficha de papel, de tela do sistema ou do caderno de agenda.</p>
    <label class="btn big">Escolher fotos<input id="inOCR" type="file" multiple accept="image/*,.heic,.heif" hidden></label>
    <p class="aviso">A leitura de foto (OCR) <b>pode errar</b> letras e números. Você vai conferir cada ficha antes de ela entrar na planilha.</p></section>
   <section class="card zona" data-zona="pasta"><h2>Fotos clínicas</h2><p>A pasta com as fotos dos ${pessoa(true)} (por exemplo, a que saiu do Clinicorp). O robô separa uma pasta por ${pessoa()}.</p>
    <label class="btn big">Escolher a pasta de fotos<input id="inPasta" type="file" webkitdirectory directory multiple hidden></label>
    <label class="lnk">ou escolher fotos soltas<input id="inSoltas" type="file" multiple accept="image/*,.heic,.heif" hidden></label></section>
  </div>
  ${nI || nF || F ? `<section class="card"><h2>Recebido</h2><ul class="lista">
   ${S.itens.map(it => `<li><span>${esc(it.arquivo)}${it.aba && it.aba !== 'PDF' ? ' › ' + esc(it.aba) : ''}</span><span class="tag">${esc(rotTipo(it))}</span><button type="button" class="x" data-act="rmitem" data-id="${it.id}" aria-label="Remover">Remover</button></li>`).join('')}
   ${nF ? `<li><span>${nF} ficha(s) lida(s) de foto ou PDF</span><span class="tag">Conferir no passo 3</span></li>` : ''}
   ${F ? `<li><span>${F.lista.length} arquivo(s) de fotos clínicas, ${F.plano.grupos.size} pasta(s) de ${pessoa()}</span><button type="button" class="x" data-act="rmfotos">Remover</button></li>` : ''}
  </ul></section>` : ''}
  ${S.falhas.length ? `<section class="card avisos"><h2>Atenção</h2><ul>${S.falhas.slice(-8).map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>` : ''}
  <div class="nav"><button type="button" class="btn ghost" data-act="ir" data-p="1">Voltar</button><button type="button" class="btn big" data-act="ir" data-p="3" ${temDados() ? '' : 'disabled'}>Próximo: conferir</button></div>`;
}
function rotTipo(it) {
  if (it.tipo === 'clinicorp') return 'Clinicorp: ' + R.CCP[it.ccp].label;
  if (it.ccp && it.tipo === 'ignorar') return 'Clinicorp: ' + R.CCP[it.ccp].label;
  return it.tipo === 'ignorar' ? 'Não reconhecido (escolha no passo 3)' : NOME_TIPO[it.tipo]();
}
function conf(sc) { return sc >= 6 ? '<span class="conf a">Confiança alta</span>' : sc >= 3 ? '<span class="conf m">Confiança média</span>' : '<span class="conf b">Confira</span>'; }
function exemplo(it, i) {
  const v = []; for (let r = it.hr + 1; r < it.rows.length && v.length < 2; r++) { const x = R.txt(it.rows[r][i]); if (x) v.push(x.length > 40 ? x.slice(0, 40) + '…' : x); }
  return v.join(' · ');
}
function itemHTML(it) {
  const tipos = it.ccp ? [[it.ccp && !R.CCP[it.ccp].info ? 'clinicorp' : 'ignorar', 'Clinicorp: ' + R.CCP[it.ccp].label]].concat(R.CCP[it.ccp].info ? [] : [['ignorar', 'Não usar']]).concat(R.ORDEM.map(t => [t, 'Mapear à mão: ' + NOME_TIPO[t]()]))
    : R.ORDEM.map(t => [t, NOME_TIPO[t]()]).concat([['ignorar', 'Não usar este conteúdo']]);
  const linhas = it.rows.slice(it.hr + 1).filter(r => r.some(c => R.txt(c) !== '')).length;
  let corpo = '';
  if (it.tipo === 'clinicorp') corpo = `<p class="ok">Exportação do Clinicorp reconhecida. A conversão desta tabela é automática e liga os ${pessoa(true)} pelo código interno.</p>`;
  else if (it.tipo === 'ignorar') corpo = `<p class="mut">${it.ccp && R.CCP[it.ccp].info ? 'Esta tabela do Clinicorp não precisa ir para a planilha.' : 'Este conteúdo não vai para a planilha. Escolha o tipo acima se ele tiver dados úteis.'}</p>`;
  else {
    const def = R.IMPORT[it.tipo]; const head = it.rows[it.hr] || []; const usados = Object.keys(it.map).length;
    const falta = def.req.filter(k => it.map[k] == null);
    const opts = i => { const sel = Object.keys(it.map).find(k => it.map[k] === i) || (it.extras && it.extras[i] != null ? 'q' : '');
      return `<option value="">Não usar</option>${def.fields.filter(([k]) => !(it.tipo === 'anamnese' && k === 'modelo')).map(([k, l]) => `<option value="${k}" ${sel === k ? 'selected' : ''}>${esc(l)}${def.req.includes(k) ? ' *' : ''}</option>`).join('')}${it.tipo === 'anamnese' ? `<option value="q" ${sel === 'q' ? 'selected' : ''}>Pergunta da anamnese</option>` : ''}`; };
    corpo = `${falta.length ? `<p class="erro">Falta escolher: ${falta.map(k => esc(def.fields.find(f => f[0] === k)[1])).join(', ')}.</p>` : ''}
    <details class="map" ${S.itens.length <= 4 || falta.length ? 'open' : ''}><summary>Colunas: ${usados + Object.keys(it.extras || {}).length} de ${head.filter(h => R.txt(h)).length} aproveitadas. Clique para conferir ou corrigir.</summary>
     <label class="hr">Os títulos das colunas estão na linha <input type="number" min="1" max="${Math.min(30, it.rows.length)}" value="${it.hr + 1}" data-act="hr" data-id="${it.id}"></label>
     <div class="maptab"><div class="maprow cab"><span>Coluna no arquivo</span><span>Exemplo</span><span>Vai para</span></div>
     ${head.map((h, i) => R.txt(h) ? `<div class="maprow"><span class="col">${esc(h)}</span><span class="ex">${esc(exemplo(it, i)) || '<i>vazia</i>'}</span><span><select data-act="map" data-id="${it.id}" data-c="${i}" aria-label="Destino da coluna ${esc(h)}">${opts(i)}</select></span></div>` : '').join('')}</div></details>`;
  }
  const grade = it.origem === 'pdf' ? `<details class="grade"><summary>Ver e corrigir as linhas lidas do PDF (${linhas})</summary><div class="tw"><table class="edit"><tbody>
   ${it.rows.slice(0, 400).map((r, ri) => `<tr${ri === it.hr ? ' class="th"' : ''}>${Array.from({ length: Math.max(...it.rows.slice(0, 400).map(x => x.length)) }, (_, ci) => `<td><input value="${esc(r[ci])}" data-act="cel" data-id="${it.id}" data-r="${ri}" data-c="${ci}" aria-label="Linha ${ri + 1} coluna ${ci + 1}"></td>`).join('')}</tr>`).join('')}</tbody></table></div></details>` : '';
  return `<section class="card item" id="${it.id}"><div class="item-h"><div class="nm"><b>${esc(it.arquivo)}</b>${it.aba && it.aba !== 'PDF' ? ` › ${esc(it.aba)}` : ''} ${it.origem === 'pdf' ? '<span class="tag">PDF</span>' : ''}<small>${linhas} linha(s)</small></div>
   <label class="tp">Este conteúdo é <select data-act="tipo" data-id="${it.id}">${tipos.map(([k, l]) => `<option value="${k}" ${k === it.tipo ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>${it.tipo !== 'ignorar' ? conf(it.sc) : ''}</div>${corpo}${grade}</section>`;
}
function fichaHTML(f) {
  const c = R.lerCPF(f.campos.cpf);
  return `<section class="card ficha ${f.conferido ? 'ok' : ''}" id="${f.id}"><div class="ficha-g">
   <div class="ficha-l">${f.thumb ? `<img src="${f.thumb}" alt="Foto enviada: ${esc(f.arquivo)}">` : '<div class="pg">PDF</div>'}<b>${esc(f.arquivo)}</b>
    ${f.conf != null ? `<small>Leitura com ${f.conf}% de certeza</small>` : ''}
    <details><summary>Texto lido</summary><pre>${esc(f.texto)}</pre></details></div>
   <div class="campos">${FICHA.map(([k, l]) => `<label class="${k === 'cpf' && f.campos.cpf && !c.ok ? 'warn' : ''} f-${k}">${l}${k === 'cpf' && f.campos.cpf && !c.ok ? ' (inválido, confira)' : ''}<input value="${esc(f.campos[k] || '')}" data-act="fc" data-id="${f.id}" data-k="${k}"></label>`).join('')}
    <div class="fbot"><label class="chk"><input type="checkbox" data-act="fok" data-id="${f.id}" ${f.conferido ? 'checked' : ''}> Conferi: os dados estão certos</label>
    <button type="button" class="btn ghost sm" data-act="fdel" data-id="${f.id}">Descartar ficha</button></div></div></div></section>`;
}
function tela3() {
  const s = seg();
  return `<h1>3. Confira antes de gerar</h1><p class="sub">O robô já escolheu tudo sozinho. Corrija só o que estiver errado. Campos em <span class="amarelo">amarelo</span> precisam da sua atenção.</p>
  ${S.itens.length ? `<h2 class="sec">Planilhas e PDFs</h2>${S.itens.map(itemHTML).join('')}` : ''}
  ${S.fichas.length ? `<h2 class="sec">Fichas lidas de fotos e PDFs</h2><p class="aviso">A leitura de foto pode errar. Só entram na planilha as fichas marcadas como <b>conferidas</b>.</p>${S.fichas.map(fichaHTML).join('')}` : ''}
  <h2 class="sec">Perguntas extras de anamnese (${esc(s.nome)})</h2>
  <section class="card"><p class="mut">Estas perguntas viram colunas vazias na aba Anamnese, para completar depois. Desmarque as que não usar.</p>
   <div class="sugs">${s.perguntas.map(q => `<label class="chk"><input type="checkbox" data-act="sug" data-q="${esc(q)}" ${S.sug[q] ? 'checked' : ''}> ${esc(q)}</label>`).join('')}</div></section>
  <h2 class="sec">Prévia do resultado</h2><div id="previa"></div>
  <div class="nav"><button type="button" class="btn ghost" data-act="ir" data-p="2">Voltar</button><button type="button" class="btn big" data-act="ir" data-p="4">Próximo: baixar</button></div>`;
}
function contagemHTML(res) {
  const c = res.contagem;
  const L = [[pessoa(true, true), c.pacientes], ['Parcelas', c.financeiro], ['Tratamentos', c.tratamentos], ['Agendamentos', c.agendamentos], ['Anamneses', c.anamnese], ['Contas a pagar', c.contasPagar]];
  return `<div class="nums">${L.map(([l, v]) => `<div class="numc"><b data-conta="${esc(l)}">${v}</b><span>${l}</span></div>`).join('')}</div>
  ${res.unidos ? `<p class="ok">${res.unidos} cadastro(s) repetido(s) foram unidos (mesmo CPF, ou mesmo nome e nascimento).</p>` : ''}`;
}
const AV_ROT = { cpf: 'CPF inválido', data: 'Data não entendida', valor: 'Valor não entendido', semnome: 'Linha sem nome ou incompleta', coluna: 'Coluna obrigatória faltando', duplicado: 'Nome repetido sem CPF', info: 'Informação' };
function avisosHTML(res, max) {
  if (!res.avisos.length) return '<p class="ok">Nenhum aviso.</p>';
  return `<div class="avs">${Object.entries(res.porTipo).map(([t, q]) => `<span class="av ${t}">${esc(AV_ROT[t] || t)}: <b>${q}</b></span>`).join('')}</div>
  <details ${max ? '' : 'open'}><summary>Ver os avisos (${res.avisos.length})</summary><ul class="avl">${res.avisos.slice(0, max || 500).map(a => `<li class="${a.tipo}">${esc(a.msg)}</li>`).join('')}</ul></details>`;
}
function renderPrevia() {
  const el = $('#previa'); if (!el) return;
  const res = resultado(); const P = res.tabs.pacientes;
  el.innerHTML = `<section class="card">${contagemHTML(res)}
   ${P.length ? `<div class="tw"><table class="prev"><thead><tr><th>Nome</th><th>CPF</th><th>Nascimento</th><th>Celular</th><th>E-mail</th><th>Cidade</th></tr></thead><tbody>
   ${P.slice(0, 40).map(p => `<tr><td>${esc(p.nome)}${p._unidos ? ` <span class="tag">+${p._unidos} unido(s)</span>` : ''}</td><td class="${p._ruim && p._ruim.cpf ? 'amarelo' : ''}">${esc(p.cpf)}</td><td class="${p._ruim && p._ruim.nascimento ? 'amarelo' : ''}">${esc(p.nascimento)}</td><td>${esc(p.celular)}</td><td>${esc(p.email)}</td><td>${esc(p.cidade)}</td></tr>`).join('')}</tbody></table></div>
   ${P.length > 40 ? `<p class="mut">Mostrando 40 de ${P.length}.</p>` : ''}` : ''}
   <h3>Avisos</h3>${avisosHTML(res, 20)}</section>`;
}
function tela4() {
  const res = resultado(); const F = S.fotos;
  return `<h1>4. Baixar para o BlackFlow</h1><div id="prog">${progHTML()}</div>
  <section class="card"><h2>Relatório</h2>${contagemHTML(res)}<h3>Avisos</h3>${avisosHTML(res)}</section>
  <section class="card destaque"><h2>Planilha para importar</h2><p>Arquivo <b>modelo_importacao_blackflow.xlsx</b>, no formato que o BlackFlow já conhece.</p>
   <button type="button" class="btn big" data-act="baixar">Baixar planilha para o BlackFlow</button>
   <ol class="como"><li>Abra o BlackFlow e entre em <b>Importar Dados</b>.</li><li>Em <b>Importar tudo de uma vez</b>, escolha o arquivo baixado.</li><li>Confira os tipos reconhecidos e clique em <b>Importar tudo</b>.</li></ol></section>
  ${F ? `<section class="card"><h2>Fotos clínicas organizadas</h2><p>${F.lista.length - F.plano.ignorados.length} foto(s) em ${F.plano.grupos.size} pasta(s), uma por ${pessoa()}, com o índice <b>indice_fotos.csv</b>.${F.plano.ignorados.length ? ` ${F.plano.ignorados.length} arquivo(s) que não são fotos ficaram de fora.` : ''}</p>
   <ul class="pastas">${[...F.plano.grupos.entries()].slice(0, 12).map(([p, a]) => `<li>${esc(p)} <span class="mut">(${a.length})</span></li>`).join('')}${F.plano.grupos.size > 12 ? '<li>…</li>' : ''}</ul>
   <button type="button" class="btn big" data-act="zip">Baixar fotos por ${pessoa()} (ZIP)</button></section>` : ''}
  <div class="nav"><button type="button" class="btn ghost" data-act="ir" data-p="3">Voltar</button><button type="button" class="btn ghost" data-act="novo">Começar de novo</button></div>`;
}

/* ---------- Eventos ---------- */
function toast(msg, ruim) {
  const t = document.createElement('div'); t.className = 'toast' + (ruim ? ' ruim' : ''); t.setAttribute('role', 'status'); t.textContent = msg;
  $('#toasts').appendChild(t); setTimeout(() => t.remove(), 5000);
}
const item = id => S.itens.find(x => x.id === id);
const ficha = id => S.fichas.find(x => x.id === id);
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
  const a = b.dataset.act, id = b.dataset.id;
  if (a === 'seg') { S.seg = id; S.sug = {}; seg().perguntas.forEach(q => { S.sug[q] = true; }); S.passo = 2; render(); }
  else if (a === 'ir') { S.passo = +b.dataset.p; render(); window.scrollTo(0, 0); }
  else if (a === 'rmitem') { S.itens = S.itens.filter(x => x.id !== id); render(); }
  else if (a === 'rmfotos') { S.fotos = null; render(); }
  else if (a === 'fdel') { S.fichas = S.fichas.filter(x => x.id !== id); render(); }
  else if (a === 'baixar') baixarPlanilha();
  else if (a === 'zip') baixarZip().catch(err => { progresso(null); falha('Erro ao montar o ZIP: ' + err.message); });
  else if (a === 'novo') { if (confirm('Apagar tudo o que foi carregado e começar de novo?')) { Object.assign(S, { passo: 1, seg: null, itens: [], fichas: [], fotos: null, falhas: [], sug: {} }); render(); } }
});
document.addEventListener('change', e => {
  const t = e.target; const a = t.dataset && t.dataset.act; const id = t.dataset && t.dataset.id;
  if (t.id === 'inDados' || t.id === 'inOCR') { const fs = [...t.files]; t.value = ''; lerDados(fs); return; }
  if (t.id === 'inPasta' || t.id === 'inSoltas') { const fs = [...t.files]; t.value = ''; lerPasta(fs); return; }
  if (!a) return;
  if (a === 'pdfmodo') S.pdfModo = t.value;
  else if (a === 'tipo') { R.prepararItem(item(id), t.value); if (t.value === 'clinicorp' || (item(id).ccp && t.value === 'ignorar')) item(id).sc = 9; else item(id).sc = 9; render(); }
  else if (a === 'hr') { const it = item(id); it.hr = Math.max(0, Math.min(it.rows.length - 1, (+t.value || 1) - 1)); it.map = R.autoMap(it.rows[it.hr], it.tipo); it.extras = it.tipo === 'anamnese' ? R.extrasAnamnese(it.rows[it.hr], it.map) : {}; render(); }
  else if (a === 'map') {
    const it = item(id); const c = +t.dataset.c; const v = t.value;
    Object.keys(it.map).forEach(k => { if (it.map[k] === c) delete it.map[k]; }); if (it.extras) delete it.extras[c];
    if (v === 'q') { it.extras = it.extras || {}; it.extras[c] = R.txt(it.rows[it.hr][c]); }
    else if (v) { it.map[v] = c; }
    const sec = document.getElementById(id); if (sec) { const novo = document.createElement('div'); novo.innerHTML = itemHTML(it); sec.replaceWith(novo.firstElementChild); }
    renderPrevia();
  }
  else if (a === 'cel') { const it = item(id); const r = +t.dataset.r, c = +t.dataset.c; while (it.rows[r].length <= c) it.rows[r].push(''); it.rows[r][c] = t.value; renderPrevia(); }
  else if (a === 'fc') { ficha(id).campos[t.dataset.k] = t.value; const f = ficha(id); const sec = document.getElementById(id); if (sec) { const d = document.createElement('div'); d.innerHTML = fichaHTML(f); sec.replaceWith(d.firstElementChild); } renderPrevia(); }
  else if (a === 'fok') { ficha(id).conferido = t.checked; document.getElementById(id).classList.toggle('ok', t.checked); renderPrevia(); }
  else if (a === 'sug') { S.sug[t.dataset.q] = t.checked; renderPrevia(); }
});
/* arrastar e soltar */
document.addEventListener('dragover', e => { const z = e.target.closest && e.target.closest('.zona'); if (z) { e.preventDefault(); z.classList.add('over'); } });
document.addEventListener('dragleave', e => { const z = e.target.closest && e.target.closest('.zona'); if (z) z.classList.remove('over'); });
document.addEventListener('drop', e => {
  const z = e.target.closest && e.target.closest('.zona'); if (!z) return; e.preventDefault(); z.classList.remove('over');
  const fs = [...(e.dataTransfer && e.dataTransfer.files || [])]; if (!fs.length) return;
  if (z.dataset.zona === 'pasta') lerPasta(fs); else lerDados(fs);
});

/* ---------- Início ---------- */
if (location.protocol === 'file:') {
  $('#banner').innerHTML = '<p class="aviso">Aberto direto do arquivo: planilhas funcionam, mas PDF e fotos precisam do robô aberto pelo endereço do site ou instalado como app. Veja o LEIA-ME.</p>';
}
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
window.ROBO = { S, render, resultado };
render();
})();
