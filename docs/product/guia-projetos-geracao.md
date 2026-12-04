# Guia de projetos, contexto e geração

Atualizado em 01/12/2026. Aplicável ao [Moont](https://moont.ai).

## Preparar um projeto

Na aba **Marca**, abra **Deste projeto**. Esse painel pertence ao projeto aberto na biblioteca. O brief da marca, logo acima, vale só para projetos novos.

| Campo | Para que serve |
| --- | --- |
| Nome do contexto | Identifica a direção em uso, como `MUSA — Contexto ON`. |
| Brief do projeto | Conhecimento do produto, público, fatos, voz e restrições. Aceita Markdown de até 48 mil caracteres. |
| Estilo visual | Composição, tipografia, paleta, luz e atmosfera desejadas. |
| Referências de imagem | Até quatro imagens de moodboard; enviadas aos geradores compatíveis. Na apresentação, vão em todas as imagens e guiam só o visual (meio, paleta, luz, contraste e textura): pessoas, objetos, enquadramento e composição da referência não são copiados, e cada slide pede uma cena nova, diferente das cenas planejadas para os outros slides. Referência com @rótulo e referência do próprio card não mudam. **Exceção desde 02/12/2026 (diretor criativo):** no estilo **Livre** de apresentação, quando o Moont já leu a referência e o diretor criativo escreveu a cena do slide, a foto de estilo do kit não vai anexada; o estilo vai escrito (síntese, paleta, acabamento e grafismos da leitura). No teste de 02/12, com a foto anexada o gerador copiava raio, retícula, seta e pose da referência; sem ela, o visual ficou fiel e os grafismos variaram. |
| Logo do projeto | PNG de até 2 MB; mantém a transparência e fica disponível para aplicar nos cards. |

**Contexto ON** aparece quando existe brief, estilo ou referência. Salvar só um nome ou uma logo não ativa esse aviso. Nome, logo e kit acompanham o projeto; um projeto novo começa com kit vazio.

O **material** em Add Conteúdo é a matéria-prima do post: texto-base, fontes e contexto extra. O **brief** é o conhecimento permanente daquele projeto. A **marca** contém a identidade global/perfis. O pedido atual define a tarefa, e o brief orienta sua execução.

## Gerar um carrossel

Abra **Prompt para gerar** e escreva um pedido concreto, por exemplo: “Crie 3 cards anunciando o lançamento do MUSA. Destaque a geração de imagens e termine com um convite para conhecer o studio.”

1. Escolha um **modo narrativo**. Na tela os nomes são: Explicar com autoridade, Ir a fundo, Falar da dor, Prender atenção, Contar uma história, Ensinar passo a passo, Tom jornalístico e Alto impacto (`src/utils/ui-depth-labels.js`). No fluxo de criar projeto os dois últimos aparecem como Informar com clareza e Criar alto impacto (`src/utils/create-project-flow.js`). Os nomes antigos (Editorial, Profundo, Odisseia da Dor, Viral Trends, Storytelling, Passo-a-passo, Jornalístico, Sensacionalista) continuam só como rótulo interno em `src/utils/generation-prompts.js`. **Seguir meu pedido** (Nenhum) segue o pedido e o brief sem impor uma fórmula narrativa. O **tom de voz da marca** é independente e acompanha qualquer modo quando analisado e activo.
2. Escolha **Só texto** ou **Texto e imagens**. Só texto é o padrão. Imagens exigem saldo no plano ou chave própria configurada.
3. Clique em **Gerar com contexto e referências**. A quantidade explícita no pedido é respeitada dentro do limite de 1–24 cards.
4. Revise o resultado antes de exportar. O brief orienta o modelo; não elimina a necessidade de conferir fatos e o visual.

No **Criar rápido**, a quantidade pode ficar em **Auto** ou ser definida antes da primeira geração. Auto respeita uma quantidade escrita no pedido e usa seis cards quando o pedido não informa esse número.

Depois de gerar, **Gerar imagens** abre a seleção de cards. Escolha todos ou somente os cards desejados. A lista **Cards** também oferece ações em massa para gerar imagens, autoajustar, excluir imagens e limpar textos. No card aberto, use **Excluir imagem deste card** ou **Limpar textos deste card**; o histórico permite desfazer.

**Autoajustar cards** coloca imagens em preenchimento total, centraliza o recorte e reduz blocos longos para as áreas seguras. Em Layout, a geração pode preparar zonas sugeridas sem ativar a composição. Quando o usuário ativa, move as áreas e conclui a edição, o arranjo permanece aplicado; **Remover composição** é a ação que volta ao layout padrão.

A opção de modo narrativo é salva no projeto. O rascunho do prompt permanece ao mudar a orientação/tamanho da tela, mas é limpo ao trocar de projeto e não é um arquivo salvo para reutilização após recarregar.

Os modos de interface **Criar rápido, Controle profissional e Studio** (internamente criador/diretor/studio) controlam ferramentas visíveis; não são modos narrativos nem o plano comercial «Criador».

## Diretor criativo das imagens (apresentação Livre)

Desde 02/12/2026, no estilo **Livre** de apresentação, depois que o texto fica pronto (redação e revisão) e antes das imagens, o Moont dirige as cenas. Na tela, o andamento mostra **Dirigindo as cenas**. O diretor lê o texto final de cada página com foto, escreve a **ideia central do deck** e, para cada página, a ideia daquele texto e a metáfora visual que a mostra. Ele cria um elenco de 4 a 6 personagens diferentes entre si e diferentes da pessoa da foto de referência, e reescreve a cena de cada foto: quem, fazendo o quê, onde, com que objeto e com que enquadramento.

O Moont confere a variedade: o mesmo personagem em no máximo 3 slides (2 em decks com até 8 fotos), no máximo 2 cenas de mesa ou notebook, o mesmo enquadramento em no máximo um terço das fotos, o mesmo lugar em no máximo 2 slides e pelo menos uma cena sem pessoa a cada 4 fotos. Se faltar, pede um ajuste uma vez. Se o diretor falhar ou não melhorar, as imagens seguem com as cenas do roteiro e o motivo fica no diagnóstico do projeto. Custa uma chamada de texto a mais por apresentação (duas com o ajuste) e nenhum crédito de imagem a mais. Refazer a imagem de um slide depois usa a cena gravada, sem chamar o diretor. Estilos fixos de apresentação, carrossel e Livre social não mudam.

## Revisar o roteiro antes de escrever

Vale para **apresentação** e, desde 03/12/2026, para **carrossel** (seção **No carrossel**, abaixo), no assistente de criar projeto (não vale para Criar rápido nem para o modal **Gerar de novo**).

**A escolha.** No passo 7 (Revisão) aparece **Como você quer criar?** com duas opções:

- **Gerar a apresentação completa** (a primeira opção, já marcada): roteiro, texto e imagens de uma vez, como sempre foi. O botão principal é **Criar e gerar N slides**, e a linha **Antes de gerar** mostra o tempo estimado e os créditos de imagem, como antes.
- **Revisar o roteiro antes**: o Moont organiza a sequência e para. O botão principal vira **Criar roteiro de N slides**, e a linha de custo do passo 7 diz **Agora o Moont faz só o roteiro. O texto e as imagens vêm depois que você aprovar.** Enquanto o roteiro é feito, o andamento mostra uma etapa só (**Etapa 1 de 1**).

O padrão é **Gerar a apresentação completa**: quem não mexe na escolha cria como sempre criou. **Revisar o roteiro antes** vale quando você marca. Depois, o assistente lembra a última escolha neste aparelho. A escolha não vai para a conta: em outro aparelho vale a escolha daquele aparelho (e, sem escolha gravada, o padrão).

**O que você vê.** A tela **Roteiro para revisar** mostra a **Ideia central** do deck e, para cada slide, a **Pergunta** e a **Mensagem**. Abaixo, em **O material não traz**, ficam as lacunas que o Moont encontrou no material. Os botões do fim são **Voltar às escolhas** e **Escrever a apresentação (N slides)**; o mesmo **Escrever a apresentação (N slides)** fica também no rodapé fixo, sem precisar rolar.

**Pergunta e mensagem não podem ficar vazias.** Enquanto houver um campo vazio, os dois botões **Escrever a apresentação** ficam desligados e, junto do primeiro campo vazio, aparece **Preencha a pergunta e a mensagem do slide N para escrever.**

**O que dá para editar.**

- A ideia central (até 180 caracteres).
- A pergunta (até 180) e a mensagem (até 400) de cada slide.
- A ordem dos slides do meio, com os botões de subir e descer.
- Excluir slides do meio.

**O que fica fixo.**

- A capa é sempre o primeiro slide e o fecho é sempre o último: nenhum dos dois sobe, desce ou sai.
- O mínimo é 5 slides. Com 5, o botão de excluir fica desligado e a tela avisa.
- A cena, o design de cada slide, o visual do deck e as evidências ficam como o Moont planejou. Excluir um slide leva junto a cena e o design dele.
- Não dá para adicionar slides nem trocar foto, família ou quadro de um slide nesta tela.

**O que você escreve vale como fonte.** O texto que você alterou na ideia central, nas perguntas e nas mensagens entra como uma fonte a mais, chamada **Roteiro revisado pela pessoa**. Se você escrever "faturamos R$ 2 mi", a conferência de fatos não reprova nem apaga esse número, e ele pode aparecer no texto e também em destaques e números grandes. Só vale o que você mudou: mensagens que o Moont gerou e você não tocou continuam sem valer como prova de si mesmas. A conferência das citações do material não afrouxa.

**O que custa em chamadas de IA.**

- **Criar roteiro**: a leitura da referência visual, quando o projeto tem referência, mais uma chamada de roteiro. Não escreve texto de slide nem gera imagem.
- **Escrever a apresentação**: a redação em lotes, a revisão, o diretor criativo (no Livre) e as imagens, como na geração completa. A escrita nunca monta o roteiro de novo. Os créditos de imagem e o tempo estimado usam o número de slides do roteiro que você aprovou.
- Escolher **Gerar a apresentação completa** não muda nada: o mesmo caminho e o mesmo custo de antes.

**O roteiro fica no projeto.** Ele e as suas edições são gravados no projeto e sobrevivem a recarregar a página, fechar a aba e trocar de aparelho (na conta com sincronização, a última gravação vence, como no resto do projeto). Na biblioteca, o projeto que tem roteiro esperando e ainda não tem slides aparece com o selo **Roteiro para revisar** (não é um projeto vazio: apagá-lo apaga o roteiro). Abrir esse projeto leva direto ao editor do roteiro, no passo 7, com as edições feitas. Projeto que já tem slides abre no editor de sempre e não leva o selo.

**Voltar às escolhas.** Mudar só o **tom de voz** ou a **identidade visual** mantém o roteiro e não gasta chamada de IA: o editor do roteiro reabre. Mudar o **tema** (o campo **Sobre o que vamos criar**), a **quantidade**, o **material** (conteúdo, fontes ou instruções) ou o **estilo** (Livre para um estilo fixo, ou o contrário) pede confirmação em **Fazer outro roteiro?**, com o texto **Mudar o tema, a quantidade, o material ou o estilo descarta este roteiro. O Moont fará outro.** **Fazer outro roteiro** descarta o roteiro atual e o Moont faz outro, com nova chamada de roteiro. **Manter este roteiro** deixa o roteiro como está e não aplica as escolhas novas.

Trocar o projeto para **carrossel** com o roteiro esperando pede outra confirmação, **Descartar o roteiro?**: **Trocar para carrossel descarta este roteiro.** Os botões são **Descartar e continuar** e **Manter este roteiro**.

**Se a escrita falhar.** Falha ou cancelamento antes de a apresentação ser gravada devolve o roteiro à espera, com as suas edições. Tentar de novo não refaz o roteiro. Se a escrita parar no meio, vale o comportamento de sempre: o rascunho parcial fica no projeto, e a quantidade do projeto continua sendo a do roteiro aprovado. Se você cancelar a escrita depois de alguns slides prontos, o roteiro volta a esperar e, acima dele, aparece **Abrir rascunho no editor** para ficar com o que já foi escrito.

**Coisas que valem saber.**

- **Desfazer** logo depois de escrever volta ao projeto vazio, nunca ao roteiro, e **Refazer** traz os slides de volta. Editar o roteiro não entra no histórico de desfazer.
- **Abrir rascunho no editor**, num projeto que já tem slides, abre esses slides e descarta o roteiro que estava esperando.
- Escrever uma apresentação nova num projeto que já tem slides pede a confirmação de sempre, **Substituir os cards?**.


### No carrossel

Mesma escolha no passo 7: **Gerar o carrossel completo** (a primeira opção, já marcada) ou **Revisar o roteiro antes**. A escolha é lembrada neste aparelho separada da escolha das apresentações.

- **O roteiro:** para cada card, o papel (**Capa**, **Desenvolvimento**, **Prova**, **Virada**, **Fecho**) e a **Ideia do card N**, além da **Ideia central** do carrossel e do que o material não traz. O botão principal vira **Criar roteiro de N cards**.
- **O que dá para editar:** a ideia central, a ideia de cada card (até 400 caracteres), a ordem dos cards do meio e excluir cards do meio. O papel acompanha o card quando ele muda de lugar. Fatos e números que você escrever na ideia valem como fonte do texto.
- **O que fica fixo:** capa no primeiro card e fecho no último; mínimo de 3 cards.
- **Escrever o carrossel (N cards):** o Moont escreve os cards na ordem aprovada, um por ideia, sem refazer o roteiro. Quantidade de imagens e gráfico automático continuam valendo.
- **Quando não aparece:** com **Já tenho o roteiro**, com blocos numerados por card reconhecidos no material (eles já são o roteiro) e com menos de 3 cards: o carrossel é gerado direto.
- **Custo:** o roteiro é um pedido de texto a mais; escrever custa o mesmo que gerar o carrossel completo. Mudar o tema, a quantidade, o material ou a narrativa descarta o roteiro (com aviso); tom, estilo, formato e imagens o mantêm.

## Já tenho o roteiro (apresentação)

Para quem já escreveu a apresentação e quer só a diagramação. O Moont não muda nenhuma palavra.

- **Como formatar:** no passo Conteúdo, campo Texto de apoio, um bloco por slide, cada um começando com "Slide 1", "Slide 2" e assim por diante. "Título:" na primeira linha do bloco indica o título; "Subtítulo:" e "Texto:" também valem. Os rótulos não aparecem no slide. Linhas que começam com "-", "•", "1." ou "1)" são lista.
- **Como ligar:** com os blocos reconhecidos, o passo Conteúdo mostra **Roteiro reconhecido: N slides** e o botão **Usar como roteiro**. A opção **Já tenho o roteiro** também é a primeira do passo Narrativa; marcada sem blocos no texto, o passo avisa e não continua. Sem o clique, o texto é material, como antes.
- **Quantidade:** de 2 a 24 slides, a dos blocos, travada no passo Quantidade. Texto antes do "Slide 1" é contexto do roteiro, não vira slide.
- **O que o Moont decide:** o que é título, o que é apoio, se uma lista ou números viram quadro (ícones, passos, métricas, tabela), a foto e o visual de cada página. O caminho fica no automático e não há etapas de pitch, aula ou proposta.
- **O que vai para as notas:** o texto que não cabe na página vai inteiro para as notas do apresentador. O aviso no fim cita os números desses slides. As notas não entram no PDF.
- **O que não roda neste modo:** a revisão editorial e os reparos que reescrevem texto. Se a redação trocar uma palavra duas vezes, o slide é montado em código com o texto inteiro (título e apoio, sem quadro) e o aviso sobre o material cita o slide. A pausa para revisar o roteiro também não aparece: a geração vai direto.
- No modo Livre, o rótulo acima do título e o negrito do roteiro continuam sendo do Moont.

## Já tenho o roteiro (carrossel)

O mesmo modo, no carrossel (03/12): a pessoa traz o texto de cada card e o Moont só diagrama.

- **Como formatar:** no Texto de apoio, um bloco por card: "Card 1", "Card 2"… (ou "Slide 1"), ou blocos separados por uma linha "---", ou parágrafos numerados "1.", "2."… separados por linha em branco. "Título:" indica o título.
- **Como ligar:** o passo Conteúdo oferece **Usar como roteiro**; a opção **Já tenho o roteiro** também fica no topo do passo Narrativa. Sem o clique, nada muda.
- **O que o Moont decide:** título, apoio, corpo, quadro (no Livre social), imagem e composição. Não reescreve: estilo, modo narrativo e limites não mudam palavras.
- **O que não cabe no card** vai inteiro para a **Legenda da publicação**, depois da legenda que o Moont escreveu; o aviso cita os cards. A quantidade de imagens e o gráfico automático continuam valendo.
- **Sem revisão:** a revisão do carrossel não roda. Card que a redação mudar duas vezes é montado em código com o texto inteiro (título e apoio).

## Gráficos nas apresentações

Uma tabela de números pode aparecer como gráfico de barras, linha ou rosca, desenhado pelo Moont com as próprias células da tabela.

- **Quando a IA propõe:** se a primeira coluna são categorias e as outras trazem só números da mesma natureza, em 2 a 5 linhas, a redação pode marcar o formato: barras para comparar itens, linha para evolução no tempo (3 pontos ou mais), rosca para partes de um todo (uma coluna de valores).
- **O que aparece:** os valores são o texto da célula, como está no material ("R$ 1,2 mi", "40%"). Barras e linha partem do zero. Sem eixo com marcações, sem tendência e sem total calculado. Colunas com unidades diferentes ficam em gráficos lado a lado, cada um com a sua escala e o nome da coluna.
- **Na dúvida, tabela:** célula que não é número ("a definir"), unidade misturada na mesma coluna, valor negativo ou separador ambíguo ("1.299" ao lado de "1.5") fazem o quadro mostrar a tabela inteira. Quando o valor volta a ser número, o gráfico volta. Rosca em % que não soma 100 vira barras; linha com 2 pontos vira barras.
- **Trocar o formato:** com o ponteiro ou o foco no quadro, aparece o controle **Tabela, Barras, Linha, Rosca** logo acima dele. Formato sem sustentação fica desligado, com o motivo ao passar o ponteiro. As células não mudam ao trocar.
- **Onde vale:** apresentações (estilos fixos e Livre). Carrossel e Livre social mostram a tabela. A tela, o PNG e o PDF desenham o mesmo gráfico.

## Editar por conversa (apresentação)

Na aba **Texto** do editor, a primeira seção é a **Conversa**: a pessoa pede uma mudança em uma frase e o Moont altera o texto ou o quadro do slide.

- **Onde aparece:** aba Texto, antes das fontes do card, nos modos Diretor e Studio, só em apresentação. O botão **Refinar com IA** do painel do slide (aba Narrativa) manda o pedido para a mesma conversa.
- **O que dá para pedir:** encurtar, deixar mais direto, transformar em tabela, passos ou gráfico, voltar para texto, ou qualquer pedido sobre título, rótulo, apoio, corpo, quadro e notas. Atalhos: Mais curto, Mais direto, Em tabela, Em passos, Em gráfico, Voltar para texto.
- **Sobre:** "Este slide" aplica na hora. "Deck inteiro" prepara a alteração em lotes de 6 slides e mostra a lista antes; **Aplicar tudo** grava tudo de uma vez, e um lote que falhou aparece como "não alterados".
- **O que não dá:** foto, cores, fontes, posição, criar, apagar ou reordenar slides. O Moont responde dizendo em que aba fica cada coisa.
- **Sem dado inventado:** número, nome ou citação novos que não estejam no slide, no material ou no próprio pedido fazem a alteração ser recusada inteira, com o trecho apontado.
- **Nada se perde:** quando o texto vira quadro, o que não coube no quadro vai para as notas do apresentador; o mesmo vale para o apoio que não cabe na página recomposta.
- **Slide organizado à mão:** antes de transformar em quadro, a conversa pergunta, porque a página é reorganizada.
- **Desfazer:** cada alteração é um passo próprio do histórico. O botão Desfazer da mensagem vale para a última alteração enquanto nada mais mudou depois; depois disso, use Ctrl+Z (⌘Z no Mac).
- **Custo:** uma chamada de IA por pedido em "Este slide"; no deck inteiro, uma por lote de 6. Conta na cota de texto do plano. A conversa não fica salva no projeto.

## Trocar o estilo visual

Em **Ajustes**, a troca de estilo vale para **Todos** os cards por padrão. **Este card** é a exceção: a escolha fica lembrada no projeto enquanto a aba está aberta e volta para Todos ao recarregar a página (`src/utils/style-scope-memory.js`).

## Refazer com outro tom

Depois de gerar, abra **Editar Card → Refazer com tom alternativo**.

- Selecione Analítico, Provocador, Leve, Didático, Inspirador, Acolhedor, Técnico ou Comercial. Selecionar um tom não inicia a geração.
- Escolha o escopo e confirme em **Refazer só texto** ou **Refazer texto e imagens**.
- Só texto mantém imagens, referências, tipografia, cores, composição e a ordem/quantidade de cards. O remix usa o brief e o estilo atuais do projeto.
- Com imagens, cada arte antiga só é substituída quando a nova termina. Em caso de falha, a anterior permanece.

O atalho do remix depende da última geração da sessão; trocar de projeto limpa esse atalho. Para alterar apenas um card, use **Refinar com IA** no card selecionado.

## Cancelar

Use **Cancelar geração** na barra fixa. Funciona para geração principal, imagens, refinamento, legenda, ganchos e pesquisa, mesmo ao mudar de aba. Novas etapas são interrompidas e respostas atrasadas não substituem o projeto. O que já ficou pronto é mantido.

Uma solicitação já aceita pelo provedor pode continuar sendo processada. O cancelamento não garante estorno de uma imagem já enviada.

## Aplicar uma logo já salva

1. Importe a logo PNG no contexto do projeto (ou em Marca).
2. Preferência do projeto: **Aplicar a logo nos novos cards deste projeto**. Ela já vem ligada e importar a logo a mantém ligada. Vale para os cards gerados depois; importar a logo não muda os cards que já existem.
3. Em **Marca → Logo**, use **Inserir logo em todos os cards** para os cards já existentes.
4. Por card: ocultar, reposicionar, tamanho/opacidade ou PNG só deste card.

## Salvar, transferir e exportar

O salvamento automático é local ao navegador. A biblioteca guarda cada projeto; imagens e referências usam armazenamento separado para não ocupar o limite do documento no localStorage.

- **PNG/PDF**: arquivos finais para publicação, com a logo dos cards escolhidos.
- **Tamanho do PNG**: a maior escala inteira, até 3×, que o iPhone consegue desenhar. Feed 4:5 sai 3240 × 4050, Quadrado 3240 × 3240, Stories 2160 × 3840 e Apresentação 3840 × 2160. Stories e Apresentação a 3× passariam do limite de canvas do Safari no iPhone; o mesmo tamanho vale em qualquer aparelho.
- **Backup JSON**: cópia editável do projeto com brief, estilo, referências e logos. Use a biblioteca para exportar e importar em outro navegador.
- Com assinatura activa, a biblioteca sincroniza na nuvem por conta (login / «Sync na nuvem» / logout). Noutro dispositivo, entre com o mesmo e-mail. O backup JSON continua como cópia portátil offline.

## Acesso à conta

O login permite mostrar/ocultar senha. Em **Esqueci minha senha**, solicite o link para o e-mail da conta; ele vale por 30 minutos e tem uso único. Se expirar, solicite outro. A troca de senha não transfere os projetos locais entre aparelhos.
