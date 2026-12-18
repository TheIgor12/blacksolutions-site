# Robô de Transferência BlackFlow

Leva os dados de uma clínica que usa outro sistema (Clinicorp, Uniclínica ou qualquer outro) para o BlackFlow.
Ele gera o arquivo **modelo_importacao_blackflow.xlsx**, que o BlackFlow importa em *Importar Dados › Importar tudo de uma vez*.

**Nada sai do computador.** Planilhas, PDFs e fotos são lidos só dentro do navegador. Não há servidor, não há envio de dados.

## Como usar (4 passos)
1. **Segmento**: Podologia, Estética, Clínica Integrada/Salão de Beleza, Barbearia, Odontologia ou Biomedicina.
2. **Arquivos**: planilhas (xlsx, xls, csv), PDFs, fotos de fichas e a pasta de fotos clínicas.
3. **Conferir**: o robô escolhe as colunas sozinho; corrija o que estiver errado. CPF inválido e data estranha aparecem em amarelo. Fichas lidas de foto só entram depois de marcadas como conferidas (a leitura de foto pode errar).
4. **Baixar**: a planilha para o BlackFlow e, se houver, o ZIP com uma pasta de fotos por paciente e o índice `indice_fotos.csv`.

## Como abrir
- **Windows**: abra o Chrome ou o Edge em https://blacksolutions.net.br/robo/
- **Mac**: abra o Safari ou o Chrome em https://blacksolutions.net.br/robo/

### Instalar como app (funciona depois sem internet)
- **Chrome ou Edge (Windows e Mac)**: no endereço, clique no ícone de instalar (um monitor com uma seta) ou em Menu › *Instalar Robô BlackFlow*.
- **Safari no Mac**: menu *Arquivo › Adicionar ao Dock*.

Depois de aberto uma vez, o app guarda tudo no computador e funciona offline.

Abrir o `index.html` com dois cliques (endereço `file://`) só lê planilhas; PDF e fotos precisam do endereço do site ou do app instalado, porque os navegadores bloqueiam essas partes fora de um site.

## Bibliotecas (todas livres, dentro da pasta `vendor`, sem CDN)
| Biblioteca | Versão | Uso | Licença |
|---|---|---|---|
| SheetJS Community Edition | 0.20.3 | ler e gravar Excel | Apache-2.0 |
| pdf.js (pdfjs-dist, versão legacy) | 4.10.38 | ler PDF | Apache-2.0 |
| tesseract.js + tesseract.js-core (LSTM) | 5.1.1 | ler texto de fotos (OCR) | Apache-2.0 |
| por.traineddata (tessdata_best, int) | 4.0.0 | português para o OCR | Apache-2.0 |
| JSZip | 3.10.2 | montar o ZIP das fotos | MIT (licença dupla MIT/GPLv3, usada sob MIT) |

Os textos das licenças estão em `vendor/licencas`.

## Publicar
Copie a pasta inteira para `robo/` no site. Nenhum arquivo passa de 25 MB.
