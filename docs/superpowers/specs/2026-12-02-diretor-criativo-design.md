# Diretor criativo das imagens da apresentação — desenho

Data: 02/12/2026 · Projeto: Moont (apresentações) · Situação: abordagem B aprovada pelo João em 02/12/2026

> **Revisão de 02/12 (decisão do João em 02/12: ideia central do deck + ideia
> do texto de cada página; o diretor roda depois da redação).** O diretor
> mapeia a ideia central do deck para não fugir do tema e, em cada página,
> lê o texto final e cria a ilustração com a ideia central daquele texto. Por
> isso roda depois da redação e da revisão, antes das imagens. As seções
> abaixo já estão atualizadas.

## Intenção

As imagens de uma apresentação precisam contar histórias diferentes: pessoas
diferentes, situações diferentes, lugares e objetos diferentes. Hoje saem
parecidas. No ZEUS 5 (15 slides, projeto `4yzqli1`) a mesma mulher aparece em
9 slides, quase sempre na mesma pose de notebook.

Um passo novo, o **diretor criativo**, roda depois da redação e da revisão
(texto final das páginas) e antes das imagens. Ele escreve a ideia central do
deck, lê o texto de cada página com foto, escreve a ideia daquela página e a
metáfora visual, cria um elenco e reescreve a cena: quem está na cena, o que
está fazendo, onde, com que objeto central e com que enquadramento. O código confere a variedade e pede um reparo quando falta.

## Diagnóstico (medido)

1. **Cenas genéricas no roteiro.** O roteiro grava `scene.subject` como
   "Person hesitating with hand hovering over phone", "Person organizing files
   on laptop"... Seis de quinze cenas eram pessoa + mesa + notebook. Sem
   personagem escrito, o gerador preenche "person" com a pessoa da foto de
   referência.
2. **Foto de referência anexada em toda imagem.** Teste real de 02/12 (8
   créditos, 4 cenas com personagens escritos, com e sem a foto do kit
   anexada; capturas em `.superpowers/sdd/diretor-criativo/ab/`):
   - com personagem escrito, a mulher da referência **não** foi copiada em
     nenhuma das 8 imagens;
   - com a foto anexada, o gerador copia o **kit de composição** da
     referência: raio amarelo, retícula de pontos, seta subindo, pose de
     "celular erguido + dedo apontando". Esses elementos voltaram em 3 a 4 das
     4 cenas. É isso que deixa as páginas do deck iguais;
   - sem a foto, só com a síntese escrita da referência (paleta com hex,
     colagem, contornos brancos), o visual ficou fiel em 4 de 4 e os
     grafismos variaram.

A regra atual `auditPresentationPlanScenes` (sujeito + enquadramento iguais em
no máximo 2 posições) não pega o problema: os sujeitos variam nas palavras
("Person hesitating...", "Person organizing...") e a pessoa gerada é a mesma.

## Decisões

1. **Passo separado (abordagem B).** Uma chamada de IA dedicada, depois da
   redação e da revisão e antes das imagens (decisão do João em 02/12; a
   versão anterior rodava entre roteiro e redação). O roteiro continua
   decidindo narrativa, mensagem e design; a redação, o texto; o diretor
   decide só a cena. A cena do roteiro serve de rascunho.
4. **Ideia central e ideia da página (decisão do João em 02/12).** O diretor
   escreve primeiro `centralIdea` (a ideia central do deck); cada `pageIdea`
   sai do texto da página, e a cena ilustra a `pageIdea` sem sair da
   `centralIdea`, com elementos do tema do deck (nada genérico que serviria
   para qualquer apresentação).
5. **Só no Livre de apresentação (escolha conservadora da implementação).**
   O diretor roda quando a geração é do Livre de apresentação
   (`freeDesign`, roteiro v2/v3). Estilos fixos de apresentação ficam como
   estão. Desde 03/12 o carrossel e o Livre social também têm diretor (seção
   "Carrossel" abaixo).
2. **Sem a foto anexada quando o estilo está escrito.** No Livre de
   apresentação, quando a leitura da referência está gravada
   (`referenceVisualAnalysis` com síntese) e o slide tem cena do diretor, a
   imagem é gerada sem anexar a foto de estilo do kit. O estilo vai em texto:
   síntese + paleta, acabamento e grafismos da leitura. Referências do próprio
   card (@rótulo, produto) continuam anexadas como hoje. Sem leitura gravada,
   nada muda: a foto continua anexada.
   *Isto muda a regra da spec 1.1 (25/11: "a referência do kit vai em toda
   imagem"), com base no teste de 02/12.*
3. **Falha não para a geração.** Se o diretor falhar ou não melhorar a
   variedade, a geração segue com as cenas do roteiro, e o motivo fica no
   diagnóstico do projeto.

## O que o diretor recebe

- do deck: tese, objetivo e público do roteiro, pedido e marca (brief),
  idioma e instruções da pessoa;
- para cada página com foto (`design.photo !== 'none'`, cena no roteiro e
  `imageQuery` não vazia no texto escrito): posição, etapa narrativa,
  pergunta e mensagem-chave do roteiro, **título, apoio, corpo e resumo dos
  blocos** (só texto, curto) e a cena atual (como rascunho, não como regra);
- da leitura da referência: `direction.variables`, `direction.invariants`,
  `direction.restrictions` e a descrição da pessoa da referência
  (`evidence.subjects`), marcada como **identidade a não repetir**;

## O que o diretor devolve (JSON)

```json
{
  "centralIdea": "O ZEUS devolve tempo ao dono do pequeno negócio.",
  "cast": [
    { "id": "c1", "role": "dona de padaria", "age": "60s",
      "look": "bald, thick grey beard, round tortoiseshell glasses",
      "wardrobe": "flour-dusted white apron over navy t-shirt" }
  ],
  "scenes": [
    { "index": 3, "pageIdea": "...", "visualMetaphor": "...",
      "cast": ["c1"], "subject": "...", "wardrobe": "...",
      "action": "...", "expression": "...", "setting": "...",
      "keyElement": "...", "light": "...", "graphics": "...", "shot": "..." }
  ]
}
```

- `centralIdea`: uma frase com a ideia central do deck, escrita primeiro.
- `pageIdea`: uma frase com a ideia central do texto da página;
  `visualMetaphor`: como a cena mostra essa ideia.
- `cast`: 4 a 6 personagens. Idades, aparências, profissões e roupas
  diferentes entre si e diferentes da pessoa da referência.
- `scenes`: uma por slide com foto, na ordem do roteiro. `cast` pode ser `[]`
  (cena só de objeto, mãos, lugar ou metáfora visual).
- Campos de cena em inglês (o gerador de imagem recebe inglês, como hoje),
  inclusive `visualMetaphor`; `centralIdea` e `pageIdea` no idioma do deck;
  textos curtos, sem letreiro, logo ou número dentro da imagem.

## Regras que o código confere

| Regra | Limite |
| --- | --- |
| Mesmo personagem | no máximo 3 slides (decks até 8 slides com foto: 2) |
| Cena de mesa/notebook/computador | no máximo 2 no deck |
| Mesmo enquadramento (`shot`) | no máximo 1/3 dos slides com foto |
| Mesmo lugar (`setting`) | no máximo 2 slides |
| Cena sem pessoa (objeto, mãos, lugar) | pelo menos 1 a cada 4 slides com foto |
| Sujeito genérico ("person", "pessoa", "people", "someone") sem personagem do elenco | 0 |
| Traços da pessoa da referência no elenco | 0 (palavras de `evidence.subjects` que descrevem cabelo, roupa e acessórios) |
| Índices | um por slide com foto, sem sobra nem falta |
| Ideia central (`centralIdea`) | obrigatória (`central_idea_missing`) |
| Ideia da página e metáfora (`pageIdea`, `visualMetaphor`) | obrigatórias em toda cena (`page_idea_missing`) |

Comparação de palavras: mesmo critério de `sceneWords` do roteiro (minúsculas,
sem acento, sem palavras vazias). Mesa/notebook: lista fechada de termos em
inglês e português (`desk`, `laptop`, `notebook`, `computer`, `monitor`,
`workstation`, `desktop`, `screen`, `escrivaninha`, `computador`, `mesa`,
`tela`, `home office`).

Revisão de 02/12 (ensaio real no glm-4.7, ZEUS 5): os campos de cena vieram em
português mesmo com o pedido em inglês, e 8 de 10 cenas citavam mesa ou
monitor. Por isso: listas bilíngues; enquadramento comparado pelo tipo
(`close`, `medium`, `wide`, `overhead`, `low`, `over_shoulder`...), o
primeiro que aparece no texto ("Medium shot, frontal" e "Medium shot,
levemente baixo" são o mesmo); pessoa sem personagem do elenco ("homem",
"woman", "pessoa"...) é `generic_subject` e não conta como cena sem pessoa;
traços da referência conferidos só em `look`/`wardrobe` do elenco e
`wardrobe` da cena (nunca na ação: "watching" é verbo). O reparo lista as
cenas de mesa com o termo achado. Falha de acesso (sessão, assinatura, cota,
limite) no diretor não pede a segunda chamada.

Se houver problema, **um** reparo: o diretor recebe a própria resposta e a
lista de problemas (código + slide), e devolve a resposta inteira corrigida.
Fica a resposta com menos problemas. Se a melhor ainda tiver problemas, ela é
usada quando tiver menos problemas que as cenas originais do roteiro medidas
pelas mesmas regras; senão, ficam as cenas do roteiro. As cenas do roteiro
não têm ideia central nem ideia da página: essas duas regras não contam do
lado do roteiro.

## Como a cena entra no projeto

- `plan.slides[i].scene` recebe os campos do diretor. O `subject` passa a
  carregar a descrição do personagem ("Rosa, bakery owner in her 60s, bald,
  thick grey beard, round tortoiseshell glasses, ..."), então
  `presentationSceneQuery`, `presentationSceneBrief` e as variações entre
  slides funcionam sem mudança. `keyElement` e `visualMetaphor` entram no fim
  de `action` ("...; key element: <keyElement>; visual metaphor: <...>") para
  o gerador tratar como parte da cena. A cena recebe `director: true` (marca
  para o estágio de imagem), `cast`, `pageIdea` e `visualMetaphor`
  (`pageIdea` não vai ao gerador).
- Os slides escritos recebem a mesma cena nos campos que a imagem usa:
  `slide.presentationPlan.scene` e `slide.imageQuery` (montada da cena, como
  na redação). Página escrita sem imagem continua sem imagem.
- `plan.cast` guarda o elenco; `plan.creativeDirection` guarda o diagnóstico
  `{ status: 'applied' | 'kept_plan' | 'failed', attempts, issuesBefore,
  issuesAfter, reason?, centralIdea }`. Vai para o projeto junto com o
  roteiro, como `presentationPlan`, e também em
  `presentationQuality.creativeDirection`.
- Rascunho incompleto (redação interrompida): o diretor dirige só as páginas
  escritas. Interrupção por acesso (sessão, assinatura, cota, limite) não
  gasta outra chamada: fica `failed` com o motivo.
- Roteiro editável: o diretor roda na etapa "Escrever", depois da redação
  (o roteiro aprovado passa pelo mesmo caminho). Cada escrita nova roda o
  diretor sobre o texto novo; o que não o chama de novo é o projeto pronto
  (refazer imagens usa a cena gravada).
- Refazer a imagem de um slide depois de pronto usa a cena gravada; não chama
  o diretor.

## Estágio de imagem

Nas três chamadas de imagem de apresentação (geração, refazer uma imagem,
imagens do modelo), uma função única decide os anexos de estilo:

- slide Livre de apresentação, com cena do diretor (`scene.director === true`)
  e leitura gravada com síntese → anexos de estilo do kit = `[]`;
- todo o resto → como hoje.

Quando os anexos de estilo saem, `referenceDirection` do pedido dirigido
passa a levar, além da síntese, a paleta (`evidence.palette`), o acabamento
(`evidence.finish`) e os grafismos (`evidence.graphics`) da leitura, para o
estilo não depender da foto.

## Custo

Uma chamada de texto a mais por apresentação (duas com reparo), no modelo de
texto da apresentação. Nenhuma imagem a mais.

## Carrossel (03/12)

Pedido de 03/12: o mesmo diretor no carrossel (`productKind !== 'apresentacao'`),
nos estilos fixos e no Livre social. O roteiro do carrossel (`carousel_plan`)
não tem cena: a cena sai da redação (`slide.scene` no Livre social,
`imageQuery` nos estilos fixos). Por isso o diretor do carrossel trabalha sobre
os cards escritos.

- **Entrada comum.** O módulo ganhou uma entrada de cards a dirigir na forma
  das páginas da apresentação (`carouselDirectorCards`): index, papel do card,
  ideia aprovada, título, apoio, corpo, quadro e a cena atual como rascunho.
  Auditoria, reparo, escolha da melhor resposta e montagem da cena dirigida são
  as mesmas funções da apresentação (núcleo `directWithRepair`). Pedido,
  contrato e resultado da apresentação não mudaram (mesma saída, byte a byte,
  no ensaio com o ZEUS 5 e os testes do diretor da apresentação).
- **Quando.** Geração nova de carrossel com "Gerar texto e imagens" e geração de
  imagem disponível; depois da redação e da revisão social (ou da conferência
  literal do roteiro próprio), antes das imagens. Refazer o carrossel e "Criar
  o texto primeiro" não chamam o diretor (escolha conservadora). Sem card com
  imagem (quantidade de imagens), nenhuma chamada.
- **Só cards com imagem.** Respeita a quantidade de imagens: card cortado não
  ganha cena. Card cujo pedido cita `@rótulo` fica como está.
- **Elenco.** As regras da apresentação valem (personagem escrito, cena sem
  elenco fica sem pessoa, sem id do elenco no texto da cena, traços da pessoa
  da referência proibidos). No carrossel o mesmo personagem pode seguir de
  card para card quando o carrossel acompanha alguém (sem teto por
  personagem); elenco de 0 a 5. Sujeitos da ficha visual (fatos do material)
  entram pelo id, sem virar elenco.
- **Texto intocado.** O diretor só reescreve o pedido de imagem. No "Já tenho
  o roteiro" o texto da pessoa continua literal.
- **Formato de cada estilo.** Livre social: a cena dirigida vai a `scene`,
  `socialPlan.scene` e `imageQuery` (montada da cena), com luz e grafismos do
  card mantidos. Estilos fixos: `imageQuery` curta (até 280 caracteres, como na
  redação), sem luz nem grafismos (o estilo fixo decide o visual).
- **Foto de estilo.** No Livre social com cena dirigida e leitura da
  referência gravada, a foto de estilo do kit não vai anexada; o estilo vai
  escrito, como no Livre de apresentação. Estilos fixos não têm leitura
  gravada: anexos como antes.
- **Falha e custo.** Falha não para a geração (pedidos de antes, motivo em
  `doc.carouselCreativeDirection`); cancelamento propaga. Uma chamada de texto
  a mais por geração com imagens (duas com reparo), 1 pedido na cota cada.

## Não objetivos

- Estilos fixos de apresentação.
- Pessoa recorrente de propósito (personagem-guia do deck): fora deste ciclo.
- Mudar a narrativa, a mensagem ou o design do slide.
- Editar elenco ou cena na tela de revisão do roteiro.

## Antiobjetivos

- Travar ou atrasar a geração quando o diretor falha.
- Gastar crédito de imagem a mais.
- Tirar a foto anexada de quem não tem leitura de referência gravada.
- Copiar a pessoa da referência no elenco.

## Verificação

- Testes de unidade: auditoria das regras, reparo, fusão no roteiro, escolha
  dos anexos, `referenceDirection` com paleta.
- Teste de integração: geração planejada com IA simulada segue a ordem
  roteiro → redação → revisão → diretor; o diretor recebe o texto final das
  páginas; as cenas novas chegam a `presentationPlan.scene` e `imageQuery`;
  falha do diretor mantém as cenas.
- Teste real (com OK de créditos do João): ZEUS de novo, 15 slides, contar
  personagens repetidos, cenas de mesa e elementos copiados da referência.
