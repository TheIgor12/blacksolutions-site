/* Carrega as mesmas regras do Robô do site (robo/core.js e robo/import-def.js),
   sem copiar código: os arquivos de nucleo/ são cópias idênticas, conferidas no teste. */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const XLSX = require('../nucleo/xlsx.full.min.js');

function carregar() {
  const ctx = { console, TextDecoder, Uint8Array, ArrayBuffer, Date, Math, JSON, Map, Set, RegExp, String, Number, Array, Object };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of ['import-def.js', 'core.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'nucleo', f), 'utf8'), ctx, { filename: f });
  }
  return ctx.RB;
}

const RB = carregar();
module.exports = { RB, XLSX };
