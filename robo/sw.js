/* Guarda o robô no computador para funcionar sem internet. Não envia nada para lugar nenhum. */
const VERSAO = 'robo-blackflow-v1';
const ARQUIVOS = ['./', 'index.html', 'app.css', 'app.js', 'core.js', 'import-def.js', 'manifest.webmanifest',
  'icones/icone.svg', 'icones/icone-192.png', 'icones/icone-512.png',
  'vendor/sheetjs/xlsx.full.min.js', 'vendor/jszip/jszip.min.js', 'vendor/pdfjs/pdf.min.mjs', 'vendor/pdfjs/pdf.worker.min.mjs',
  'vendor/tesseract/tesseract.min.js', 'vendor/tesseract/worker.min.js',
  'vendor/tesseract-core/tesseract-core-lstm.wasm.js', 'vendor/tesseract-core/tesseract-core-simd-lstm.wasm.js',
  'vendor/tessdata/por.traineddata.gz'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSAO).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
