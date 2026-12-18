/* Tela do robô. Começa sozinho ao abrir; a pessoa só confirma no final. */
'use strict';
const T = document.getElementById('tela');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Number(n || 0).toLocaleString('pt-BR');
const NOMES = { pacientes: 'Pacientes', financeiro: 'Financeiro', tratamentos: 'Tratamentos', agendamentos: 'Agendamentos', anamnese: 'Anamnese', contasPagar: 'Contas a pagar' };
const E = { achados: null, fonte: null, montado: null, bf: null, etapa: null, erro: '' };

const PASSOS = [['procurar', 'Procurar o sistema antigo'], ['ler', 'Ler os dados'], ['blackflow', 'Abrir o BlackFlow'], ['resumo', 'Conferir o resumo'], ['gravando', 'Gravar no BlackFlow']];
function etapasHTML(atual) {
  const i = PASSOS.findIndex(p => p[0] === atual);
  return '<ul class="etapas">' + PASSOS.map(([id, t], k) => `<li class="${k < i ? 'feita' : k === i ? 'agora' : ''}">${t}${k === i && E.etapa ? `<div class="aviso">${esc(E.etapa)}</div>` : ''}</li>`).join('') + '</ul>';
}
function erroHTML() { return E.erro ? `<div class="erro">${esc(E.erro)}</div>` : ''; }

function tela(passo, corpo) { T.innerHTML = etapasHTML(passo) + erroHTML() + (corpo || ''); }

window.robo.aoEtapa(d => {
  E.etapa = d.texto;
  const mapa = { procurar: 'procurar', blackflow: 'blackflow', login: 'blackflow', preparando: 'blackflow', gravando: 'gravando', sincronizando: 'gravando' };
  const p = mapa[d.id];
  if (p && !E.bf) tela(p, d.id === 'login' ? '<div class="cartao"><h3>Falta só o login</h3><p class="sub">Entre no BlackFlow na janela que abriu, com o e-mail e a senha da clínica. Depois disso o robô continua sozinho. Nas próximas vezes o login já fica guardado.</p></div>' : '');
  else if (p === 'gravando') tela('gravando');
});

window.robo.aoCaptura(d => {
  const a = document.getElementById('cap-reg'); const b = document.getElementById('cap-arq');
  if (a && d.registros != null) a.textContent = fmt(d.registros);
  if (b && d.arquivos != null) b.textContent = fmt(d.arquivos);
});

async function chamar(f, ...a) {
  const r = await window.robo[f](...a);
  if (!r.ok) throw new Error(r.erro);
  return r.r;
}

/* ---------- Começo automático ---------- */
async function comecar() {
  E.erro = ''; E.bf = null; E.montado = null;
  tela('procurar');
  try {
    E.achados = await chamar('procurar');
    if (E.achados.bancos.length) { E.fonte = { tipo: 'banco', ...E.achados.bancos[0] }; await chamar('escolherBanco', E.fonte.caminho); return levar(); }
    escolherWeb();
  } catch (e) { E.erro = e.message; escolherWeb(); }
}

function escolherWeb() {
  const w = (E.achados && E.achados.sistemasWeb) || [];
  const abertos = new Set(((E.achados && E.achados.web) || []).map(x => x.id));
  tela('procurar', `<h2>Não achei um sistema instalado neste computador</h2>
    <p class="sub">O sistema antigo deve funcionar pela internet. Escolha qual é: o robô abre ele numa janela, você entra com o seu login e o robô faz o resto.</p>
    <div class="grade">${w.map(s => `<button data-web="${esc(s.id)}"><b>${esc(s.nome)}</b>${abertos.has(s.id) ? 'Aberto agora neste computador' : s.endereco ? 'Abrir e entrar' : 'Digitar o endereço'}</button>`).join('')}
      <button data-web="outro"><b>Outro sistema</b>Digitar o endereço</button></div>
    <div id="endereco" hidden class="cartao"><h3>Qual é o endereço do sistema?</h3><p class="sub">É o endereço que aparece no navegador quando você usa o sistema. Exemplo: clinica.sistema.com.br</p>
      <input type="text" id="url" placeholder="endereço do sistema"><p style="margin-top:12px"><button class="btn" id="abrir-url">Abrir</button></p></div>
    <details><summary>O sistema é instalado no computador, mas o robô não achou</summary><p>Clique abaixo e escolha o arquivo de dados do sistema (termina em .db, .sqlite, .mdb, .accdb, .fdb ou .dbf). Se não souber onde está, o suporte do sistema antigo informa.</p><button class="btn claro" id="arquivo">Escolher o arquivo de dados</button></details>`);
  let alvo = null;
  T.querySelectorAll('[data-web]').forEach(b => b.onclick = () => {
    alvo = b.dataset.web; const s = w.find(x => x.id === alvo);
    if (s && s.endereco) return abrirWeb(alvo, '');
    document.getElementById('endereco').hidden = false; document.getElementById('url').focus();
  });
  document.getElementById('abrir-url').onclick = () => { const u = document.getElementById('url').value.trim(); if (u) abrirWeb(alvo || 'outro', u); };
  document.getElementById('arquivo').onclick = async () => {
    try { const b = await chamar('escolherArquivo'); if (!b) return; if (!b.pacientes) { E.erro = 'Esse arquivo não tem um cadastro de pacientes que o robô reconheça.'; return escolherWeb(); } E.fonte = { tipo: 'banco', ...b }; E.erro = ''; levar(); }
    catch (e) { E.erro = 'Não consegui ler esse arquivo: ' + e.message; escolherWeb(); }
  };
}

async function abrirWeb(id, endereco) {
  E.erro = '';
  try {
    const r = await chamar('abrirWeb', id, endereco);
    E.fonte = { tipo: 'web', id };
    tela('ler', `<h2>Entre no sistema na janela que abriu</h2>
      <p class="sub">Depois de entrar, abra as telas de <b>pacientes</b>, <b>agenda</b> e <b>financeiro</b>. O robô copia sozinho o que aparece. Se o sistema tiver a opção <b>Exportar</b> (destacada em dourado), use: o robô pega o arquivo assim que baixar.</p>
      ${r.dica ? `<p class="aviso">${esc(r.dica)}</p>` : ''}
      <div class="cartao linha"><div><div class="numero" id="cap-reg">0</div>registros lidos das telas</div><div><div class="numero" id="cap-arq">0</div>arquivos exportados</div></div>
      <p><button class="btn grande" id="pronto">Pronto, levar para o BlackFlow</button></p>
      <p><button class="btn claro" id="voltar">Voltar</button></p>`);
    document.getElementById('pronto').onclick = () => levar();
    document.getElementById('voltar').onclick = () => escolherWeb();
  } catch (e) { E.erro = e.message; escolherWeb(); }
}

/* ---------- Ler, abrir o BlackFlow e mostrar o resumo ---------- */
async function levar() {
  E.erro = '';
  try {
    E.etapa = E.fonte.tipo === 'banco' ? `Lendo ${E.fonte.nome}` : 'Juntando o que foi copiado do sistema';
    tela('ler');
    E.montado = await chamar('montar');
    E.etapa = 'Abrindo o BlackFlow';
    tela('blackflow');
    E.bf = await chamar('blackflow');
    resumo();
  } catch (e) {
    E.erro = e.message;
    if (E.fonte && E.fonte.tipo === 'web') { abrirWeb(E.fonte.id, ''); return; }
    tela('ler', '<p><button class="btn" id="denovo">Tentar de novo</button> <button class="btn claro" id="outra">Usar outra fonte</button></p>');
    document.getElementById('denovo').onclick = levar;
    document.getElementById('outra').onclick = escolherWeb;
  }
}

function resumo() {
  E.etapa = null;
  const c = (E.montado && E.montado.contagem) || {};
  const fonte = E.fonte.tipo === 'banco' ? `sistema instalado, arquivo ${esc(E.fonte.nome)} (cadastro na tabela ${esc(E.fonte.cadastro)})` : 'sistema na internet';
  const outros = (E.achados && E.achados.bancos || []).filter(b => !E.fonte.caminho || b.caminho !== E.fonte.caminho);
  tela('resumo', `<h2>Confira antes de gravar</h2>
    <p class="sub">Clínica no BlackFlow: <b>${esc(E.bf.clinica || 'conta aberta')}</b><br>Origem: ${fonte}</p>
    ${E.montado.contagem ? `<div class="cartao"><table><tr><th>O que vai para o BlackFlow</th><th class="n">Quantidade</th></tr>${Object.keys(NOMES).filter(k => c[k]).map(k => `<tr><td>${NOMES[k]}</td><td class="n">${fmt(c[k])}</td></tr>`).join('')}</table></div>` : ''}
    ${E.montado.clinicorp.length ? `<div class="cartao"><h3>Arquivos do Clinicorp</h3><p class="sub">${E.montado.clinicorp.map(esc).join(', ')}. O BlackFlow já reconhece e liga esses arquivos entre si.</p></div>` : ''}
    <div class="cartao"><h3>Como o BlackFlow reconheceu</h3><table>${E.bf.itens.filter(i => i.tipo !== 'ignorar').map(i => `<tr><td>${esc(i.rotulo)}</td><td class="n">${fmt(i.linhas)}</td></tr>`).join('')}</table>
      <details><summary>Detalhes</summary><p>A gravação usa o modo <b>Substituir</b>: troca o que veio de importações anteriores e preserva o que foi lançado à mão. Se rodar o robô de novo, nada fica em dobro.</p></details></div>
    ${E.montado.totalAvisos ? `<details class="cartao"><summary>${fmt(E.montado.totalAvisos)} ponto(s) para conferir depois (CPF inválido, data estranha)</summary><ul>${E.montado.avisos.map(a => `<li>${esc(a)}</li>`).join('')}</ul></details>` : ''}
    ${E.montado.copia ? `<p class="aviso">Uma cópia da planilha ficou guardada em <a href="#" id="pasta">Documentos › Robô BlackFlow</a>.</p>` : ''}
    <p><button class="btn grande" id="confirmar">Confirmar e gravar no BlackFlow</button></p>
    ${outros.length ? `<details><summary>Também encontrei outro(s) sistema(s) neste computador</summary>${outros.map(b => `<p><button class="btn claro" data-banco="${esc(b.caminho)}">Usar ${esc(b.nome)} (${fmt(b.pacientes)} pacientes)</button></p>`).join('')}</details>` : ''}
    <details><summary>Não é este o sistema</summary><p><button class="btn claro" id="outra">Escolher outra fonte</button></p></details>`);
  document.getElementById('confirmar').onclick = gravar;
  const p = document.getElementById('pasta'); if (p) p.onclick = ev => { ev.preventDefault(); window.robo.abrirPasta(E.montado.copia); };
  document.getElementById('outra').onclick = escolherWeb;
  T.querySelectorAll('[data-banco]').forEach(b => b.onclick = async () => { const x = E.achados.bancos.find(y => y.caminho === b.dataset.banco); E.fonte = { tipo: 'banco', ...x }; await chamar('escolherBanco', x.caminho); levar(); });
}

async function gravar() {
  E.erro = ''; E.etapa = 'Gravando no BlackFlow';
  tela('gravando');
  try {
    const r = await chamar('confirmar');
    const tot = r.itens.reduce((s, i) => s + (i.r ? i.r.importadas + i.r.atualizadas : 0), 0);
    const erros = r.itens.filter(i => i.r && i.r.erro);
    T.innerHTML = `<h2>Pronto!</h2>
      <p class="sub">${fmt(tot)} registro(s) gravados no BlackFlow${r.sincronizado ? ' e já enviados para a nuvem.' : '. O envio para a nuvem continua sozinho enquanto o BlackFlow estiver aberto.'}</p>
      ${erros.length ? `<div class="erro">${erros.map(i => esc(i.aba + ': ' + i.r.erro)).join('<br>')}</div>` : ''}
      <div class="cartao"><table>${r.itens.filter(i => i.resumo || i.r).map(i => `<tr><td>${esc(i.aba)}</td><td>${esc(i.resumo || (i.r ? fmt(i.r.importadas) + ' novos, ' + fmt(i.r.atualizadas) + ' atualizados' : ''))}</td></tr>`).join('')}</table></div>
      <p class="sub">Pode fechar o robô. Confira os pacientes e a agenda no BlackFlow.</p>`;
  } catch (e) { E.erro = e.message; resumo(); }
}

comecar();
