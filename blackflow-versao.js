/* Usar a versão publicada no aplicativo, nunca uma cópia no site comercial. */
(async () => {
 const alvo = document.querySelector('[data-bf-versao]');
 if (!alvo) return;
 try {
  const resposta = await fetch('https://blackflow.app.br/versao.json', {cache:'no-store', credentials:'omit', signal:AbortSignal.timeout(5000)});
  if (!resposta.ok) return;
  const {versao} = await resposta.json();
  if (typeof versao === 'string' && /^\d+\.\d+\.\d+$/.test(versao)) alvo.textContent = ' · versão ' + versao;
 } catch {}
})();
