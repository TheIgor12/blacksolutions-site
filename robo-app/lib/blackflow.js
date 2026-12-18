/* Leva os dados para o BlackFlow usando a própria tela "Importar Dados › Importar tudo de uma vez".
   É o mesmo caminho validado que a clínica usaria à mão: a gravação, a ligação entre abas e a
   sincronização com a nuvem continuam sendo feitas pelo BlackFlow, com o login da própria clínica. */
'use strict';

const ENDERECO = process.env.ROBO_BLACKFLOW_URL || 'https://blackflow.app.br/';

const esperar = ms => new Promise(r => setTimeout(r, ms));

async function js(win, codigo) { return win.webContents.executeJavaScript(codigo, true); }

/* Estado do BlackFlow aberto na janela do robô. */
async function estado(win) {
  try {
    return await js(win, `(() => { try {
      const pronto = typeof loteLer === 'function' && typeof loteRun === 'function' && typeof go === 'function';
      const logado = pronto && typeof NV !== 'undefined' && !!(NV.sessao && NV.clinicaId) && !UI.auth;
      const pode = logado && (typeof podeTela !== 'function' || podeTela('importar'));
      return { pronto, logado, pode, clinica: logado && S && S.config ? (S.config.clinica || '') : '', status: typeof NV !== 'undefined' ? NV.status : '' };
    } catch (e) { return { pronto: false, erro: String(e) }; } })()`);
  } catch (e) { return { pronto: false, erro: String(e) }; }
}

async function aguardarLogin(win, aviso, limiteMs) {
  const fim = Date.now() + (limiteMs || 30 * 60 * 1000);
  let avisou = false;
  while (Date.now() < fim) {
    if (win.isDestroyed()) throw new Error('A janela do BlackFlow foi fechada.');
    const e = await estado(win);
    if (e.logado) return e;
    if (e.pronto && !avisou) { avisou = true; aviso({ tipo: 'login' }); }
    await esperar(1000);
  }
  throw new Error('O login no BlackFlow não foi feito a tempo.');
}

/* Coloca os arquivos na tela de importação e devolve o que o BlackFlow reconheceu, sem gravar ainda. */
async function preparar(win, arquivos) {
  const lista = arquivos.map(a => ({ nome: a.nome, b64: Buffer.from(a.dados).toString('base64') }));
  await js(win, `(async () => {
    go('importar'); UI.lote = null; render();
    const lista = ${JSON.stringify(lista)}.map(a => ({ nome: a.nome, ler: async () => Uint8Array.from(atob(a.b64), c => c.charCodeAt(0)).buffer }));
    await loteLer(lista);
    if (UI.lote) { UI.lote.mode = 'substituir'; render(); }
    return true;
  })()`);
  return js(win, `(() => { const L = UI.lote; if (!L) return null;
    return L.items.map(it => ({ arquivo: it.arquivo, aba: it.aba, tipo: it.type, ccp: it.ccp || '', linhas: Math.max(0, it.rows.length - (it.hr || 0) - 1),
      rotulo: it.type === 'clinicorp' ? ('Clinicorp: ' + CCP[it.ccp].label) : it.type === 'ignorar' ? 'Não vai para o BlackFlow' : IMPORT[it.type].label })); })()`);
}

/* Grava de verdade, só depois da confirmação, e espera a sincronização com a nuvem. */
async function gravar(win, aviso, opts) {
  opts = opts || {};
  const res = await js(win, `(() => { loteRun(); const L = UI.lote;
    return L ? L.items.map(it => ({ aba: it.aba, arquivo: it.arquivo, resumo: it.resumo || '', r: it.result ? { importadas: it.result.importadas || 0, atualizadas: it.result.atualizadas || 0, erro: it.result.erro || '' } : null })) : []; })()`);
  aviso({ tipo: 'sincronizando' });
  const fim = Date.now() + (opts.esperarNuvemMs != null ? opts.esperarNuvemMs : 10 * 60 * 1000);
  let ok = false;
  await js(win, 'try{ if (typeof enviar === "function") enviar(); }catch(e){}').catch(() => {});
  while (Date.now() < fim) {
    const e = await estado(win);
    if (e.status === 'ok') { ok = true; break; }
    await esperar(1500);
  }
  return { itens: res, sincronizado: ok };
}

module.exports = { ENDERECO, estado, aguardarLogin, preparar, gravar };
