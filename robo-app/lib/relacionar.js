/* Transforma tabelas cruas de um banco de dados em abas que o núcleo do Robô entende.
   1. Traduz nomes de coluna abreviados (DT_NASC, FONE, VLR_PAGO) para português claro.
   2. Liga as tabelas ao cadastro de pacientes pelo código (ID_PACIENTE, COD_CLI...),
      acrescentando o nome e o CPF do paciente em cada linha. */
'use strict';
const { RB } = require('./nucleo');

const ABREV = {
  dt: 'data', dta: 'data', data: 'data', nasc: 'nascimento', nascto: 'nascimento', dtnasc: 'data nascimento', datanasc: 'data nascimento',
  fone: 'telefone', tel: 'telefone', fon: 'telefone', telefone1: 'telefone', fone1: 'telefone', cel: 'celular', celular1: 'celular', whats: 'whatsapp', zap: 'whatsapp',
  end: 'endereco', ender: 'endereco', logr: 'logradouro', nro: 'numero', nr: 'numero', num: 'numero', compl: 'complemento', bai: 'bairro',
  munic: 'cidade', mun: 'cidade', vlr: 'valor', vl: 'valor', valr: 'valor', obs: 'observacoes', observ: 'observacoes', venc: 'vencimento', vcto: 'vencimento',
  pgto: 'pagamento', pagto: 'pagamento', pag: 'pagamento', hr: 'hora', hor: 'hora', ini: 'inicio', fim: 'fim', prof: 'profissional', profis: 'profissional',
  proc: 'procedimento', procedim: 'procedimento', serv: 'servico', desc: 'descricao', descr: 'descricao', pac: 'paciente', cli: 'cliente', clie: 'cliente',
  nm: 'nome', nom: 'nome', mail: 'email', sx: 'sexo', ec: 'estado civil', estciv: 'estado civil', qtd: 'quantidade', qtde: 'quantidade', parc: 'parcela', frm: 'forma',
  lanc: 'descricao lancamento', lancamento: 'descricao lancamento', hist: 'descricao historico', historico: 'descricao historico', fpgto: 'forma pagamento', formapgto: 'forma pagamento', agend: 'agendamento', atend: 'atendimento', forn: 'fornecedor', categ: 'categoria', cat: 'categoria'
};
const PARADAS = new Set(['tb', 'tbl', 'cad', 'cadastro', 'fk', 'pk']);
/* Prefixos de tipo usados por programadores (nm_nome, ds_email, nr_cpf, cd_paciente). */
const PREFIXO_TIPO = { ds: '', dsc: '', des: '', nr: '', no: '', nu: '', num: '', st: 'situacao', fl: '', tp: 'tipo', qt: 'quantidade', vl: 'valor', vlr: 'valor', dt: 'data', dta: 'data', nm: 'nome', cd: 'codigo', cod: 'codigo', id: 'codigo' };
const SOZINHO = { ds: 'descricao', nr: 'numero', num: 'numero', nm: 'nome', cd: 'codigo', cod: 'codigo', dt: 'data', vl: 'valor', vlr: 'valor', obs: 'observacoes', st: 'situacao' };

function cabecalhoClaro(h) {
  const n = RB.norm(h);
  if (!n) return String(h == null ? '' : h);
  let tok = n.split(' ').filter(p => !PARADAS.has(p));
  if (!tok.length) return n;
  if (tok.length === 1) return SOZINHO[tok[0]] || ABREV[tok[0]] || tok[0];
  if (tok[0] in PREFIXO_TIPO) { const pre = PREFIXO_TIPO[tok[0]]; tok = tok.slice(1); if (pre && !(pre === 'data' && /^(dt|data|nasc|nascimento|venc|pgto|pagto|agend|cadastro)$/.test(tok[0]) && false)) tok.unshift(pre); }
  let t = tok.map(p => ABREV[p] || p).join(' ').replace(/\bdata data\b/g, 'data').replace(/\bvalor valor\b/g, 'valor').trim();
  t = t.replace(/^nome (paciente|cliente)$/, 'nome do $1');
  return t || n;
}

const RX_ID = /^(id|cod|codigo|seq|sequencia|chave|registro|numero)$/;
const RX_FK_PAC = /^(?:(?:id|cod|codigo|seq|num|numero|fk)\s*)?(?:paciente|cliente|pessoa)(?:\s*(?:id|cod|codigo|seq|num|numero))?$/;

function objetosDe(tab) { return tab.linhas; }

/* Escolhe a tabela que parece o cadastro de pacientes. */
function acharCadastro(tabs) {
  let melhor = null;
  tabs.forEach(t => {
    if (!t.linhas.length) return;
    const head = t.colunas.map(cabecalhoClaro);
    const map = RB.autoMap(head, 'pacientes');
    if (map.nome == null) return;
    const extras = ['cpf', 'nascimento', 'celular', 'telefone', 'email', 'endereco', 'cep'].filter(k => map[k] != null).length;
    if (extras < 1) return;
    const nn = RB.norm(t.nome);
    let sc = extras * 3 + Math.log10(t.linhas.length + 1);
    if (/paciente|cliente|pessoa/.test(nn)) sc += 4;
    if (/profission|usuario|funcionar|fornecedor|medico|dentista/.test(nn)) sc -= 8;
    if (!melhor || sc > melhor.sc) melhor = { tab: t, sc, map, head };
  });
  return melhor;
}

function chavePrimaria(tab, head) {
  const i = head.findIndex(h => RX_ID.test(h) || RX_FK_PAC.test(h));
  if (i >= 0) return i;
  const j = tab.colunas.findIndex((c, k) => { const vals = tab.linhas.slice(0, 200).map(r => r[k]); return vals.length && vals.every(v => v != null && String(v) !== '') && new Set(vals.map(String)).size === vals.length && /id|cod/.test(RB.norm(c)); });
  return j;
}

/* Recebe [{origem, nome, colunas, linhas}] e devolve itens no formato do núcleo. */
function prepararTabelas(tabs) {
  const avisos = [];
  const cad = acharCadastro(tabs);
  let porId = null;
  if (cad) {
    const pk = chavePrimaria(cad.tab, cad.head.map(h => RB.norm(h)));
    if (pk >= 0) {
      porId = new Map();
      cad.tab.linhas.forEach(r => { const id = r[pk]; if (id != null && String(id) !== '') porId.set(String(id).trim(), { nome: r[cad.map.nome], cpf: cad.map.cpf != null ? r[cad.map.cpf] : '' }); });
    }
  }
  const itens = [];
  tabs.forEach(t => {
    if (!t.linhas.length) return;
    let head = t.colunas.map(cabecalhoClaro);
    let linhas = t.linhas;
    if (cad && t === cad.tab) {
      const pkc = chavePrimaria(t, head.map(h => RB.norm(h)));
      if (pkc >= 0) { head = head.slice(); head[pkc] = 'codigo'; }
    }
    if (porId && t !== (cad && cad.tab)) {
      const nh = head.map(h => RB.norm(h));
      const temNome = nh.some(h => /^(nome )?(paciente|cliente)$|^nome$/.test(h) && !RX_FK_PAC.test(h.replace(/^nome /, 'x ')));
      const fk = nh.findIndex(h => RX_FK_PAC.test(h));
      if (fk >= 0) {
        const amostra = linhas.slice(0, 300).map(r => r[fk]).filter(v => v != null && String(v) !== '');
        const acertos = amostra.filter(v => porId.has(String(v).trim())).length;
        if (amostra.length && acertos / amostra.length >= 0.6) {
          head = head.slice(); head[fk] = 'codigo do paciente';
          head.push(temNome ? 'paciente (cadastro)' : 'paciente', 'cpf');
          linhas = linhas.map(r => { const p = porId.get(String(r[fk]).trim()) || {}; return r.concat([p.nome || '', p.cpf || '']); });
        }
      }
    }
    const rows = [head].concat(linhas);
    const ccp = RB.ccpDetect([t.colunas].concat(t.linhas));
    const it = { id: t.origem + '|' + t.nome, arquivo: t.origem, aba: t.nome, rows: ccp ? [t.colunas].concat(t.linhas) : rows, tipo: null, sc: 0, hr: 0, map: {}, extras: {} };
    if (ccp) { Object.assign(it, { ccp, tipo: RB.CCP[ccp].info ? 'ignorar' : 'clinicorp', sc: 9 }); }
    else {
      const d = RB.detectType(rows, t.nome);
      if (d) Object.assign(it, { tipo: d.tipo, sc: d.sc, hr: d.hr, map: d.map, extras: d.extras || {} });
      else it.tipo = 'ignorar';
    }
    itens.push(it);
  });
  if (!cad) avisos.push('Não encontrei uma tabela clara de cadastro de pacientes. Confira o resumo antes de confirmar.');
  return { itens, avisos, cadastro: cad ? cad.tab.nome : null };
}

module.exports = { cabecalhoClaro, prepararTabelas, acharCadastro };
