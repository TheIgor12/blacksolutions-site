/* Copia as regras do Robô do site para o app (rodar sempre que robo/core.js mudar). */
const fs = require('fs'); const path = require('path');
const r = p => path.join(__dirname, '..', p);
[['../robo/core.js', 'nucleo/core.js'], ['../robo/import-def.js', 'nucleo/import-def.js'], ['../robo/vendor/sheetjs/xlsx.full.min.js', 'nucleo/xlsx.full.min.js']]
  .forEach(([de, para]) => { fs.copyFileSync(r(de), r(para)); console.log('copiado', para); });
