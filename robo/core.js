/* Robô de Transferência BlackFlow: regras de conversão (sem interface).
   Tudo aqui roda no próprio navegador. Nenhuma função envia dados para fora. */
(function (G) {
'use strict';
const IMPORT = G.IMPORT;
const ORDEM = ['pacientes', 'financeiro', 'tratamentos', 'agendamentos', 'anamnese', 'contasPagar'];
const NOMES = { pacientes: 'Pacientes', financeiro: 'Financeiro', tratamentos: 'Tratamentos', agendamentos: 'Agendamentos', anamnese: 'Anamnese', contasPagar: 'Contas a pagar' };
const LEIAME = ['Como preencher',
  'Cada aba corresponde a um tipo de dado. Não altere os títulos da primeira linha.',
  'Datas no formato dia/mês/ano. Valores em reais, com vírgula nos centavos.',
  'O paciente é ligado entre as abas pelo CPF ou, sem CPF, pelo nome escrito exatamente igual.',
  'Na aba Anamnese, cada coluna depois de Data é uma pergunta. Acrescente quantas colunas precisar.',
  'Abas que não forem usadas podem ficar vazias.'];
const EXCLUIR = ['pergunta', 'resposta', 'modelo'];
const ANA_FIXAS = ['Diabético?', 'Hipertenso?', 'Alergias', 'Medicamentos em uso', 'Queixa principal'];
const ANA_FIXAS_RX = [/\bdiabet/, /hipertens|pressao alta/, /alergi/, /medicament|remedio/, /queixa/];

/* ---------- Segmentos do BlackFlow ---------- */
const SEGMENTOS = [
  { id: 'podologia', nome: 'Podologia', pessoa: 'paciente', perguntas: ['Problemas de circulação?', 'Tipo de calçado mais usado', 'Unha encravada recorrente?', 'Usa palmilha ou órtese?', 'Pratica atividade física?'] },
  { id: 'estetica', nome: 'Estética', pessoa: 'cliente', perguntas: ['Alergia a produtos ou cosméticos?', 'Tipo de pele', 'Gestante ou amamentando?', 'Procedimentos estéticos anteriores', 'Usa ácidos ou retinoides?'] },
  { id: 'integrada', nome: 'Clínica Integrada / Salão de Beleza', pessoa: 'cliente', perguntas: ['Alergia a produtos ou cosméticos?', 'Tipo de cabelo', 'Química no cabelo nos últimos 6 meses', 'Tipo de pele', 'Sensibilidade no couro cabeludo?'] },
  { id: 'barbearia', nome: 'Barbearia', pessoa: 'cliente', perguntas: ['Alergia a produtos?', 'Tipo de cabelo', 'Tipo de barba', 'Pele sensível?', 'Faz tratamento capilar?'] },
  { id: 'odontologia', nome: 'Odontologia', pessoa: 'paciente', perguntas: ['Sangramento gengival?', 'Usa prótese?', 'Sensibilidade nos dentes?', 'Range os dentes (bruxismo)?', 'Última consulta com dentista'] },
  { id: 'biomedicina', nome: 'Biomedicina', pessoa: 'paciente', perguntas: ['Gestante ou amamentando?', 'Usa anticoagulante?', 'Procedimentos estéticos anteriores', 'Tendência a queloide?', 'Herpes recorrente?'] }
];

/* ---------- Utilidades de texto ---------- */
const pad = n => String(n).padStart(2, '0');
function norm(s) {
  return String(s == null ? '' : s).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}
function txt(v) {
  if (v == null) return '';
  const s = String(v).replace(/\s+/g, ' ').trim();
  return /^(none|null|undefined|nan)$/i.test(s) ? '' : s;
}
const digits = v => String(v == null ? '' : v).replace(/\D/g, '');

/* ---------- Cabeçalhos da planilha modelo ---------- */
function camposSaida(t) { return IMPORT[t].fields.filter(([k]) => !EXCLUIR.includes(k)).map(f => f[0]); }
function cabecalho(t, extras) {
  let h = IMPORT[t].fields.filter(([k]) => !EXCLUIR.includes(k)).map(f => f[1]);
  if (t === 'anamnese') h = h.concat(ANA_FIXAS, extras || []);
  return h;
}
function anaTitulo(t) {
  const s = txt(t); const n = norm(s);
  for (let i = 0; i < ANA_FIXAS.length; i++) if (ANA_FIXAS_RX[i].test(n)) return ANA_FIXAS[i];
  return s;
}

/* ---------- CPF, datas, valores, telefones ---------- */
function cpfValido(d) {
  if (!/^\d{11}$/.test(d) || /^(\d)\1{10}$/.test(d)) return false;
  let s = 0; for (let i = 0; i < 9; i++) s += +d[i] * (10 - i);
  let r = (s * 10) % 11; if (r === 10) r = 0; if (r !== +d[9]) return false;
  s = 0; for (let i = 0; i < 10; i++) s += +d[i] * (11 - i);
  r = (s * 10) % 11; if (r === 10) r = 0; return r === +d[10];
}
function lerCPF(v) {
  const s = txt(v); if (!s) return { v: '', ok: true, vazio: true, d: '' };
  let d = digits(s);
  if (d.length >= 9 && d.length < 11) d = d.padStart(11, '0'); /* o Excel costuma apagar os zeros da frente */
  if (d.length === 11) return { v: `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`, ok: cpfValido(d), d: cpfValido(d) ? d : '' };
  return { v: s, ok: false, d: '' };
}
function dataValida(y, m, d) {
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1900 || y > 2100) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}
function mkData(y, m, d, t, orig) {
  return dataValida(y, m, d) ? { d: `${pad(d)}/${pad(m)}/${y}`, t: t || '', ok: true } : { d: orig, t: '', ok: false };
}
function fracHora(f) { const mins = Math.round(f * 1440) % 1440; return `${pad(Math.floor(mins / 60))}:${pad(mins % 60)}`; }
/* Devolve { d: 'dd/mm/aaaa', t: 'HH:MM', ok } */
function lerData(v) {
  if (v == null || v === '') return { d: '', t: '', ok: true };
  if (v instanceof Date) {
    if (isNaN(v)) return { d: '', t: '', ok: false };
    return mkData(v.getFullYear(), v.getMonth() + 1, v.getDate(), (v.getHours() || v.getMinutes()) ? `${pad(v.getHours())}:${pad(v.getMinutes())}` : '', String(v));
  }
  if (typeof v === 'number') {
    if (v > 19000000 && v < 21001231) { const s = String(Math.round(v)); return mkData(+s.slice(0, 4), +s.slice(4, 6), +s.slice(6, 8), '', s); }
    if (v >= 1 && v < 80000) { /* data serial do Excel */
      const dt = new Date(Date.UTC(1899, 11, 30) + Math.round(Math.floor(v) * 86400000));
      const f = v % 1;
      return mkData(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate(), f > 0.0001 ? fracHora(f) : '', String(v));
    }
    return { d: String(v), t: '', ok: false };
  }
  const s = txt(v); if (!s) return { d: '', t: '', ok: true };
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?)?$/);
  if (m) {
    if (m[4] && m[6]) { /* horário com fuso: converte para o horário de Brasília (UTC-3) */
      let off = 0;
      if (m[6] !== 'Z') { const z = m[6].replace(':', ''); off = (z[0] === '-' ? -1 : 1) * ((+z.slice(1, 3)) * 60 + (+z.slice(3, 5))); }
      const t = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) - off * 60000 - 3 * 3600000;
      const d = new Date(t);
      if (!dataValida(+m[1], +m[2], +m[3])) return { d: s, t: '', ok: false };
      return mkData(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`, s);
    }
    return mkData(+m[1], +m[2], +m[3], m[4] ? `${pad(+m[4])}:${m[5]}` : '', s);
  }
  m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4}|\d{2})(?:[ T,]+(\d{1,2})[:h](\d{2}))?/);
  if (m) {
    let d = +m[1], mo = +m[2], y = +m[3];
    if (m[3].length === 2) y += y > (new Date().getFullYear() % 100) + 1 ? 1900 : 2000;
    if (mo > 12 && d <= 12) [d, mo] = [mo, d];
    return mkData(y, mo, d, m[4] ? `${pad(+m[4])}:${m[5]}` : '', s);
  }
  m = s.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})/); if (m) return mkData(+m[1], +m[2], +m[3], '', s);
  m = s.match(/^(\d{4})(\d{2})(\d{2})$/); if (m) return mkData(+m[1], +m[2], +m[3], '', s);
  if (/^\d{5}(\.\d+)?$/.test(s)) return lerData(parseFloat(s));
  return { d: s, t: '', ok: false };
}
function lerHora(v) {
  if (v == null || v === '') return '';
  if (typeof v === 'number') {
    if (Number.isInteger(v) && v >= 0 && v < 24) return pad(v) + ':00';
    return fracHora(v % 1);
  }
  if (v instanceof Date) return isNaN(v) ? '' : `${pad(v.getHours())}:${pad(v.getMinutes())}`;
  const s = txt(v);
  if (/^\d{4}-\d{1,2}-\d{1,2}[ T]\d/.test(s)) return lerData(s).t;
  const m = s.match(/(?:^|[ T])(\d{1,2})\s*[:h]\s*(\d{2})/i);
  if (m && +m[1] < 24 && +m[2] < 60) return `${pad(+m[1])}:${m[2]}`;
  const h = s.match(/^(\d{1,2})\s*h$/i); if (h && +h[1] < 24) return pad(+h[1]) + ':00';
  return '';
}
function fmtBRL(n) {
  const neg = n < 0; const [i, d] = Math.abs(n).toFixed(2).split('.');
  return (neg ? '-' : '') + i.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + d;
}
function lerValor(v) {
  if (v == null || v === '') return { v: '', ok: true, n: 0 };
  let n;
  if (typeof v === 'number') n = v;
  else {
    let s = txt(v).replace(/R\$|\s/gi, '');
    if (!s) return { v: '', ok: true, n: 0 };
    const neg = /^\(.*\)$/.test(s) || /^-/.test(s) || /-$/.test(s);
    s = s.replace(/[()+\-]/g, '');
    const lc = s.lastIndexOf(','), ld = s.lastIndexOf('.');
    if (lc >= 0 && ld >= 0) { s = lc > ld ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, ''); }
    else if (lc >= 0) { s = (s.match(/,/g).length > 1) ? s.replace(/,/g, '') : s.replace(',', '.'); }
    else if (ld >= 0 && ((s.match(/\./g).length > 1) || /^\d{1,3}\.\d{3}$/.test(s))) s = s.replace(/\./g, '');
    if (!/^\d+(\.\d+)?$/.test(s)) return { v: txt(v), ok: false, n: 0 };
    n = parseFloat(s); if (neg) n = -n;
  }
  if (!isFinite(n)) return { v: String(v), ok: false, n: 0 };
  return { v: fmtBRL(n), ok: true, n };
}
function lerFone(v) {
  const s = txt(v); if (!s) return '';
  let d = digits(s);
  if ((d.length === 12 || d.length === 13) && d.startsWith('55')) d = d.slice(2);
  if ((d.length === 11 || d.length === 12) && d[0] === '0') d = d.slice(1);
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  if (d.length === 9) return `${d.slice(0, 5)}-${d.slice(5)}`;
  if (d.length === 8) return `${d.slice(0, 4)}-${d.slice(4)}`;
  return s;
}
function lerCEP(v) {
  const s = txt(v); if (!s) return '';
  let d = digits(s); if (d.length === 7) d = '0' + d;
  return d.length === 8 ? `${d.slice(0, 5)}-${d.slice(5)}` : s;
}
function lerSexo(v) {
  const n = norm(v); if (!n) return '';
  if (/^(f|fem|feminino|mulher)$/.test(n)) return 'Feminino';
  if (/^(m|masc|masculino|homem)$/.test(n)) return 'Masculino';
  return txt(v);
}
function lerInteiro(v) {
  if (v == null || v === '') return '';
  if (typeof v === 'number') return String(Math.round(v));
  const s = txt(v); return /^\d+([.,]0+)?$/.test(s) ? String(parseInt(s, 10)) : s;
}

/* ---------- Mapeamento automático das colunas ---------- */
/* Sinônimos extras em inglês (exportações do Clinicorp e de outros sistemas). */
const SYN_EN = {
  nome: ['name', 'patient name', 'full name', 'client name', 'customer name'],
  codigo: ['clinical record number', 'record number', 'patient code'],
  cpf: ['other document id', 'tax id', 'patient other document'],
  rg: ['document id'],
  nascimento: ['birth date', 'birthdate', 'person birth date', 'date of birth', 'dob'],
  sexo: ['sex', 'gender'], estadoCivil: ['civil status', 'marital status'], profissao: ['profession', 'occupation'],
  celular: ['mobile phone', 'mobile', 'cell phone', 'cellphone'], telefone: ['landline', 'home phone', 'phone'],
  email: ['email address'], cep: ['zip', 'zip code', 'postal code'], endereco: ['address', 'street'], numero: ['address number'],
  complemento: ['address complement'], bairro: ['neighborhood', 'district'], cidade: ['city'], uf: ['state'],
  comoConheceu: ['how did meet', 'indication source'], plano: ['insurance plan name'], responsavel: ['person in charge'],
  observacoes: ['notes'],
  paciente: ['patient name', 'payer name', 'patient', 'client', 'customer'],
  descricao: ['description', 'payment description'], valor: ['amount', 'value', 'total amount', 'procedure final amount'],
  vencimento: ['due date'], pagamento: ['payment date', 'paid date'], forma: ['payment form', 'payment method'],
  parcela: ['installment number', 'installment'], profissional: ['dentist name', 'dentist', 'professional'],
  procedimento: ['procedure name', 'procedures', 'procedure description', 'procedure', 'service'],
  data: ['date', 'anamnesis date', 'appointment date'], hora: ['from time', 'start time'], horaFim: ['to time', 'end time'],
  duracao: ['duration'], especialidade: ['specialty'], obs: ['notes'], fornecedor: ['supplier', 'vendor'], categoria: ['category'],
  pergunta: ['question'], resposta: ['answer description', 'answer'], modelo: ['template description']
};
function autoMap(headers, t) {
  const H = (headers || []).map(norm); const cand = [];
  IMPORT[t].fields.forEach(([k, lbl, syn0]) => {
    const syn = syn0.concat([lbl], SYN_EN[k] || []).map(norm);
    H.forEach((h, i) => {
      if (!h) return; const longo = h.length > 45; let sc = 0;
      syn.forEach(ns => {
        if (h === ns) sc = Math.max(sc, 3);
        else if (!longo && ns.length >= 4 && (h.startsWith(ns + ' ') || h.endsWith(' ' + ns) || h.includes(' ' + ns + ' '))) sc = Math.max(sc, 1);
      });
      if (sc) cand.push({ k, i, sc });
    });
  });
  cand.sort((a, b) => b.sc - a.sc);
  const map = {}, used = new Set();
  cand.forEach(c => { if (map[c.k] == null && !used.has(c.i)) { map[c.k] = c.i; used.add(c.i); } });
  return map;
}
function detectHeader(rows, t) {
  let best = 0, bs = -1;
  for (let i = 0; i < Math.min(15, rows.length); i++) { const s = Object.keys(autoMap(rows[i], t)).length; if (s > bs) { bs = s; best = i; } }
  return best;
}
const SIG = { pacientes: ['celular', 'email', 'nascimento', 'cep', 'endereco', 'bairro', 'cidade', 'rg', 'sexo', 'comoConheceu', 'estadoCivil', 'profissao', 'telefone', 'numero', 'uf'], financeiro: ['valorPago', 'vencimento', 'pagamento', 'forma', 'parcela'], tratamentos: ['sessoesTotal', 'sessoesRealizadas', 'especialidade'], agendamentos: ['hora', 'horaFim', 'duracao'], anamnese: ['pergunta', 'resposta', 'modelo'], contasPagar: ['fornecedor', 'categoria', 'tipo'] };
const HINT = { pacientes: ['paciente', 'cadastro', 'cliente', 'patient'], financeiro: ['financ', 'receb', 'parcela', 'lancament', 'cobranc', 'receber', 'payment'], tratamentos: ['tratament', 'orcament', 'procediment', 'faturament', 'budget'], agendamentos: ['agend', 'agenda', 'consulta', 'atendiment', 'appointment'], anamnese: ['anamnes', 'questionari'], contasPagar: ['contas a pagar', 'pagar', 'despesa', 'fornecedor'] };
const ANA_RX = /\?|diabet|alerg|medicament|hipertens|cirurg|gestant|fuma|tabag|circulac|variz|queixa|calcad|unha|patolog|doenc|marcapasso|anticoagul|sangramento|protese|pele|cabelo/;
const NAO_PERGUNTA = /^(id|codigo|cod|prontuario|email|e mail|telefone|celular|whatsapp|profissional|status)$/;
function extrasAnamnese(head, map) {
  if (map.pergunta != null && map.resposta != null) return {};
  const usados = new Set(Object.values(map)); const ex = {};
  (head || []).forEach((h, i) => { const n = norm(h); if (!usados.has(i) && n && !NAO_PERGUNTA.test(n)) ex[i] = txt(h); });
  return ex;
}
function detectType(rows, nome) {
  let best = null; const nn = norm(nome);
  ORDEM.forEach(t => {
    const hr = detectHeader(rows, t); const head = rows[hr] || []; const map = autoMap(head, t);
    if (IMPORT[t].req.some(k => map[k] == null)) return;
    let sc = SIG[t].filter(k => map[k] != null).length * 2 + Object.keys(map).length * 0.3;
    if (HINT[t].some(h => nn.includes(norm(h)))) sc += 4;
    if (t === 'anamnese') { const used = Object.values(map); sc += head.filter((h, i) => !used.includes(i) && ANA_RX.test(norm(h))).length * 1.5; }
    if (t === 'contasPagar' && autoMap(head, 'financeiro').paciente != null) sc -= 6;
    if (t === 'pacientes' && map.nome != null && autoMap(head, 'financeiro').valor != null) sc -= 3;
    if (!best || sc > best.sc) best = { tipo: t, sc, hr, map };
  });
  if (/leia me|instruc|como preencher/.test(nn) || (best && best.sc < 1.5)) return null;
  if (best && best.tipo === 'anamnese') best.extras = extrasAnamnese(rows[best.hr], best.map);
  return best;
}
function prepararItem(it, tipo) { /* refaz cabeçalho e mapeamento quando a pessoa muda o tipo */
  it.tipo = tipo; it.extras = {};
  if (tipo === 'ignorar' || tipo === 'clinicorp') { it.map = {}; return it; }
  it.hr = detectHeader(it.rows, tipo); it.map = autoMap(it.rows[it.hr] || [], tipo);
  if (tipo === 'anamnese') it.extras = extrasAnamnese(it.rows[it.hr], it.map);
  return it;
}

/* ---------- Perfil Clinicorp (tabelas exportadas com nomes em inglês) ---------- */
const CCP = {
  Patient: { label: 'Pacientes', cols: ['ClinicalRecordNumber', 'OtherDocumentId', 'Name', 'MobilePhone'] },
  Dentist: { label: 'Profissionais (os nomes já vão nas outras abas)', cols: ['Name', 'MobilePhone', 'OtherDocumentId', 'Active'], sem: ['ClinicalRecordNumber', 'PatientId'], info: true },
  Appointment: { label: 'Agendamentos', cols: ['PatientId', 'fromTime', 'toTime', 'date'] },
  Budgets: { label: 'Tratamentos e orçamentos', cols: ['BudgetId', 'ProcedureName', 'PatientId'] },
  TreatmentOperation: { label: 'Evoluções clínicas (não existe aba para elas na planilha modelo)', cols: ['ProcedureDescription', 'ExecutedDate', 'PatientId'], info: true },
  PaymentItem: { label: 'Financeiro (parcelas e pagamentos)', cols: ['PaymentHeaderId', 'DueDate', 'Amount', 'PatientId'] },
  BookEntry: { label: 'Contas a pagar e saldos em aberto', cols: ['EntryType', 'AP_Classification', 'Amount', 'Type'] },
  PatientAnamnesis: { label: 'Anamnese', cols: ['AnamnesisDate', 'Question', 'PatientName'] },
  PaymentHeader: { label: 'Cabeçalho dos pagamentos (não precisa)', cols: ['BookEntryIdList', 'PatientId'], info: true },
  Anamnesis: { label: 'Lista de anamneses (não precisa)', cols: ['Patient_PersonId', 'CreateAtomicDate'], info: true },
  AnamnesisQuestions: { label: 'Perguntas da anamnese (não precisa)', cols: ['Question', 'QuestionType', 'TemplateDescription'], sem: ['PatientName'], info: true }
};
function ccpDetect(rows) {
  const h = (rows[0] || []).map(x => String(x == null ? '' : x).trim()); if (h.length < 3) return null;
  for (const k of Object.keys(CCP)) { const d = CCP[k]; if (d.cols.every(c => h.includes(c)) && !(d.sem || []).some(c => h.includes(c))) return k; }
  return null;
}
const ccpSim = v => { const s = String(v == null ? '' : v).trim().toUpperCase(); return s === 'X' || s === 'TRUE' || s === 'SIM' || s === '1' || s === 'VERDADEIRO'; };
const CCP_FORMA = { CREDIT_CARD_EXTERNAL: 'Cartão de crédito', CREDIT_CARD: 'Cartão de crédito', DEBIT_CARD_EXTERNAL: 'Cartão de débito', DEBIT_CARD: 'Cartão de débito', PIX_EXTERNAL: 'Pix', PIX: 'Pix', BOLETO_EXTERNAL: 'Boleto', BOLETO: 'Boleto', CASH: 'Dinheiro', MONEY: 'Dinheiro', CHECK: 'Cheque', BANK_TRANSFER: 'Transferência', TRANSFER: 'Transferência', OTHER: 'Outros' };
const CCP_CIVIL = { MARRIED: 'Casado(a)', SINGLE: 'Solteiro(a)', WIDOWED: 'Viúvo(a)', DIVORCED: 'Divorciado(a)', SEPARATED: 'Separado(a)', STABLE_UNION: 'União estável' };
const CCP_TIPO = { fixedCost: 'Custo Fixo', variableCost: 'Custo Variável', investment: 'Investimento' };
function ccpObjs(rows) { const h = rows[0].map(x => String(x == null ? '' : x).trim()); return rows.slice(1).filter(r => r && r.some(c => txt(c) !== '')).map(r => { const o = {}; h.forEach((k, i) => { if (k) o[k] = r[i]; }); return o; }); }
function ccpCel(v) { const d = digits(v); return d.length > 11 && d.startsWith('55') ? d.slice(2) : txt(v); }

function converterClinicorp(itens) {
  const T = {}; const out = { pacientes: [], financeiro: [], tratamentos: [], agendamentos: [], anamnese: [], contasPagar: [], avisos: [], resumo: {} };
  itens.forEach(it => { if (CCP[it.ccp].info) return; (T[it.ccp] || (T[it.ccp] = [])).push(...ccpObjs(it.rows)); });
  const porId = {};
  const conta = (k, n) => { out.resumo[k] = (out.resumo[k] || 0) + n; };
  if (T.Patient) T.Patient.forEach((c, i) => {
    const nome = txt(c.Name); if (!nome || ccpSim(c.Deleted)) { conta('Patient:ignorados', 1); return; }
    const sx = txt(c.Sex).toUpperCase();
    const o = { _onde: `Clinicorp Patient, linha ${i + 2}`, nome, codigo: txt(c.ClinicalRecordNumber), cpf: c.OtherDocumentId, rg: txt(c.DocumentId),
      nascimento: c.BirthDate || c.PersonBirthDate, sexo: sx === 'F' ? 'Feminino' : sx === 'M' ? 'Masculino' : '',
      estadoCivil: CCP_CIVIL[txt(c.CivilStatus)] || txt(c.CivilStatus), profissao: txt(c.Profession), celular: ccpCel(c.MobilePhone), telefone: txt(c.Landline),
      email: txt(c.Email), cep: c.Zip, endereco: txt(c.Address), numero: txt(c.AddressNumber), complemento: txt(c.AddressComplement), bairro: txt(c.Neighborhood),
      cidade: txt(c.City), uf: txt(c.state), comoConheceu: txt(c.HowDidMeet) || txt(c.IndicationSource), plano: txt(c.insurancePlanName),
      responsavel: txt(c.PersonInCharge), observacoes: txt(c.Notes), status: c.Active === undefined || c.Active === '' || ccpSim(c.Active) ? 'Ativo' : 'Inativo' };
    out.pacientes.push(o); if (txt(c.id)) porId[txt(c.id)] = o;
  });
  const pac = (id, nome, cpf) => { const p = porId[txt(id)]; return p ? { paciente: p.nome, cpf: p.cpf } : { paciente: txt(nome), cpf: cpf || '' }; };
  if (T.Budgets) {
    const g = {};
    T.Budgets.forEach(b => { if (ccpSim(b.Deleted) || !txt(b.ProcedureName)) return; const k = txt(b.BudgetId) + '|' + norm(b.ProcedureName); (g[k] || (g[k] = [])).push(b); });
    Object.values(g).forEach(L => {
      const b = L[0]; const st = txt(b.Status).toUpperCase(); const feitas = L.filter(x => ccpSim(x.Executed)).length;
      const status = st === 'CANCELED' || st === 'CANCELLED' ? 'Cancelado' : ccpSim(b.NotApproved) || txt(b.BudgetRejectedDate) ? 'Reprovado' : !ccpSim(b.BudgetApproved) ? 'Em aberto' : (st === 'CLOSED' && feitas >= L.length) ? 'Concluído' : 'Aprovado';
      out.tratamentos.push({ _onde: 'Clinicorp Budgets, orçamento ' + txt(b.BudgetId), ...pac(b.PatientId, b.PatientName), procedimento: txt(b.ProcedureName),
        data: txt(b.BudgetApprovedDate) ? b.BudgetApprovedDate : b.BudgetsCreateDate, sessoesTotal: L.length, sessoesRealizadas: feitas,
        valor: Math.round(L.reduce((a, x) => a + lerValor(x.ProcedureFinalAmount).n, 0) * 100) / 100, status, profissional: txt(b.DentistName), especialidade: txt(b.Specialty) });
    });
  }
  if (T.PaymentItem) T.PaymentItem.forEach((x, i) => {
    const valor = lerValor(x.Amount).n; if (!valor) { conta('PaymentItem:sem valor', 1); return; }
    const cancel = ccpSim(x.Canceled) || ccpSim(x.CancelInstallment); const pago = !cancel && (ccpSim(x.PaymentConfirmed) || ccpSim(x.PaymentReceived));
    const n = Number(x.InstallmentNumber) || 0, q = Number(x.InstallmentsCount) || 0;
    out.financeiro.push({ _onde: `Clinicorp PaymentItem, linha ${i + 2}`, ...pac(x.PatientId, x.PayerName, x.PayerDocumentNumber), descricao: txt(x.PaymentDescription) || 'Pagamento de tratamento',
      valor, valorPago: pago ? valor : '', vencimento: txt(x.DueDate) ? x.DueDate : x.PaymentDate, pagamento: pago ? (txt(x.PaymentDate) ? x.PaymentDate : (txt(x.ConfirmedDate) ? x.ConfirmedDate : x.ReceivedDate)) : '',
      forma: CCP_FORMA[txt(x.Type)] || txt(x.PaymentForm), parcela: q > 1 ? `${n < q ? n + 1 : n}/${q}` : '', status: cancel ? 'Cancelado' : pago ? 'Pago' : 'Em aberto' });
  });
  if (T.BookEntry) T.BookEntry.forEach((e, i) => {
    const tipo = txt(e.EntryType), lado = txt(e.Type).toUpperCase(), valor = Math.abs(lerValor(e.Amount).n);
    /* livro de partidas dobradas: cada conta aparece duas vezes (débito e crédito); usa-se um lado só */
    if (tipo === 'ACCOUNT_TO_PAY' && lado === 'CREDIT' && valor) {
      const pago = !ccpSim(e.Open) && !!txt(e.CloseDate);
      out.contasPagar.push({ _onde: `Clinicorp BookEntry, linha ${i + 2}`, descricao: txt(e.Description) || txt(e.Category) || 'Conta', fornecedor: '', categoria: txt(e.Category),
        tipo: CCP_TIPO[txt(e.AP_Classification)] || 'Outros', vencimento: e.Date, valor, valorPago: pago ? valor : '', pagamento: pago ? e.CloseDate : '', status: pago ? 'Pago' : 'Em aberto' });
    } else if (tipo === 'PATIENT_AP' && lado === 'DEBIT' && ccpSim(e.Open) && valor && porId[txt(e.PersonId)]) {
      out.financeiro.push({ _onde: `Clinicorp BookEntry, linha ${i + 2}`, ...pac(e.PersonId), descricao: 'Saldo de tratamento em aberto', valor, valorPago: '',
        vencimento: txt(e.PatientDueDate) ? e.PatientDueDate : e.Date, pagamento: '', forma: '', parcela: '', status: 'Em aberto' });
    }
  });
  if (T.Appointment) T.Appointment.forEach((a, i) => {
    if (ccpSim(a.Deleted)) return;
    const st = txt(a.Status).toUpperCase();
    const status = ccpSim(a.Canceled) ? 'Desmarcado' : st === 'CHECKOUT' ? 'Atendido' : st === 'MISSED' ? 'Faltou' : st === 'CONFIRMED' ? 'Confirmado' : 'Agendado';
    const obs = [txt(a.Notes), ccpSim(a.Canceled) && txt(a.CancelReason) ? 'Motivo do cancelamento: ' + txt(a.CancelReason) : ''].filter(Boolean).join(' ');
    out.agendamentos.push({ _onde: `Clinicorp Appointment, linha ${i + 2}`, ...pac(a.PatientId, a.PatientName), data: a.date, hora: a.fromTime, horaFim: a.toTime,
      profissional: txt(a.DentistName), procedimento: txt(a.Procedures) || txt(a.CategoryDescription), status, obs });
  });
  if (T.PatientAnamnesis) {
    const g = {};
    T.PatientAnamnesis.forEach(q => {
      const p = { paciente: txt(q.PatientName), cpf: q.PatientOtherDocument || '' };
      const dt = lerData(q.AnamnesisDate).d; const k = norm(p.paciente) + '|' + digits(p.cpf) + '|' + dt;
      const gr = g[k] || (g[k] = { _onde: 'Clinicorp PatientAnamnesis', ...p, data: q.AnamnesisDate, _resp: {}, _seq: [] });
      const op = txt(q.AnswerOption), ds = txt(q.AnswerDescription); const a = op && ds && norm(op) !== norm(ds) ? op + '. ' + ds : (op || ds);
      if (txt(q.Question) && a) gr._seq.push({ q: anaTitulo(q.Question), a, s: Number(q.Sequence) || 0 });
    });
    Object.values(g).forEach(gr => { gr._seq.sort((x, y) => x.s - y.s).forEach(({ q, a }) => { gr._resp[q] = a; }); delete gr._seq; out.anamnese.push(gr); });
  }
  return out;
}

/* ---------- Montagem do resultado final ---------- */
function montar(itens, fichas, opts) {
  opts = opts || {};
  const R = { pacientes: [], financeiro: [], tratamentos: [], agendamentos: [], anamnese: [], contasPagar: [] };
  const avisos = []; const av = (tipo, msg) => avisos.push({ tipo, msg });
  itens.forEach(it => {
    if (!it.tipo || it.tipo === 'ignorar' || it.tipo === 'clinicorp') return;
    const onde = it.arquivo + (it.aba ? ' › ' + it.aba : '');
    const def = IMPORT[it.tipo]; const falta = def.req.filter(k => it.map[k] == null);
    if (falta.length) { av('coluna', `${onde}: falta escolher a coluna "${falta.map(k => def.fields.find(f => f[0] === k)[1]).join('", "')}". Esta aba ficou de fora.`); return; }
    it.rows.forEach((row, ri) => {
      if (ri <= it.hr || !row || !row.some(c => txt(c) !== '')) return;
      const rec = { _onde: `${onde}, linha ${it.linhaBase ? it.linhaBase(ri) : ri + 1}` };
      Object.entries(it.map).forEach(([k, i]) => { rec[k] = row[i]; });
      if (it.tipo === 'anamnese') { rec._resp = {}; Object.entries(it.extras || {}).forEach(([i, t]) => { const v = txt(row[i]); if (v) rec._resp[anaTitulo(t)] = v; }); }
      R[it.tipo].push(rec);
    });
  });
  const cc = itens.filter(it => it.tipo === 'clinicorp');
  if (cc.length) { const o = converterClinicorp(cc); ORDEM.forEach(t => R[t].push(...o[t])); }
  (fichas || []).filter(f => f.conferido).forEach(f => R.pacientes.push({ ...f.campos, _onde: 'Ficha ' + f.arquivo }));

  const marcarCPF = (o, raw, onde) => {
    const c = lerCPF(raw); o.cpf = c.v;
    if (!c.vazio && !c.ok) { o._ruim = o._ruim || {}; o._ruim.cpf = 1; av('cpf', `${onde}: CPF ${c.v} inválido (mantido, confira).`); }
    return c;
  };
  const marcarData = (o, k, raw, onde, rotulo) => {
    const d = lerData(raw); o[k] = d.d;
    if (!d.ok) { o._ruim = o._ruim || {}; o._ruim[k] = 1; av('data', `${onde}: ${rotulo} "${txt(raw)}" não foi entendida (mantida, confira).`); }
    return d;
  };
  const marcarValor = (o, k, raw, onde) => {
    const v = lerValor(raw); o[k] = v.v;
    if (!v.ok) { o._ruim = o._ruim || {}; o._ruim[k] = 1; av('valor', `${onde}: valor "${txt(raw)}" não foi entendido (mantido, confira).`); }
    return v;
  };

  /* Pacientes: normaliza e une repetidos */
  const pacs = []; const porCPF = new Map(); const porNN = new Map(); const porNome = new Map(); let unidos = 0; const homonimos = new Set();
  R.pacientes.forEach(rec => {
    const nome = txt(rec.nome); if (!nome) { av('semnome', `${rec._onde}: linha sem nome, deixada de fora.`); return; }
    const o = { _onde: rec._onde, _unidos: 0 }; camposSaida('pacientes').forEach(k => { o[k] = txt(rec[k]); }); o.nome = nome;
    const c = marcarCPF(o, rec.cpf, rec._onde); const d = marcarData(o, 'nascimento', rec.nascimento, rec._onde, 'data de nascimento');
    o.codigo = txt(rec.codigo); o.celular = lerFone(rec.celular); o.telefone = lerFone(rec.telefone); o.cep = lerCEP(rec.cep);
    o.email = txt(rec.email).toLowerCase(); o.uf = txt(rec.uf).toUpperCase(); o.sexo = lerSexo(rec.sexo);
    o._cpf = c.d; const kNN = d.ok && o.nascimento ? norm(nome) + '|' + o.nascimento : '';
    let alvo = c.d ? porCPF.get(c.d) : null;
    if (!alvo && kNN) { const cand = porNN.get(kNN); if (cand && !(cand._cpf && c.d && cand._cpf !== c.d)) alvo = cand; }
    if (alvo) {
      camposSaida('pacientes').forEach(k => { if (!alvo[k] && o[k]) { alvo[k] = o[k]; if (o._ruim && o._ruim[k]) { alvo._ruim = alvo._ruim || {}; alvo._ruim[k] = 1; } } });
      if (!alvo._cpf && c.d) { alvo._cpf = c.d; alvo.cpf = o.cpf; if (alvo._ruim) delete alvo._ruim.cpf; }
      alvo._unidos++; unidos++;
      if (alvo._cpf) porCPF.set(alvo._cpf, alvo);
      if (kNN) porNN.set(kNN, alvo);
      return;
    }
    if (!c.d && !kNN && porNome.has(norm(nome))) homonimos.add(nome);
    pacs.push(o); if (c.d) porCPF.set(c.d, o); if (kNN) porNN.set(kNN, o);
    const nn = norm(nome); porNome.set(nn, porNome.has(nn) ? null : o);
  });
  homonimos.forEach(n => av('duplicado', `"${n}" aparece mais de uma vez sem CPF e sem data de nascimento. Mantidos separados; confira.`));

  /* Liga os demais registros ao paciente: pelo CPF ou pelo nome (escrito igual ao cadastro) */
  let semCadastro = 0;
  const ligar = (o, rec) => {
    let nome = txt(rec.paciente); const c = lerCPF(rec.cpf); o.cpf = c.v;
    let p = c.d ? porCPF.get(c.d) : null;
    if (!p && nome) { p = porNome.get(norm(nome)) || null; }
    if (!c.vazio && !c.ok) { /* avisa só se o CPF errado não for o mesmo já avisado no cadastro */
      o._ruim = o._ruim || {}; o._ruim.cpf = 1;
      if (!(p && p.cpf === c.v)) av('cpf', `${rec._onde}: CPF ${c.v} inválido (mantido, confira).`);
    }
    if (p) { nome = p.nome; if (!o.cpf && p.cpf) o.cpf = p.cpf; }
    else if (nome) semCadastro++;
    o.paciente = nome; return !!nome;
  };
  const T = { pacientes: pacs, financeiro: [], tratamentos: [], agendamentos: [], anamnese: [], contasPagar: [] };
  R.financeiro.forEach(rec => {
    const o = { _onde: rec._onde }; camposSaida('financeiro').forEach(k => { o[k] = txt(rec[k]); });
    if (!ligar(o, rec)) { av('semnome', `${rec._onde}: parcela sem nome do paciente, deixada de fora.`); return; }
    const v = marcarValor(o, 'valor', rec.valor, rec._onde); if (!o.valor) { av('valor', `${rec._onde}: parcela sem valor, deixada de fora.`); return; }
    marcarValor(o, 'valorPago', rec.valorPago, rec._onde);
    marcarData(o, 'vencimento', rec.vencimento, rec._onde, 'data de vencimento'); marcarData(o, 'pagamento', rec.pagamento, rec._onde, 'data de pagamento');
    o.parcela = typeof rec.parcela === 'number' ? String(rec.parcela) : txt(rec.parcela); void v;
    T.financeiro.push(o);
  });
  R.tratamentos.forEach(rec => {
    const o = { _onde: rec._onde }; camposSaida('tratamentos').forEach(k => { o[k] = txt(rec[k]); });
    if (!ligar(o, rec)) { av('semnome', `${rec._onde}: tratamento sem nome do paciente, deixado de fora.`); return; }
    if (!o.procedimento) { av('semnome', `${rec._onde}: tratamento sem procedimento, deixado de fora.`); return; }
    marcarData(o, 'data', rec.data, rec._onde, 'data'); marcarValor(o, 'valor', rec.valor, rec._onde);
    o.sessoesTotal = lerInteiro(rec.sessoesTotal); o.sessoesRealizadas = lerInteiro(rec.sessoesRealizadas);
    T.tratamentos.push(o);
  });
  R.agendamentos.forEach(rec => {
    const o = { _onde: rec._onde }; camposSaida('agendamentos').forEach(k => { o[k] = txt(rec[k]); });
    if (!ligar(o, rec)) { av('semnome', `${rec._onde}: agendamento sem nome do paciente, deixado de fora.`); return; }
    const d = marcarData(o, 'data', rec.data, rec._onde, 'data do agendamento');
    if (!o.data) { av('data', `${rec._onde}: agendamento sem data, deixado de fora.`); return; }
    o.hora = lerHora(rec.hora) || d.t; o.horaFim = lerHora(rec.horaFim);
    o.duracao = typeof rec.duracao === 'number' && rec.duracao < 1 ? String(Math.round(rec.duracao * 1440)) : lerInteiro(rec.duracao);
    T.agendamentos.push(o);
  });
  const anaG = new Map(); const extras = [];
  const addExtra = q => { if (q && !ANA_FIXAS.includes(q) && !extras.includes(q)) extras.push(q); };
  R.anamnese.forEach(rec => {
    const o = { _onde: rec._onde, _resp: {} };
    if (!ligar(o, rec)) { av('semnome', `${rec._onde}: anamnese sem nome do paciente, deixada de fora.`); return; }
    marcarData(o, 'data', rec.data, rec._onde, 'data da anamnese');
    const resp = Object.assign({}, rec._resp || {});
    if (txt(rec.pergunta)) { const q = anaTitulo(rec.pergunta); if (txt(rec.resposta)) resp[q] = txt(rec.resposta); else addExtra(q); }
    const linhas = rec.pergunta !== undefined || rec._onde.startsWith('Clinicorp');
    const k = norm(o.paciente) + '|' + o.data;
    if (linhas && anaG.has(k)) { const g = anaG.get(k); Object.assign(g._resp, resp); Object.keys(resp).forEach(addExtra); return; }
    o._resp = resp; Object.keys(resp).forEach(addExtra);
    if (linhas) anaG.set(k, o);
    T.anamnese.push(o);
  });
  (opts.perguntasExtras || []).forEach(addExtra);
  R.contasPagar.forEach(rec => {
    const o = { _onde: rec._onde }; camposSaida('contasPagar').forEach(k => { o[k] = txt(rec[k]); });
    if (!o.descricao) { av('semnome', `${rec._onde}: conta sem descrição, deixada de fora.`); return; }
    marcarValor(o, 'valor', rec.valor, rec._onde); if (!o.valor) { av('valor', `${rec._onde}: conta sem valor, deixada de fora.`); return; }
    marcarValor(o, 'valorPago', rec.valorPago, rec._onde);
    marcarData(o, 'vencimento', rec.vencimento, rec._onde, 'data de vencimento'); marcarData(o, 'pagamento', rec.pagamento, rec._onde, 'data de pagamento');
    T.contasPagar.push(o);
  });
  if (semCadastro) av('info', `${semCadastro} registro(s) citam um nome que não está na aba Pacientes. O BlackFlow cria esses cadastros na importação; confira se o nome está escrito igual.`);
  const contagem = {}; ORDEM.forEach(t => { contagem[t] = T[t].length; });
  const porTipo = {}; avisos.forEach(a => { porTipo[a.tipo] = (porTipo[a.tipo] || 0) + 1; });
  return { tabs: T, anaExtras: extras, contagem, unidos, avisos, porTipo };
}

function linhasPlanilha(res, t) {
  const ks = camposSaida(t);
  return res.tabs[t].map(o => {
    const base = ks.map(k => o[k] == null ? '' : String(o[k]));
    return t === 'anamnese' ? base.concat(ANA_FIXAS.map(q => o._resp[q] || ''), res.anaExtras.map(q => o._resp[q] || '')) : base;
  });
}
function gerarPlanilha(res, XLSX) {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(LEIAME.map(l => [l])), 'Leia-me');
  ORDEM.forEach(t => {
    const h = cabecalho(t, res.anaExtras);
    const ws = XLSX.utils.aoa_to_sheet([h].concat(linhasPlanilha(res, t)));
    ws['!cols'] = h.map(x => ({ wch: Math.min(40, Math.max(12, x.length + 2)) }));
    XLSX.utils.book_append_sheet(wb, ws, NOMES[t]);
  });
  return wb;
}

/* ---------- CSV ---------- */
function decodificar(buf) {
  const u = new Uint8Array(buf);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(u).replace(/^\uFEFF/, ''); }
  catch (e) { return new TextDecoder('windows-1252').decode(u); }
}
function lerCSV(text) {
  const prim = (text.split(/\r?\n/).find(l => l.trim()) || '');
  let sep = ',', best = -1;
  [';', ',', '\t', '|'].forEach(c => { let n = 0, q = false; for (const ch of prim) { if (ch === '"') q = !q; else if (ch === c && !q) n++; } if (n > best) { best = n; sep = c; } });
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; continue; }
    if (ch === '"') q = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

/* ---------- PDF: linhas e colunas a partir das posições do texto ---------- */
/* paginas = [{ itens: [{ s, x, y, w, h }] }]  (y cresce para cima, como no PDF) */
function pdfLinhas(paginas) {
  const linhas = [];
  paginas.forEach((pg, pi) => {
    const its = pg.itens.filter(i => i.s && i.s.trim()).sort((a, b) => b.y - a.y || a.x - b.x);
    let cur = null;
    its.forEach(it => {
      const tol = Math.max(2, (it.h || 10) * 0.5);
      if (!cur || Math.abs(cur.y - it.y) > tol) { cur = { y: it.y, pag: pi, itens: [] }; linhas.push(cur); }
      cur.itens.push(it);
    });
  });
  linhas.forEach(l => {
    l.itens.sort((a, b) => a.x - b.x); const cels = []; let c = null;
    l.itens.forEach(it => {
      const gap = c ? it.x - (c.x2) : Infinity; const lim = Math.max(3, (it.h || 10) * 0.9);
      if (c && gap < lim) { c.s += (gap > (it.h || 10) * 0.15 ? ' ' : '') + it.s; c.x2 = it.x + it.w; }
      else { c = { s: it.s, x: it.x, x2: it.x + it.w }; cels.push(c); }
    });
    l.cels = cels.map(c => ({ s: c.s.replace(/\s+/g, ' ').trim(), x: c.x, x2: c.x2 })).filter(c => c.s);
  });
  return linhas.filter(l => l.cels.length);
}
function pdfTabela(paginas) {
  const linhas = pdfLinhas(paginas);
  let hi = -1, hs = 0;
  linhas.forEach((l, i) => {
    if (l.cels.length < 2) return; const head = l.cels.map(c => c.s);
    const sc = Math.max(...ORDEM.map(t => Object.keys(autoMap(head, t)).length));
    if (sc > hs) { hs = sc; hi = i; }
  });
  if (hi < 0 || hs < 2) { /* sem cabeçalho reconhecível: uma célula por coluna como veio */
    const n = Math.max(1, ...linhas.map(l => l.cels.length));
    return { rows: [Array.from({ length: n }, (_, i) => 'Coluna ' + (i + 1))].concat(linhas.filter(l => l.cels.length >= 2).map(l => l.cels.map(c => c.s))), cabecalho: false };
  }
  const H = linhas[hi].cels; const head = H.map(c => c.s); const nh = norm(head.join('|'));
  const rows = [head];
  for (let i = hi + 1; i < linhas.length; i++) {
    const l = linhas[i]; if (norm(l.cels.map(c => c.s).join('|')) === nh) continue; /* cabeçalho repetido em outra página */
    if (l.cels.length < 2) continue; /* títulos, rodapés e números de página */
    const r = new Array(H.length).fill('');
    l.cels.forEach(c => {
      let j = 0; const meio = (c.x + c.x2) / 2;
      for (let k = 0; k < H.length; k++) if (H[k].x <= c.x + 4 || H[k].x <= meio && (k === H.length - 1 || H[k + 1].x > meio)) j = k;
      r[j] = r[j] ? r[j] + ' ' + c.s : c.s;
    });
    rows.push(r);
  }
  return { rows, cabecalho: true };
}

/* ---------- Ficha (foto ou página de PDF): campos encontrados no texto ---------- */
const ROT = '(?:nome(?: completo| do paciente| do cliente| da paciente)?|paciente|cliente|cpf|rg|data de nascimento|nascimento|dt\\.? ?nasc\\.?|nasc\\.?|telefone|tel\\.?|celular|cel\\.?|whats ?app|fone|e-?mail|cep|endere[cç]o|rua|bairro|cidade|munic[ií]pio|uf|estado|sexo|profiss[aã]o|n[ºo°]\\.?|n[uú]mero)';
const CORTE = new RegExp('\\s{1,}' + ROT + '\\s*[:\\-–]', 'i');
function valorRotulo(linhas, rx) {
  for (const l of linhas) { const m = l.match(rx); if (m) { let v = m[m.length - 1]; const c = v.search(CORTE); if (c > 0) v = v.slice(0, c); v = v.replace(/^[\s:\-–_.]+|[\s_|]+$/g, ''); if (v) return v; } }
  return '';
}
function corrigeNum(s) { return s.replace(/[Oo]/g, '0').replace(/[Il|]/g, '1').replace(/S/g, '5').replace(/B/g, '8'); }
function extrairCampos(texto) {
  const linhas = String(texto || '').split(/\r?\n/).map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const tudo = linhas.join('\n'); const c = {};
  c.nome = valorRotulo(linhas, /^(?:nome(?: completo| do paciente| do cliente| da paciente)?|paciente|cliente)\s*[:\-–]\s*(.+)$/i);
  let cpf = valorRotulo(linhas, /\bcpf\s*[:\-–]?\s*([0-9OoIlSB.\-\s]{11,18})/i);
  if (cpf) cpf = corrigeNum(cpf);
  if (!cpf || digits(cpf).length !== 11) { const m = tudo.match(/\b\d{3}[.\s]?\d{3}[.\s]?\d{3}\s?[-.\s]?\s?\d{2}\b/); cpf = m ? m[0] : cpf; }
  c.cpf = cpf ? lerCPF(cpf).v : '';
  const nasc = valorRotulo(linhas, /(?:data de nascimento|nascimento|dt\.? ?nasc\.?|nasc\.?)\s*[:\-–]?\s*(\d{1,2}\s?[\/.\-]\s?\d{1,2}\s?[\/.\-]\s?\d{2,4})/i);
  c.nascimento = nasc ? lerData(nasc.replace(/\s/g, '')).d : '';
  let em = tudo.match(/[\w.+\-]+@[\w\-]+(\.[\w\-]+)+/);
  if (!em) { /* o OCR costuma ler a arroba como "(Q", "(@" ou "©" */
    const v = valorRotulo(linhas, /e-?mail\s*[:\-–]?\s*(\S+)/i).replace(/\(Q|\(@|\(a\)|©|\[at\]/i, '@');
    em = v.match(/[\w.+\-]+@[\w\-]+(\.[\w\-]+)+/);
  }
  c.email = em ? em[0].toLowerCase() : '';
  const cep = valorRotulo(linhas, /\bcep\s*[:\-–]?\s*(\d{2}\.?\d{3}\s?-?\s?\d{3})/i); c.cep = cep ? lerCEP(cep) : '';
  const fones = [];
  linhas.forEach(l => { if (/cpf|cep|rg\b/i.test(l) && !/(tel|cel|fone|whats)/i.test(l)) return; (l.match(/(?:\(?\d{2}\)?\s?)?9?\s?\d{4}\s?-?\s?\d{4}/g) || []).forEach(f => { const d = digits(f); if (d.length >= 10 && d.length <= 11) fones.push({ d, cel: /cel|whats/i.test(l), f }); }); });
  const cel = fones.find(f => f.d.length === 11) || fones.find(f => f.cel) || fones[0];
  c.celular = cel ? lerFone(cel.f) : '';
  const fixo = fones.find(f => f !== cel && f.d.length === 10); c.telefone = fixo ? lerFone(fixo.f) : '';
  c.endereco = valorRotulo(linhas, /(?:endere[cç]o|logradouro)\s*[:\-–]\s*(.+)$/i) || valorRotulo(linhas, /^((?:rua|av\.?|avenida|travessa|alameda|rodovia)\s.+)$/i);
  c.bairro = valorRotulo(linhas, /\bbairro\s*[:\-–]\s*(.+)$/i);
  let cid = valorRotulo(linhas, /(?:cidade|munic[ií]pio)\s*[:\-–]\s*(.+)$/i);
  const uf = cid.match(/\s*[\/\-–]\s*([A-Za-z]{2})$/); if (uf) { c.uf = uf[1].toUpperCase(); cid = cid.slice(0, uf.index); }
  c.cidade = cid.trim();
  if (!c.uf) c.uf = valorRotulo(linhas, /\b(?:uf|estado)\s*[:\-–]\s*([A-Za-z]{2})\b/i).toUpperCase();
  if (!c.nome) { /* sem rótulo: primeira linha com duas ou mais palavras e sem números */
    const n = linhas.find(l => /^[A-Za-zÀ-ÿ' ]{5,60}$/.test(l) && l.split(' ').length >= 2 && !/ficha|cadastro|anamnese|cl[ií]nica|paciente|dados|pessoais|relat[oó]rio/i.test(l));
    c.nome = n || '';
  }
  c.nome = c.nome.replace(/[^A-Za-zÀ-ÿ' .\-]/g, ' ').replace(/\s+/g, ' ').trim();
  return c;
}

/* ---------- Fotos clínicas: uma pasta por paciente ---------- */
const IMG_EXT = /\.(jpe?g|png|heic|heif|webp|gif|bmp|tiff?|dcm)$/i;
const PARADAS = /^(img|image|imagem|foto|fotos|photo|pic|dsc|dscn|dcim|wa|whatsapp|scan|scanner|antes|depois|frente|perfil|lado|esquerdo|esquerda|direito|direita|intraoral|extraoral|rx|raio|x|pe|pes|unha|unhas|copia|copy|final|editada|edit|e|de|do|da|jpg|jpeg|png|heic)$/i;
function limparNome(s) {
  return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\\\/:*?"<>|#%&{}$!'@+`=]/g, ' ').replace(/[\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'sem nome';
}
function dataNoTexto(s) {
  let m = s.match(/(19|20)(\d{2})[-_.]?(\d{2})[-_.]?(\d{2})/);
  if (m) { const y = +(m[1] + m[2]), mo = +m[3], d = +m[4]; if (dataValida(y, mo, d)) return `${pad(d)}/${pad(mo)}/${y}`; }
  m = s.match(/(\d{2})[-_.](\d{2})[-_.]((?:19|20)\d{2})/);
  if (m && dataValida(+m[3], +m[2], +m[1])) return `${m[1]}/${m[2]}/${m[3]}`;
  return '';
}
function nomeDoArquivo(base) {
  const ws = base.replace(/\.[^.]+$/, '').replace(/[_\-.()\[\]]+/g, ' ').split(/\s+/).filter(w => w && !/\d/.test(w) && !PARADAS.test(w));
  return ws.length >= 2 ? ws.map(w => w[0].toUpperCase() + w.slice(1)).join(' ') : '';
}
/* lista = [{ caminho: 'Pasta/Paciente/foto.jpg' }]  ->  plano do ZIP */
function organizarFotos(lista) {
  const grupos = new Map(); const ignorados = [];
  const prof = lista.map(f => String(f.caminho || f.nome).split('/').filter(Boolean));
  const plano = prof.every(p => p.length <= 2);
  lista.forEach((f, i) => {
    const partes = prof[i]; const arq = partes[partes.length - 1];
    if (!IMG_EXT.test(arq)) { ignorados.push(partes.join('/')); return; }
    let pac = '';
    if (!plano && partes.length >= 3) pac = partes[1];
    else pac = nomeDoArquivo(arq) || (partes.length === 2 && nomeDoArquivo(partes[0] + ' x') ? partes[0] : '');
    pac = pac ? limparNome(pac) : 'Sem paciente identificado';
    const g = grupos.get(pac) || []; grupos.set(pac, g);
    const ext = (arq.match(/\.[^.]+$/) || [''])[0].toLowerCase();
    let base = limparNome(arq.replace(/\.[^.]+$/, '')).replace(/ /g, '_');
    let novo = base + ext, n = 2; while (g.some(x => x.novo.toLowerCase() === novo.toLowerCase())) novo = `${base}_${n++}${ext}`;
    g.push({ i, orig: partes.join('/'), novo, data: dataNoTexto(partes.slice(1).join('/')) });
  });
  return { grupos, ignorados };
}
function indiceCSV(grupos) {
  const esc = s => /[;"\n]/.test(s) ? '"' + String(s).replace(/"/g, '""') + '"' : s;
  const L = ['paciente;arquivo;arquivo original;data'];
  [...grupos.keys()].sort((a, b) => a.localeCompare(b, 'pt')).forEach(p => grupos.get(p).forEach(f => L.push([p, p + '/' + f.novo, f.orig, f.data].map(esc).join(';'))));
  return '\uFEFF' + L.join('\r\n') + '\r\n';
}

G.RB = { IMPORT, ORDEM, NOMES, LEIAME, ANA_FIXAS, SEGMENTOS, CCP, norm, txt, digits, camposSaida, cabecalho, anaTitulo,
  cpfValido, lerCPF, lerData, lerHora, lerValor, fmtBRL, lerFone, lerCEP, autoMap, detectHeader, detectType, prepararItem, extrasAnamnese,
  ccpDetect, converterClinicorp, montar, linhasPlanilha, gerarPlanilha, decodificar, lerCSV, pdfLinhas, pdfTabela, extrairCampos,
  organizarFotos, indiceCSV, limparNome };
})(typeof window !== 'undefined' ? window : globalThis);
