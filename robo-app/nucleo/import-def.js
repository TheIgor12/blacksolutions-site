/* Definição dos campos de importação do BlackFlow (cópia fiel da constante IMPORT do BlackFlow).
   Cada campo = [chave, rótulo da coluna na planilha modelo, sinônimos de cabeçalho]. */
const IMPORT={
 pacientes:{label:'Pacientes',icon:'user',desc:'Cadastro, contato, endereço e origem',dica:'No Clinicorp: Relatórios ou Configurações, Exportar Dados, cadastro de pacientes, formato Excel.',req:['nome'],fields:[
  ['nome','Nome do paciente',['nome','paciente','nome do paciente','nome completo','cliente']],
  ['codigo','Código ou prontuário',['codigo','id','prontuario','numero do prontuario','cod']],
  ['cpf','CPF',['cpf','cpf do paciente','documento']],['rg','RG',['rg']],
  ['nascimento','Data de nascimento',['nascimento','data de nascimento','data nascimento','dt nascimento','aniversario']],
  ['sexo','Sexo',['sexo','genero']],['estadoCivil','Estado civil',['estado civil']],['profissao','Profissão',['profissao','ocupacao']],
  ['celular','Celular ou WhatsApp',['celular','celular whatsapp','whatsapp','telefone celular','fone celular','telefone 1','telefone']],
  ['telefone','Telefone fixo',['telefone fixo','telefone residencial','fixo','telefone 2','telefone comercial']],
  ['email','E-mail',['email','e mail','correio eletronico']],['cep','CEP',['cep']],
  ['endereco','Endereço',['endereco','logradouro','rua']],['numero','Número',['numero','n','no']],['complemento','Complemento',['complemento']],
  ['bairro','Bairro',['bairro']],['cidade','Cidade',['cidade','municipio']],['uf','UF',['uf','estado']],
  ['comoConheceu','Como conheceu',['como conheceu','origem','como nos conheceu','canal']],['plano','Plano ou convênio',['plano','convenio']],
  ['responsavel','Responsável',['responsavel','nome do responsavel']],['observacoes','Observações',['observacoes','observacao','obs']],
  ['status','Status',['status','situacao','ativo']]]},
 financeiro:{label:'Financeiro dos pacientes',icon:'money',desc:'Parcelas, valores devidos, pagos e formas de pagamento',dica:'No Clinicorp: Relatórios, Financeiro (Todos Lançamentos) ou Pacientes (Cobrança e Pagamentos), exportar em Excel.',req:['paciente','valor'],fields:[
  ['paciente','Paciente',['paciente','nome','nome do paciente','cliente','sacado','pagador']],['cpf','CPF',['cpf']],
  ['descricao','Descrição',['descricao','historico','lancamento','tratamento','procedimento','referente']],
  ['valor','Valor da parcela',['valor','valor total','valor parcela','valor da parcela','valor a pagar','valor bruto','valor previsto']],
  ['valorPago','Valor pago',['valor pago','valor recebido','pago','recebido','valor liquido']],
  ['vencimento','Vencimento',['vencimento','data vencimento','data de vencimento','dt vencimento','data','data lancamento','lancamento']],
  ['pagamento','Data do pagamento',['data pagamento','data de pagamento','pagamento','pago em','data recebimento','data da baixa','baixa','data baixa']],
  ['forma','Forma de pagamento',['forma de pagamento','forma pagamento','forma pagto','forma','meio de pagamento','meio']],
  ['parcela','Parcela',['parcela','n parcela','numero da parcela','parcelas']],['status','Status',['status','situacao']],
  ['profissional','Profissional',['profissional','responsavel']]]},
 tratamentos:{label:'Tratamentos e orçamentos',icon:'file',desc:'Procedimentos, sessões contratadas e realizadas, valores',dica:'No Clinicorp: Relatórios, Tratamentos (Faturamento, Tratamentos Em Aberto) ou Pacientes (Orçamentos), exportar em Excel.',req:['paciente','procedimento'],fields:[
  ['paciente','Paciente',['paciente','nome','nome do paciente','cliente']],['cpf','CPF',['cpf']],
  ['procedimento','Procedimento ou tratamento',['procedimento','tratamento','descricao','servico','procedimentos','item']],
  ['data','Data',['data','data aprovacao','data de aprovacao','data do orcamento','data de criacao','criado em','data orcamento']],
  ['sessoesTotal','Sessões contratadas',['sessoes','quantidade','qtd','qtde','total de sessoes','sessoes contratadas']],
  ['sessoesRealizadas','Sessões realizadas',['realizadas','executadas','sessoes realizadas','sessoes executadas','executado','realizado']],
  ['valor','Valor',['valor','valor total','total','preco','valor do tratamento']],['status','Status',['status','situacao']],
  ['profissional','Profissional ou responsável',['profissional','responsavel','executor']],['especialidade','Especialidade',['especialidade','categoria']]]},
 anamnese:{label:'Anamnese',icon:'file',desc:'Questionários de saúde respondidos pelos pacientes',dica:'Pode vir em colunas (uma pergunta por coluna) ou em linhas (paciente, pergunta, resposta). As colunas não associadas viram perguntas automaticamente.',req:['paciente'],free:true,fields:[
  ['paciente','Paciente',['paciente','nome','nome do paciente','cliente']],['cpf','CPF',['cpf']],
  ['data','Data',['data','data de criacao','data da anamnese','criado em','data preenchimento']],
  ['modelo','Modelo',['modelo','formulario','tipo']],['pergunta','Pergunta (formato em linhas)',['pergunta','questao']],['resposta','Resposta (formato em linhas)',['resposta']]]},
 agendamentos:{label:'Agendamentos',icon:'cal',desc:'Histórico e próximos atendimentos da agenda',dica:'No Clinicorp: Relatórios, Agendamentos (Geral), exportar em Excel.',req:['paciente','data'],fields:[
  ['paciente','Paciente',['paciente','nome','nome do paciente','cliente']],['cpf','CPF',['cpf']],
  ['data','Data',['data','data do agendamento','data agendamento','dia','data consulta']],
  ['hora','Hora de início',['hora','horario','inicio','hora inicio','hora inicial']],['horaFim','Hora de término',['fim','hora fim','termino','hora final']],
  ['duracao','Duração',['duracao','tempo']],['profissional','Profissional',['profissional','dentista','responsavel']],
  ['procedimento','Procedimento ou categoria',['procedimento','categoria','tipo','tratamento','servico']],
  ['status','Status',['status','situacao']],['obs','Observação',['observacao','observacoes','obs']]]},
 contasPagar:{label:'Contas a pagar',icon:'money',desc:'Despesas, fornecedores e pagamentos da clínica',dica:'No Clinicorp: Financeiro, Contas a Pagar, ou Relatórios, Financeiro (Contas a Pagar), exportar em Excel.',req:['descricao','valor'],fields:[
  ['descricao','Descrição',['descricao','historico','conta','despesa']],['fornecedor','Fornecedor',['fornecedor','favorecido','credor']],
  ['categoria','Categoria',['categoria','plano de contas']],['tipo','Tipo',['tipo','classificacao']],
  ['vencimento','Vencimento',['vencimento','data vencimento','data de vencimento','data']],['valor','Valor',['valor','valor total']],
  ['valorPago','Valor pago',['valor pago']],['pagamento','Data do pagamento',['data pagamento','data de pagamento','pago em','pagamento']],
  ['status','Status',['status','situacao']]]}
};
window.IMPORT=IMPORT;

