/* Testes do robô sem tela: cria bancos de exemplo de "sistemas antigos" e confere a planilha gerada.
   Rodar: node test/teste.js */
'use strict';
const assert = require('assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { RB, XLSX } = require('../lib/nucleo');
const { lerBanco } = require('../lib/leitores');
const { procurarBancos } = require('../lib/detectar');
const { montarPlanilha, tabelasDoArquivo, ehClinicorp } = require('../lib/pipeline');
const { listasNoJSON, planificar } = require('../lib/web');
const { cabecalhoClaro } = require('../lib/relacionar');

let falhas = 0;
const caso = async (n, f) => { try { await f(); console.log('  ok   ' + n); } catch (e) { falhas++; console.log('  FALHA ' + n + ': ' + (e.stack || e.message).split('\n').slice(0, 3).join(' | ')); } };
const tmp = path.join(__dirname, '_area'); fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp);

function abas(buf) {
  const wb = XLSX.read(buf, { type: 'buffer' });
  const o = {}; wb.SheetNames.forEach(s => { o[s] = XLSX.utils.sheet_to_json(wb.Sheets[s], { header: 1, defval: '' }); });
  return o;
}

async function bancoPython() {
  const SQL = await require('sql.js')();
  const db = new SQL.Database();
  db.run(`CREATE TABLE tb_paciente (id_paciente INTEGER PRIMARY KEY, nm_paciente TEXT, nr_cpf TEXT, dt_nasc TEXT, fone_cel TEXT, ds_email TEXT, end_rua TEXT, bairro TEXT, cidade TEXT);
    INSERT INTO tb_paciente VALUES (1,'Maria da Silva','529.982.247-25','1980-03-15','(47) 99999-1111','maria@ex.com','Rua A','Centro','Jaraguá do Sul');
    INSERT INTO tb_paciente VALUES (2,'João Souza','11144477735','02/07/1975','47988887777','','Rua B','Vila Nova','Jaraguá do Sul');
    INSERT INTO tb_paciente VALUES (3,'Ana Costa','','1990-12-01','47977776666','','','','Schroeder');
    CREATE TABLE tb_agenda (id INTEGER PRIMARY KEY, id_paciente INTEGER, dt_agend TEXT, hr_ini TEXT, hr_fim TEXT, ds_proc TEXT, nm_prof TEXT);
    INSERT INTO tb_agenda VALUES (1,1,'2026-12-20','09:00','09:40','Podoprofilaxia','Tatiana');
    INSERT INTO tb_agenda VALUES (2,2,'2026-12-21','14:00','14:30','Unha encravada','Tatiana');
    CREATE TABLE tb_financeiro (id INTEGER PRIMARY KEY, cod_paciente INTEGER, ds_lanc TEXT, vlr_total REAL, vlr_pago REAL, dt_venc TEXT, dt_pgto TEXT, forma_pgto TEXT);
    INSERT INTO tb_financeiro VALUES (1,1,'Sessão podoprofilaxia',150.0,150.0,'2026-11-10','2026-11-10','Pix');
    INSERT INTO tb_financeiro VALUES (2,3,'Laserterapia 1/4',200.0,0,'2026-12-30','','Cartão');
    CREATE TABLE tb_usuario (id INTEGER PRIMARY KEY, login TEXT, senha TEXT);
    INSERT INTO tb_usuario VALUES (1,'admin','x');`);
  const dir = path.join(tmp, 'SistemaClinica', 'dados'); fs.mkdirSync(dir, { recursive: true });
  const arq = path.join(dir, 'clinica.db');
  fs.writeFileSync(arq, Buffer.from(db.export()));
  return arq;
}

function dbfExemplo(dir) {
  const campos = [['NOME', 'C', 40], ['CPF', 'C', 14], ['NASC', 'D', 8], ['FONE', 'C', 15]];
  const regs = [['Carlos Pereira', '39053344705', '19700510', '4733334444'], ['Beatriz Lima', '', '19951120', '47991112222']];
  const hlen = 32 + campos.length * 32 + 1, rlen = 1 + campos.reduce((s, c) => s + c[2], 0);
  const b = Buffer.alloc(hlen + rlen * regs.length + 1, 0x20);
  b.fill(0, 0, hlen); b[0] = 3; b.writeUInt32LE(regs.length, 4); b.writeUInt16LE(hlen, 8); b.writeUInt16LE(rlen, 10);
  campos.forEach((c, i) => { const p = 32 + i * 32; b.write(c[0], p, 'latin1'); b[p + 11] = c[1].charCodeAt(0); b[p + 16] = c[2]; });
  b[hlen - 1] = 0x0D;
  regs.forEach((r, i) => { let p = hlen + i * rlen; b[p++] = 0x20; r.forEach((v, j) => { b.write(String(v).padEnd(campos[j][2]).slice(0, campos[j][2]), p, 'latin1'); p += campos[j][2]; }); });
  b[b.length - 1] = 0x1A;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'CLIENTES.DBF'), b);
  fs.writeFileSync(path.join(dir, 'VAZIO.DBF'), b.subarray(0, hlen));
}

(async () => {
  await caso('núcleo é cópia fiel do Robô do site', () => {
    for (const [a, b] of [['nucleo/core.js', '../robo/core.js'], ['nucleo/import-def.js', '../robo/import-def.js'], ['nucleo/xlsx.full.min.js', '../robo/vendor/sheetjs/xlsx.full.min.js']]) {
      const pb = path.join(__dirname, '..', b);
      if (fs.existsSync(pb)) assert.equal(fs.readFileSync(path.join(__dirname, '..', a), 'utf8'), fs.readFileSync(pb, 'utf8'), a + ' difere de ' + b);
    }
  });

  await caso('colunas abreviadas viram português claro', () => {
    assert.equal(cabecalhoClaro('DT_NASC'), 'data nascimento');
    assert.equal(cabecalhoClaro('nm_paciente'), 'nome do paciente');
    assert.equal(cabecalhoClaro('nr_cpf'), 'cpf');
    assert.equal(cabecalhoClaro('ds_email'), 'email');
    assert.equal(cabecalhoClaro('VLR_PAGO'), 'valor pago');
    assert.equal(cabecalhoClaro('foneCel'), 'telefone celular');
  });

  const arq = await bancoPython();
  await caso('acha o banco do sistema e ignora pastas de navegador', () => {
    const lixo = path.join(tmp, 'Google', 'Chrome', 'Default'); fs.mkdirSync(lixo, { recursive: true }); fs.copyFileSync(arq, path.join(lixo, 'History.db'));
    const achados = procurarBancos([tmp]);
    assert.ok(achados.some(a => a.caminho === arq), 'não achou o clinica.db');
    assert.ok(!achados.some(a => /Chrome/.test(a.caminho)), 'pegou banco do navegador');
  });

  let planilha;
  await caso('lê o SQLite, liga agenda e financeiro ao paciente e monta a planilha', async () => {
    const { tipo, tabs } = await lerBanco(arq);
    assert.equal(tipo, 'sqlite'); assert.equal(tabs.length, 4);
    planilha = montarPlanilha(tabs, 'podologia');
    assert.equal(planilha.cadastro, 'tb_paciente');
    assert.equal(planilha.contagem.pacientes, 3);
    assert.equal(planilha.contagem.agendamentos, 2);
    assert.equal(planilha.contagem.financeiro, 2);
    const a = abas(planilha.dados);
    const pac = a['Pacientes']; const h = pac[0];
    const maria = pac.find(r => r[h.indexOf('Nome do paciente')] === 'Maria da Silva');
    assert.ok(maria, 'Maria não está na planilha');
    assert.equal(maria[h.indexOf('Data de nascimento')], '15/03/1980');
    assert.ok(String(maria[h.indexOf('Celular ou WhatsApp')]).replace(/\D/g, '').endsWith('999991111'));
    const ag = a['Agendamentos']; const ha = ag[0];
    const r1 = ag.find(r => /Maria/.test(r.join(' ')));
    assert.ok(r1, 'agendamento da Maria não ligou ao paciente');
    assert.equal(r1[ha.indexOf('Data')], '20/12/2026');
    const fin = a['Financeiro']; const hf = fin[0];
    const rf = fin.find(r => /Ana Costa/.test(r.join(' ')));
    assert.ok(rf, 'financeiro da Ana não ligou ao paciente');
    assert.ok(!JSON.stringify(a).includes('admin'), 'tabela de usuários e senhas foi parar na planilha');
  });

  await caso('o arquivo original do sistema não é alterado', () => {
    const antes = fs.statSync(arq).mtimeMs; return lerBanco(arq).then(() => assert.equal(fs.statSync(arq).mtimeMs, antes));
  });

  await caso('lê dBase/Clipper (.dbf) agrupando a pasta', async () => {
    const dir = path.join(tmp, 'SISCLIN'); dbfExemplo(dir);
    const achados = procurarBancos([tmp]);
    const grupo = achados.find(a => a.pasta && a.caminho === dir);
    assert.ok(grupo, 'pasta de DBF não virou um banco só');
    const { tabs } = await lerBanco(path.join(dir, 'CLIENTES.DBF'));
    assert.equal(tabs[0].linhas.length, 2); assert.equal(tabs[0].linhas[0][2], '10/05/1970');
    const p = montarPlanilha(tabs);
    assert.equal(p.contagem.pacientes, 2);
  });

  await caso('lê listas que um sistema na internet carrega nas telas', () => {
    const resposta = { data: { items: [{ id: 7, patient: { name: 'Paula Reis', cpf: '52998224725' }, birthDate: '1988-04-02', mobilePhone: '47996665555' }, { id: 8, patient: { name: 'Rui Alves', cpf: '' }, birthDate: '1960-01-20', mobilePhone: '47995554444' }] }, total: 2 };
    const l = listasNoJSON(resposta, '');
    assert.equal(l.length, 1); assert.equal(l[0].objs.length, 2);
    const f = planificar(l[0].objs[0]); assert.equal(f['patient.name'], 'Paula Reis');
    const colunas = Object.keys(f);
    const p = montarPlanilha([{ origem: 'sistema web', nome: 'patients', colunas, linhas: l[0].objs.map(o => { const x = planificar(o); return colunas.map(k => x[k]); }) }]);
    assert.equal(p.contagem.pacientes, 2);
  });

  await caso('reconhece arquivo exportado do Clinicorp e manda direto', () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['PatientId', 'ClinicalRecordNumber', 'OtherDocumentId', 'Name', 'MobilePhone'], [1, 10, '52998224725', 'Lia', '47999990000']]), 'Patient');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    assert.ok(ehClinicorp('Patient.xlsx', buf));
    assert.ok(!ehClinicorp('outro.xlsx', XLSX.write((() => { const w = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(w, XLSX.utils.aoa_to_sheet([['Nome', 'CPF'], ['A', '1']]), 'P'); return w; })(), { type: 'buffer', bookType: 'xlsx' })));
    assert.equal(tabelasDoArquivo('Patient.xlsx', buf)[0].linhas.length, 1);
  });

  if (!falhas) fs.rmSync(tmp, { recursive: true, force: true });
  console.log(falhas ? `\n${falhas} falha(s)` : '\nTudo certo');
  process.exit(falhas ? 1 : 0);
})();
