/* Comportamento das paginas de produto: aparecer ao rolar, numeros que contam,
   abas de telas, ampliar imagem e leve inclinacao do aparelho. Nada aqui
   envia dado nenhum; a contagem de cliques e do cliques.js. */
(function () {
  var reduz = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var d = document;

  // aparecer ao rolar
  var itens = [].slice.call(d.querySelectorAll('.rv'));
  if ('IntersectionObserver' in window && !reduz) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { threshold: .12, rootMargin: '0px 0px -6% 0px' });
    itens.forEach(function (el) { io.observe(el); });
  } else { itens.forEach(function (el) { el.classList.add('in'); }); }

  // sombra do topo ao rolar
  var topo = d.querySelector('.p-topo');
  if (topo) {
    var f = function () { topo.classList.toggle('rolou', window.scrollY > 8); };
    f(); window.addEventListener('scroll', f, { passive: true });
  }

  // numeros que contam ate o valor
  [].slice.call(d.querySelectorAll('[data-conta]')).forEach(function (el) {
    var alvo = parseInt(el.getAttribute('data-conta'), 10);
    var sufixo = el.getAttribute('data-sufixo') || '';
    if (reduz || !('IntersectionObserver' in window)) { el.textContent = alvo + sufixo; return; }
    var o = new IntersectionObserver(function (es) {
      if (!es[0].isIntersecting) return;
      o.disconnect();
      var t0 = performance.now(), dur = 1400;
      (function passo(t) {
        var p = Math.min(1, (t - t0) / dur), v = Math.round(alvo * (1 - Math.pow(1 - p, 3)));
        el.textContent = v + sufixo;
        if (p < 1) requestAnimationFrame(passo);
      })(t0);
    }, { threshold: .6 });
    o.observe(el);
  });

  // faixa rolante: duplica o conteudo para o laco ficar continuo
  [].slice.call(d.querySelectorAll('.p-faixa .trilho')).forEach(function (t) { t.innerHTML += t.innerHTML; });

  // abas de telas
  var abas = [].slice.call(d.querySelectorAll('.p-aba'));
  var img = d.querySelector('#vitrine-img'), leg = d.querySelector('#vitrine-leg');
  function abrir(a) {
    abas.forEach(function (x) { x.setAttribute('aria-selected', x === a ? 'true' : 'false'); });
    if (!img) return;
    img.classList.remove('troca'); void img.offsetWidth;
    img.src = a.getAttribute('data-img'); img.alt = a.getAttribute('data-alt') || '';
    img.classList.add('troca');
    if (leg) leg.textContent = a.getAttribute('data-leg') || '';
  }
  abas.forEach(function (a) { a.addEventListener('click', function () { abrir(a); }); });

  // ampliar imagem
  var zoom = d.getElementById('zoom');
  d.addEventListener('click', function (e) {
    var im = e.target.closest('[data-ampliar]');
    if (im && zoom) { zoom.querySelector('img').src = im.currentSrc || im.src; zoom.classList.add('on'); }
    else if (e.target.closest('#zoom')) { zoom.classList.remove('on'); }
  });
  d.addEventListener('keydown', function (e) { if (e.key === 'Escape' && zoom) zoom.classList.remove('on'); });

  // inclinacao leve do notebook (so com mouse e sem preferencia por menos movimento)
  var lap = d.querySelector('.p-lap'), palco = d.querySelector('.p-palco');
  if (lap && palco && !reduz && matchMedia('(hover:hover) and (pointer:fine)').matches && innerWidth > 1060) {
    palco.addEventListener('mousemove', function (e) {
      var r = palco.getBoundingClientRect();
      var x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      lap.style.transform = 'rotateY(' + (-7 + x * 8).toFixed(2) + 'deg) rotateX(' + (3 - y * 6).toFixed(2) + 'deg)';
    });
    palco.addEventListener('mouseleave', function () { lap.style.transform = ''; });
  }
})();
