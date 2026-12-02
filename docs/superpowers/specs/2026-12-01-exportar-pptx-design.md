# Exportar PPTX editável — desenho

Data: 01/12/2026 · Projeto: Moont (apresentações) · Situação: **adiada pelo João em 01/12/2026**. Desenho escrito, não aprovado; sem plano de implementação. Retomar pela seção "Decisão pendente do João"

Frente 3 de 5 (quarta na ordem aprovada: 1, 5, 2, 3, 4).

## Intenção

Quem recebe uma apresentação do Moont consegue abri-la no PowerPoint, no
Keynote ou no Google Slides e **editar o texto e os dados**: corrigir um
título, trocar um número da tabela, ajustar um gráfico, ler as notas. Hoje a
saída é PDF ou imagem: quem precisa mexer refaz o slide à mão.

Inspiração: o Presenton exporta PPTX. Só a ideia; nenhum código, modelo ou
fonte de lá.

## O que existe hoje

- A exportação tem quatro saídas: PNG do slide, ZIP de PNGs, fotos limpas e PDF
  ([useExport.js:646](../../../src/hooks/useExport.js)). Todas fotografam o
  slide com `html2canvas` a partir de uma cópia fora da tela, no tamanho real
  ([useExport.js:415](../../../src/hooks/useExport.js)). O PDF é uma imagem
  por página ([useExport.js:627](../../../src/hooks/useExport.js)): nada é
  texto editável.
- O menu "Baixar" é um componente só
  ([ExportMoreFormats.jsx:7](../../../src/components/panels/ExportMoreFormats.jsx)).
- Os exportadores são carregados junto com o editor, de propósito: buscar o
  código só no clique falhava em abas abertas durante um deploy
  ([useExport.js:23](../../../src/hooks/useExport.js)).
- O slide é desenhado por um componente de 4.432 linhas
  (`src/components/card/SlideCardInner.jsx`), com camadas de fundo, foto,
  arte, adornos da família, vidro e desfoque, texto com ajuste automático de
  tamanho, quadros e logo. O tamanho final da letra só existe depois do
  desenho (o texto encolhe para caber). Por isso o documento salvo sozinho não
  basta para reproduzir o slide: é preciso medir o que foi desenhado.
- Já existem marcações no desenho que identificam as áreas de conteúdo: título
  e apoio ([SlideCardInner.jsx:1084](../../../src/components/card/SlideCardInner.jsx)
  e 1186, `data-vc-quality-zone`), o quadro
  ([PresentationBlocks.jsx:303](../../../src/components/PresentationBlocks.jsx))
  e cada célula de texto de um quadro
  ([PresentationBlocks.jsx:41](../../../src/components/PresentationBlocks.jsx),
  `data-vc-evidence-cell`).
- As notas do apresentador são gravadas em `slide.caption`
  ([ViralCarrossel.jsx:6669](../../../ViralCarrossel.jsx)).
- As 20 fontes da biblioteca são livres (OFL), carregadas pelo app
  ([presentation-font-manifest.js:11](../../../src/utils/presentation-font-manifest.js)).
  A marca pode ter fonte própria enviada pela pessoa.
- `jszip` já é dependência do projeto (`package.json`).

## O que a pesquisa do `pptxgenjs` mostrou (context7, `/gitbrent/pptxgenjs`)

- Versão atual 4.0.1, licença MIT, roda no navegador, depende de `jszip`
  (consulta ao registro npm em 01/12).
- Texto: caixa com posição e tamanho em polegadas, fonte por **nome**
  (`fontFace`), tamanho, cor, negrito, espaçamento entre letras
  (`charSpacing`), entrelinha exata (`lineSpacing`), margem zero, trechos com
  cor e peso diferentes na mesma caixa.
- **Fonte não é embutida.** A biblioteca só grava o nome da fonte. (Existe um
  projeto separado, `pptx-embed-fonts`; não avaliado.)
- **Ajuste automático não vale ao abrir.** `fit: 'shrink'` só passa a agir
  depois que a pessoa edita o texto ou redimensiona a caixa; a documentação
  diz que a biblioteca não consegue disparar esse cálculo.
- **Preenchimento só em cor sólida.** O gerador de cor só escreve
  `solidFill`; não há degradê.
- Imagem por `data:` em base64; tabela nativa com fonte, cor, preenchimento e
  borda por célula; notas do apresentador (`addNotes`); tamanho de slide
  personalizado (`defineLayout`); saída em `blob`.
- Gráfico nativo de barras, linha e rosca, com cores por série
  (`chartColors`), valor visível (`showValue`) e formato numérico do rótulo
  (`dataLabelFormatCode`). O rótulo é um número formatado pelo PowerPoint.
- **Não confirmado:** não rodei a biblioteca neste repositório. Tamanho que
  ela acrescenta ao pacote do editor, comportamento da versão 4 com o Vite e
  rótulo de valor com texto livre por ponto ficam para a primeira tarefa do
  plano.

## Decisão pendente do João

Como equilibrar "igual ao Moont" e "editável":

- **A. Híbrido.** Cada slide vira uma imagem de fundo (cor, foto, arte,
  adornos, tudo o que é desenho) e, por cima, objetos nativos: título, apoio,
  rótulo, textos dos quadros, tabela, gráfico e notas. O slide abre parecido
  com o PDF e o texto e os dados são editáveis. **Recomendada; este desenho
  está escrito com ela.**
- B. Tudo nativo. Cada forma, foto e adorno vira objeto do PowerPoint. Mais
  editável, mas o resultado fica visivelmente diferente do Moont (sem degradê,
  vidro, recortes) e o esforço é várias vezes maior, família por família.
- C. Só imagem. Um PPTX com uma foto por slide mais as notas. Sai em um dia,
  mas não é editável; é o PDF com outra extensão.

## Abordagens consideradas

| | Como funciona | Trade-off | Decisão |
| --- | --- | --- | --- |
| 1. Híbrido medido no desenho | Fotografa o slide sem os textos e sem tabela/gráfico; mede no desenho a posição, a fonte, o tamanho e a cor de cada texto; recria esses textos como caixas nativas no mesmo lugar | Vale para as 10 famílias, o Livre e decks antigos sem escrever um conversor por família; o que não for texto fica na imagem | **Escolhida** |
| 2. Conversor a partir do documento salvo | Lê zonas em porcentagem e blocos do projeto e monta o PPTX sem desenhar | Não precisa de tela, mas teria de repetir toda a lógica de composição e de ajuste de letra do `SlideCardInner`; qualquer diferença vira slide errado | Descartada |
| 3. Tudo nativo | Opção B acima | Fidelidade baixa e custo alto | Descartada neste ciclo |

## Objetivos

1. **Opção no menu Baixar** (só em apresentação): **PowerPoint (.pptx)**, com
   o apoio "Texto e dados editáveis. O visual de fundo vai como imagem."
2. **Um slide do PPTX por slide do projeto**, em 16:9 (13,333 × 7,5
   polegadas), na ordem.
3. **Fundo como imagem.** O slide é fotografado com os textos nativos
   escondidos (o espaço deles é mantido) e com tabela e gráfico escondidos por
   inteiro. Página com foto vai em JPEG, sem foto em PNG, pela mesma regra do
   PDF ([useExport.js:49](../../../src/hooks/useExport.js)).
4. **Texto nativo, medido no desenho.** Para título, apoio, corpo, rótulo
   acima do título e cada texto de quadro (métricas, passos, ícones, citação,
   número grande): caixa na posição e no tamanho medidos, com a fonte (nome da
   primeira família), o tamanho final depois do ajuste automático, cor, peso,
   itálico, alinhamento, entrelinha e espaçamento entre letras lidos do
   desenho. Maiúsculas aplicadas por estilo viram texto em maiúsculas. Trechos
   em destaque (negrito na cor de destaque) viram trechos com cor e peso
   próprios dentro da mesma caixa.
5. **Tabela nativa.** O quadro `comparison` vira tabela do PowerPoint, na área
   medida, com as cores, fios e fontes da família aproximados (cor sólida).
6. **Gráfico nativo** (depende da frente 2). Tabela com `chart` vira gráfico
   do PowerPoint de barras, linha ou rosca, com os mesmos valores, as cores das
   séries e os dados editáveis em "Editar dados". Séries de unidades
   diferentes viram um gráfico por série, como na tela.
7. **Notas do apresentador** de cada slide (`slide.caption`).
8. **Nada some.** O que não tiver marcação de texto nativo fica na imagem de
   fundo. Se a montagem nativa de um slide falhar, aquele slide sai como imagem
   inteira e o aviso final diz quais.
9. **Aviso depois de baixar**, com o que a pessoa precisa saber: as fontes
   usadas no deck e que, sem elas instaladas, o PowerPoint troca a fonte e o
   texto pode mudar de linha; e os slides que saíram só como imagem, se houver.
10. **Mesmo caminho de entrega** dos outros arquivos (nome do projeto,
    cancelar, celular) ([useExport.js:365](../../../src/hooks/useExport.js)).

## O que o PPTX não vai reproduzir

Lista para a pessoa e para o suporte. Vale para o primeiro ciclo.

| Item | O que acontece no PPTX | Por quê |
| --- | --- | --- |
| **Fontes** | O arquivo cita a fonte pelo nome. Sem ela instalada, o programa troca por outra e o texto pode quebrar em outro ponto. Fonte própria da marca (enviada no kit) nunca estará na máquina de quem recebe | A biblioteca não embute fonte |
| **Ajuste automático da letra** | O texto abre no tamanho medido no Moont. Se a fonte for trocada e o texto não couber, ele passa da caixa até a pessoa editar | `fit` só age depois de uma edição |
| **Arte de fundo, degradês, véus, vidro e desfoque** | Vão dentro da imagem de fundo; não dá para mover nem recolorir | Só preenchimento sólido; efeitos de CSS não existem no formato |
| **Recortes e enquadramento da foto** | A foto vai já recortada, dentro da imagem de fundo. Trocar a foto exige exportar de novo pelo Moont | Máscaras e o zoom do Moont não têm equivalente simples |
| **Adornos das famílias** (fios, blocos de cor, numerais decorativos, rótulos como "FIG.") | Imagem de fundo | São desenho, não conteúdo |
| **Logo** | Imagem de fundo | Mantém tom e recorte aplicados no Moont |
| **Selo dos ícones, marcadores "01, 02", painéis dos quadros** | Imagem de fundo; os textos por cima são editáveis | Idem |
| **Tabela** | Tabela nativa com estilo aproximado: sem cantos arredondados, sem sombra deslocada, zebra em cor sólida | Limites do formato de tabela |
| **Gráfico** | Gráfico do PowerPoint, com o desenho dele. O rótulo de valor é o número formatado pelo PowerPoint e pode diferir da grafia da célula ("R$ 1,2 mi" pode aparecer como "1.200.000") | Rótulo nativo é numérico |
| **Botões e faixas** (CTA, cabeçalho, rodapé, número da página) | Imagem de fundo | Fora do primeiro ciclo |
| **Vídeo** | O slide com vídeo leva a imagem de prévia | Como no PDF |
| **Keynote e Google Slides** | Abrem o arquivo, com diferenças próprias de cada um na importação | Não medido; conferência manual |

## Não objetivos

- Carrossel, Stories e formato quadrado.
- Importar PPTX.
- Embutir fontes no arquivo (avaliar `pptx-embed-fonts` em outro ciclo).
- Foto, logo e adornos como objetos separados; mestre de slides e temas do
  PowerPoint; animações e transições.
- Exportar pelo servidor ou pelo MCP.
- Mudar preço ou texto de plano. O PPTX fica disponível para quem já pode
  baixar o PDF. **Não confirmado:** não li como o menu Baixar é limitado por
  plano; conferir antes de publicar.

## Antiobjetivos

- Slide com texto faltando, duplicado (na imagem e na caixa) ou em outro slide.
- Arquivo que o PowerPoint pede para "reparar" ao abrir.
- Mudar qualquer coisa no PDF, no PNG ou no ZIP de hoje.
- Travar a aba em deck longo: a exportação continua cancelável e libera a
  memória de cada slide, como o PDF.

## O que pode quebrar em projetos já salvos

- Nada muda no documento: a exportação só lê.
- Decks antigos (direção de arte anterior) usam o mesmo caminho; o que neles
  não tiver marcação sai na imagem de fundo. Pior caso: slide menos editável,
  nunca slide errado.
- As marcações novas no desenho são atributos sem efeito visual. O PDF e o PNG
  são conferidos por teste para garantir que continuam idênticos.
- O pacote do editor cresce com a biblioteca nova, porque os exportadores
  entram junto com o editor. Quanto cresce é medido na primeira tarefa; se
  passar de um teto combinado no plano, a decisão volta para o João.

## Custo em chamadas de IA

Nenhuma. É tudo no navegador.

## Restrições

- Dependência nova: `pptxgenjs` (MIT). É a única.
- Medidas: o slide tem 1920 px de largura na cópia de exportação e 13,333
  polegadas no PPTX. 1 px = 0,5 pt de fonte.
- A cópia de exportação precisa estar pronta (fontes e imagens carregadas)
  antes de medir, pelo mesmo `waitForRender` do PDF
  ([useExport.js:369](../../../src/hooks/useExport.js)).
- Teto de área de canvas do iPhone e escala menor em aparelho com pouca
  memória continuam valendo
  ([useExport.js:66](../../../src/hooks/useExport.js) e 79).

## Como provar que funciona

- **Unitário:** conversão de medidas (px para polegada e ponto); leitura de
  estilo para opções de texto (cor, peso, alinhamento, entrelinha, maiúsculas,
  trechos em destaque); montagem da tabela e do gráfico a partir do bloco;
  queda para imagem inteira quando a montagem falha.
- **Arquivo (e2e, `/api` simulado):** baixar o PPTX de um deck de 10 slides
  com tabela, métricas, passos, ícones, citação, número grande e os três
  gráficos. Abrir o arquivo no teste (é um ZIP de XML) e conferir: 10 slides;
  em cada um, os textos do projeto presentes uma vez; notas iguais a
  `slide.caption`; uma tabela e três gráficos nos slides certos; posição da
  caixa do título dentro de 1% da posição medida na tela.
- **Não regressão:** PDF e PNG do mesmo deck, antes e depois, iguais (os
  testes de exportação existentes).
- **Conferência visual automática:** converter o PPTX em PDF com o LibreOffice
  da máquina (`soffice --headless --convert-to pdf`) e pôr lado a lado com o
  PDF do Moont, slide a slide, em tamanho real. Serve para pegar texto fora do
  lugar e sobreposição; não substitui o PowerPoint.
- **No ambiente real (pelo João):** abrir o mesmo arquivo no PowerPoint, no
  Keynote e no Google Slides, com e sem as fontes instaladas, e editar um
  título, uma célula e um gráfico. Esta máquina só tem o LibreOffice; sem essa
  conferência a frente não é dada como pronta.
- **Celular:** baixar pelo Safari do Simulador iOS (onde os defeitos de
  exportação do iPhone se reproduzem) e conferir que o arquivo chega inteiro.

## Fica para quem constrói

- Como marcar no desenho os textos que hoje não têm marcação (rótulo acima do
  título, corpo), sem mudar o visual.
- A aproximação do estilo da tabela por família.
- O formato numérico do rótulo do gráfico a partir da unidade lida na frente 2.
- O texto exato do aviso pós-exportação.
