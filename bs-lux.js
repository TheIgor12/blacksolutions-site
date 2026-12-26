/* BlackSolutions: menu, telas, simuladores, duvidas e formulario de contato.
   O contato so sai do aparelho quando a pessoa aperta o botao, com o aceite
   marcado. Fora do site publicado (computador local) nada e enviado. */
(function () {
  'use strict';
  var d = document;
  var RPC = 'https://blszdbjpxgtloblxlusr.supabase.co/rest/v1/rpc/registrar_contato_site';
  var CHAVE = 'sb_publishable_0Tns_mDN2N1iQmw_sEzFXw_SRMy1uXK';
  var ZAP = '5547988432859';
  var NO_AR = /(^|\.)blacksolutions\.net\.br$/.test(location.hostname);
  var NOMES = { geral: 'BlackSolutions', blackflow: 'BlackFlow', licitaflow: 'LicitaFlow Pro', connect: 'BlackFlow Connect', lexcalc: 'Lex Calc' };
  function $(s, r) { return (r || d).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || d).querySelectorAll(s)); }
  function reais(v) { return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }); }
  function contar(ev, alvo) { try { if (window.BSC) BSC.evento(ev, alvo); } catch (e) {} }
  function zap(texto) { return 'https://wa.me/' + ZAP + '?text=' + encodeURIComponent(texto); }

  /* menu do celular */
  var am = $('.abre-menu'), menu = $('.menu');
  if (am) {
    var abrirMenu = function (v) { menu.classList.toggle('on', v); am.setAttribute('aria-expanded', String(v)); };
    am.addEventListener('click', function () { abrirMenu(!menu.classList.contains('on')); });
    menu.addEventListener('click', function (e) { if (e.target.closest('a')) abrirMenu(false); });
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape') abrirMenu(false); });
  }

  /* guias: clique e setas do teclado */
  $$('[role=tablist]').forEach(function (lista) {
    var gs = $$('[role=tab]', lista);
    function marcar(g, foco) {
      gs.forEach(function (x) { var s = x === g; x.setAttribute('aria-selected', String(s)); x.tabIndex = s ? 0 : -1; });
      if (foco) g.focus();
      lista.dispatchEvent(new CustomEvent('guia', { detail: g.dataset }));
      if (g.dataset.painel) gs.forEach(function (x) { var p = d.getElementById(x.dataset.painel); if (p) p.hidden = x !== g; });
    }
    lista.addEventListener('click', function (e) { var g = e.target.closest('[role=tab]'); if (g) marcar(g); });
    lista.addEventListener('keydown', function (e) {
      var i = gs.indexOf(d.activeElement), n = gs.length;
      if (i < 0) return;
      var p = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: n - 1 }[e.key];
      if (p === undefined) return;
      e.preventDefault(); marcar(gs[(p + n) % n], true);
    });
  });

  /* ------------------------------------------------ formulario de contato */
  function lerContato(v) {
    v = v.trim();
    if (v.indexOf('@') > -1) return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? v.toLowerCase() : '';
    var n = v.replace(/\D/g, '');
    if (n.length > 11 && n.slice(0, 2) === '55') n = n.slice(2);
    return /^[1-9]{2}(9\d{8}|[2-5]\d{7})$/.test(n) ? n : '';
  }
  function guardar(dados) {
    if (!NO_AR) return Promise.resolve('previa');
    var c = new AbortController(), t = setTimeout(function () { c.abort(); }, 12000);
    return fetch(RPC, {
      method: 'POST', signal: c.signal, credentials: 'omit',
      headers: { apikey: CHAVE, Authorization: 'Bearer ' + CHAVE, 'Content-Type': 'application/json' },
      body: JSON.stringify(dados)
    }).then(function (r) { if (!r.ok) throw new Error('recusado'); return r.json(); })
      .then(function (v) { if (v !== 'ok') throw new Error(String(v)); return v; })
      .finally(function () { clearTimeout(t); });
  }
  function pecas(form) {
    var mais = {};
    try { mais = JSON.parse(form.dataset.respostas || '{}'); } catch (e) {}
    return mais;
  }
  function mensagem(nome, produto, assunto, mais) {
    var t = 'Olá! Sou ' + nome + '. Quero falar sobre o ' + NOMES[produto] + '.';
    if (produto === 'geral') t = 'Olá! Sou ' + nome + '. Quero falar com a BlackSolutions.';
    if (assunto) t += ' Assunto: ' + assunto + '.';
    Object.keys(mais).forEach(function (k) { t += '\n' + k + ': ' + mais[k]; });
    return t;
  }
  $$('form.lead').forEach(function (f) {
    var erro = $('.erro', f), bt = $('button[type=submit]', f), aviso = $('.recado', f);
    function falha(campo, txt) {
      erro.textContent = txt; erro.hidden = false;
      $$('[aria-invalid]', f).forEach(function (x) { x.removeAttribute('aria-invalid'); });
      if (campo) { campo.setAttribute('aria-invalid', 'true'); campo.focus(); }
    }
    f.addEventListener('input', function () { erro.hidden = true; });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var nome = f.nome.value.trim(), contato = lerContato(f.contato.value);
      var produto = f.produto ? f.produto.value : (f.dataset.produto || 'geral');
      var assunto = f.dataset.assunto || '', mais = pecas(f);
      erro.hidden = true; aviso.hidden = true;
      if (nome.length < 2) return falha(f.nome, 'Escreva o seu nome.');
      if (!contato) return falha(f.contato, 'Confira o contato: WhatsApp com DDD, como 47 99999-9999, ou um e-mail completo.');
      if (!f.aceite.checked) return falha(f.aceite, 'Marque a caixa para podermos responder.');
      if (f.site.value) return;
      var txt = bt.textContent; bt.disabled = true; bt.textContent = 'Enviando...';
      var origem = 'direto';
      try { origem = sessionStorage.getItem('bsc_origem') || 'direto'; } catch (x) {}
      guardar({ p_nome: nome, p_contato: contato, p_produto: produto, p_assunto: assunto, p_respostas: mais, p_pagina: location.pathname, p_origem: origem, p_aceite: true })
        .then(function (r) {
          contar('contato', produto);
          var ok = d.createElement('div'); ok.className = 'feito'; ok.tabIndex = -1;
          ok.innerHTML = '<p class="h3"></p><p class="miudo"></p><a class="bt cheio" target="_blank" rel="noopener">Continuar no WhatsApp</a>';
          $('.h3', ok).textContent = 'Recebemos o seu contato, ' + nome.split(' ')[0] + '.';
          $('.miudo', ok).textContent = r === 'previa' ? 'Isto é uma prévia: nada foi enviado nem guardado.' : 'A equipe da BlackSolutions vai responder. Se preferir falar agora, a mensagem já está pronta no WhatsApp.';
          $('a', ok).href = zap(mensagem(nome, produto, assunto, mais));
          if (f.dataset.presente) {
            var p = d.createElement('a'); p.className = 'bt'; p.href = f.dataset.presente; p.textContent = f.dataset.presenteTexto; ok.insertBefore(p, ok.lastChild);
          }
          f.hidden = true; f.parentNode.insertBefore(ok, f.nextSibling); ok.focus();
        })
        .catch(function () {
          aviso.innerHTML = 'Não conseguimos guardar o seu contato agora. <a target="_blank" rel="noopener">Envie pelo WhatsApp</a>: a mensagem já está pronta.';
          $('a', aviso).href = zap(mensagem(nome, produto, assunto, mais)); aviso.hidden = false;
        })
        .finally(function () { bt.disabled = false; bt.textContent = txt; });
    });
  });

  /* janela de contato: qualquer botao com data-lead abre */
  var cx = $('#contato');
  function abrirContato(produto, assunto, respostas) {
    var f = $('form', cx), feito = $('.feito', cx);
    if (feito) feito.remove();
    f.hidden = false; $('.erro', f).hidden = true; $('.recado', f).hidden = true;
    f.produto.value = NOMES[produto] ? produto : 'geral';
    f.dataset.assunto = assunto || ''; f.dataset.respostas = JSON.stringify(respostas || {});
    $('.h2', cx).textContent = assunto || 'Fale com um especialista';
    cx.showModal();
    contar('clique', 'abrir_contato_' + produto);
  }
  d.addEventListener('click', function (e) {
    var b = e.target.closest('[data-lead]');
    if (b) {
      e.preventDefault();
      var r = {}; try { r = JSON.parse(b.dataset.respostas || '{}'); } catch (x) {}
      abrirContato(b.dataset.lead, b.dataset.assunto, r); return;
    }
    var fecha = e.target.closest('.fecha'); if (fecha) fecha.closest('dialog').close();
    if (e.target.nodeName === 'DIALOG') e.target.close();
  });

  /* ---------------------------------------------------- diagnostico (inicio) */
  var dg = $('#diagnostico');
  if (dg) {
    var PERG = {
      blackflow: 'Horas por semana confirmando horário, procurando ficha e fechando caixa',
      licitaflow: 'Horas por semana procurando edital e conferindo prazo e certidão',
      connect: 'Horas por semana respondendo quem só quer saber horário',
      lexcalc: 'Horas por semana montando e conferindo planilha de cálculo'
    };
    var h = $('#dg-h'), fd = $('form.lead', dg);
    var pintar = function () {
      var p = $('input[name=dg]:checked', dg).value, v = +h.value, ano = v * 48;
      $('#dg-p').textContent = PERG[p]; $('#dg-o').textContent = v + (v === 1 ? ' hora' : ' horas');
      $('#dg-r').textContent = ano + ' horas';
      $('#dg-e').textContent = 'São ' + (ano / 8).toLocaleString('pt-BR') + ' dias de trabalho de 8 horas, contando 48 semanas. Conte para a gente como é a sua rotina e mostramos quanto disso o ' + NOMES[p] + ' tira do caminho.';
      fd.dataset.produto = p; fd.dataset.assunto = 'Diagnóstico de eficiência';
      fd.dataset.respostas = JSON.stringify({ 'Horas por semana': v });
    };
    dg.addEventListener('input', function (e) { if (!e.target.closest('form')) pintar(); }); pintar();
    $('#dg-vai').addEventListener('click', function () { $('#dg-1').hidden = true; $('#dg-2').hidden = false; fd.nome.focus(); });
    $('#dg-volta').addEventListener('click', function () { $('#dg-2').hidden = true; $('#dg-1').hidden = false; h.focus(); });
  }

  /* -------------------------------------------------- simulador (BlackFlow) */
  var sm = $('#simulador');
  if (sm) {
    var a = $('#sm-a'), t = $('#sm-t'), x = $('#sm-f'), bt = $('#sm-b');
    var calc = function () {
      var mes = Math.round(a.value * 52 / 12 * t.value * x.value / 100);
      $('#sm-ao').textContent = a.value; $('#sm-to').textContent = reais(+t.value); $('#sm-fo').textContent = x.value + '%';
      $('#sm-r').textContent = reais(mes);
      $('#sm-m').textContent = reais(Math.round(mes / 2)) + ' por mês';
      bt.dataset.respostas = JSON.stringify({ 'Atendimentos por semana': a.value, 'Ticket médio': reais(+t.value), 'Faltas': x.value + '%', 'Valor em horários vazios': reais(mes) + ' por mês' });
    };
    sm.addEventListener('input', calc); calc();
  }

  /* ---------------------------------------------- volume de editais e equipe */
  $$('[data-resposta]').forEach(function (g) {
    var f = d.getElementById(g.dataset.form);
    var por = function () { var m = $('input:checked', g), r = {}; r[g.dataset.resposta] = m.value; f.dataset.respostas = JSON.stringify(r); };
    g.addEventListener('change', por); por();
  });

  /* ------------------------------------------------------------- telas */
  $$('[data-telas]').forEach(function (l) {
    var img = d.getElementById(l.dataset.telas), leg = d.getElementById(l.dataset.telas + '-l');
    l.addEventListener('guia', function (e) { img.src = e.detail.img; img.alt = e.detail.alt; leg.textContent = e.detail.leg; });
  });

  /* ------------------------------------------------------------- passeio */
  var tour = $('#tour');
  if (tour) {
    var PASSOS = JSON.parse($('#tour-dados').textContent), T = 7500, i = 0, rel = null, parado = false;
    var calmo = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var tr = $('.trilha', tour); tr.innerHTML = PASSOS.map(function () { return '<i></i>'; }).join('');
    var bp = $('#tour-p');
    var ver = function (n) {
      clearTimeout(rel); i = Math.max(0, Math.min(PASSOS.length - 1, n));
      var p = PASSOS[i], im = $('img', tour);
      im.src = '/img/telas/' + p[0] + '.webp'; im.alt = 'Tela do BlackFlow: ' + p[1] + ' (dados fictícios)';
      $('.h3', tour).textContent = p[1]; $('.miudo', tour).textContent = p[2];
      $$('i', tr).forEach(function (b, k) { b.className = k < i ? 'foi' : ''; });
      var b = tr.children[i]; void b.offsetWidth; b.className = parado ? 'parada' : 'agora';
      $('#tour-a').disabled = i === 0;
      $('#tour-s').textContent = i === PASSOS.length - 1 ? 'Ver de novo' : 'Próxima';
      if (!parado && i < PASSOS.length - 1) rel = setTimeout(function () { ver(i + 1); }, T);
    };
    var pausa = function (v) { parado = v; bp.textContent = v ? 'Continuar' : 'Pausar'; ver(i); };
    $$('[data-tour]').forEach(function (b) { b.addEventListener('click', function () { tour.showModal(); i = 0; pausa(calmo); contar('clique', 'tour_blackflow'); }); });
    $('#tour-s').addEventListener('click', function () { ver(i === PASSOS.length - 1 ? 0 : i + 1); });
    $('#tour-a').addEventListener('click', function () { ver(i - 1); });
    bp.addEventListener('click', function () { pausa(!parado); });
    tour.addEventListener('close', function () { clearTimeout(rel); });
  }

  /* ------------------------------------------------------------- duvidas */
  var fq = $('#duvidas');
  if (fq) {
    var itens = $$('details', fq), q = $('#fq-q'), nada = $('#fq-n'), fala = $('#fq-f'), aba = fq.dataset.aba || 'geral';
    var limpo = function (s) { return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); };
    var texto = itens.map(function (x) { return limpo(x.textContent); });
    var filtrar = function () {
      var ps = limpo(q.value).split(/\s+/).filter(function (p) { return p.length > 2; }), n = 0;
      itens.forEach(function (it, k) {
        /* escrevendo, a busca olha todas as abas; sem escrever, vale a aba */
        var v = ps.length ? ps.every(function (p) { return texto[k].indexOf(p.replace(/(oes|ns|s)$/, '')) > -1; }) : it.dataset.aba === aba;
        it.hidden = !v; if (v) n++; else it.open = false;
      });
      nada.hidden = n > 0;
    };
    $('[role=tablist]', fq).addEventListener('guia', function (e) {
      aba = e.detail.aba; q.value = ''; filtrar();
      var pr = NOMES[aba] ? aba : 'geral';
      fala.dataset.lead = pr; fala.textContent = 'Falar com especialista sobre ' + e.detail.nome;
    });
    q.addEventListener('input', filtrar); filtrar();
  }

  /* links antigos que mudaram de lugar */
  var MUDOU = { '#robo': '/blackflow/#dados', '#robo-computador': '/blackflow/#dados', '#segmentos': '/blackflow/#especialidades', '#planos': '#precos', '#blackpay': '#outras', '#outros-produtos': '/licitaflow/', '#produtos-lf': '/licitaflow/', '#fundador': '#suporte' };
  if (location.pathname === '/' && MUDOU[location.hash]) location.replace(MUDOU[location.hash]);
})();
