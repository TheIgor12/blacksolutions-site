/* Junta tudo o que foi achado e monta a planilha modelo do BlackFlow,
   com as mesmas regras do Robô do site (CPF, datas, valores, pacientes repetidos). */
'use strict';
const fs = require('fs');
const path = require('path');
const { RB, XLSX } = require('./nucleo');
const { prepararTabelas } = require('./relacionar');

/* Lê um arquivo baixado (Excel, CSV) como tabelas. */
function tabelasDoArquivo(nome, dados) {
  const ext = path.extname(nome).toLowerCase();
  if (ext === '.csv' || ext === '.txt') {
    const rows = RB.lerCSV(RB.decodificar(dados));
    return rows.length > 1 ? [{ origem: nome, nome: nome.replace(/\.[^.]+$/, ''), colunas: rows[0], linhas: rows.slice(1), cru: true }] : [];
  }
  if (/^\.(xlsx|xlsm|xls|ods)$/.test(ext)) {
    const wb = XLSX.read(dados, { type: 'buffer', cellDates: false });
    return wb.SheetNames.map(sn => {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: true, defval: '' }).filter(r => r.some(c => String(c).trim() !== ''));
      return rows.length > 1 ? { origem: nome, nome: sn, colunas: rows[0], linhas: rows.slice(1), cru: true } : null;
    }).filter(Boolean);
  }
  return [];
}

/* Arquivos exportados do Clinicorp vão direto ao BlackFlow, que já os reconhece e liga entre si. */
function ehClinicorp(nome, dados) {
  try { return tabelasDoArquivo(nome, dados).some(t => RB.ccpDetect([t.colunas].concat(t.linhas.slice(0, 1)))); } catch (e) { return false; }
}

function montarPlanilha(tabs, segmento) {
  const { itens, avisos, cadastro } = prepararTabelas(tabs);
  const res = RB.montar(itens, [], { segmento });
  const wb = RB.gerarPlanilha(res, XLSX);
  const dados = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  const usadas = itens.filter(it => it.tipo && it.tipo !== 'ignorar').map(it => ({ tabela: it.aba, origem: it.arquivo, tipo: it.tipo }));
  return { dados, contagem: res.contagem, avisos: avisos.concat(res.avisos.slice(0, 200).map(a => a.msg)), totalAvisos: res.avisos.length + avisos.length, usadas, cadastro };
}

function salvarCopia(pasta, nome, dados) {
  fs.mkdirSync(pasta, { recursive: true });
  const p = path.join(pasta, nome);
  fs.writeFileSync(p, dados);
  return p;
}

module.exports = { tabelasDoArquivo, ehClinicorp, montarPlanilha, salvarCopia };
