# Robô de Transferência BlackFlow para computador

Versão instalável (Windows e Mac) do Robô de Transferência. Ela faz sozinha o que a versão do site pede para a pessoa fazer.

## O que acontece quando a pessoa abre

1. **Procura o sistema antigo.** Lê a lista de programas abertos (nome, caminho e, no Windows, o título da janela e a linha de comando, o que pega programas em Python, Java e Node) e varre as pastas desses programas e as pastas comuns (Documentos, Área de Trabalho, ProgramData, AppData, Application Support). Ignora pastas de navegadores e do próprio sistema operacional.
2. **Lê os bancos de dados que achar**, sempre a partir de uma cópia, sem alterar o original:
   - SQLite (`.db`, `.sqlite`, `.sqlite3`, `.s3db`, `.db3` e qualquer arquivo que comece como SQLite);
   - Microsoft Access (`.mdb`, `.accdb`);
   - Firebird e InterBase (`.fdb`, `.gdb`), pelo servidor Firebird do próprio computador, com a senha padrão do SYSDBA;
   - dBase e Clipper (`.dbf`), juntando todos os arquivos da pasta.
3. **Escolhe o sistema certo.** Fica só com bancos que têm um cadastro de pacientes reconhecível. Cópias de backup com a mesma estrutura são descartadas (fica a mais recente). Vence o banco com mais pacientes.
4. **Entende as tabelas.** Traduz colunas abreviadas (`DT_NASC`, `NM_PACIENTE`, `VLR_PAGO`), liga agenda e financeiro ao paciente pelo código (`ID_PACIENTE`, `COD_CLIENTE`) e passa tudo pelas mesmas regras do Robô do site (CPF, datas, valores, pacientes repetidos). Tabelas de usuários e senhas não entram.
5. **Sistemas na internet** (Clinicorp, UniClinika ou qualquer endereço): se nenhum banco for achado, o robô oferece abrir o sistema numa janela própria. A pessoa entra com o login dela e navega; o robô guarda sozinho os arquivos exportados e copia as listas que as telas carregam. Arquivos exportados do Clinicorp vão direto, porque o BlackFlow já os reconhece.
6. **BlackFlow.** Abre o BlackFlow numa janela própria (o login fica guardado para as próximas vezes), confere se o usuário pode importar, coloca os arquivos em *Importar Dados › Importar tudo de uma vez* no modo **Substituir** e mostra o resumo.
7. **Confirmação.** Só depois do clique em *Confirmar e gravar no BlackFlow* a gravação acontece. O robô espera a sincronização com a nuvem.

Uma cópia da planilha gerada fica em `Documentos/Robô BlackFlow/<data>`.

## Por que não "lê a janela"

Ler a tela com OCR erraria CPF e datas e exigiria as permissões de Acessibilidade e Gravação de Tela do Mac. Ler o banco de dados do sistema é mais rápido, completo e não pede essas permissões. No Mac, o sistema só pergunta uma vez se o robô pode ler as pastas Documentos e Área de Trabalho.

## Limites conhecidos

- Banco Access com senha, Firebird com senha diferente da padrão, MySQL, PostgreSQL e SQL Server ainda não são lidos. Nesses casos, use a exportação do próprio sistema ou a versão do site.
- Em sistemas na internet, o robô só copia o que as telas carregarem ou o que for exportado. Para trazer tudo, abra as listas completas ou use a opção de exportar do sistema.
- O UniClinika não publica como guarda os dados; o robô trata ele como sistema na internet, com o endereço da clínica.

## Desenvolvimento

```
npm ci
npm run teste                                  # bancos de exemplo e planilha
npm run teste-blackflow -- ../../blacksolutions  # ponte com o código real do BlackFlow (Playwright)
npm run iniciar                                # abre o robô
npm run sincronizar-nucleo                     # depois de mudar robo/core.js
```

Os instaladores são gerados pelo GitHub Actions (`.github/workflows/robo-app.yml`) a cada mudança em `robo-app/` e publicados na página de downloads do repositório. Para testar com uma cópia local do BlackFlow, defina `ROBO_BLACKFLOW_URL`.

Assinatura: o Windows mostra o aviso do SmartScreen e o Mac pede *Abrir Mesmo Assim* até existir um certificado de desenvolvedor (Windows) e uma conta Apple Developer (Mac, US$ 99 por ano).
