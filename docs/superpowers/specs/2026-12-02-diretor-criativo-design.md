# Diretor criativo das imagens da apresentação — desenho

Data: 02/12/2026 · Projeto: Moont (apresentações) · Situação: abordagem B aprovada pelo João em 02/12/2026

## Intenção

As imagens de uma apresentação precisam contar histórias diferentes: pessoas
diferentes, situações diferentes, lugares e objetos diferentes. Hoje saem
parecidas. No ZEUS 5 (15 slides, projeto `4yzqli1`) a mesma mulher aparece em
9 slides, quase sempre na mesma pose de notebook.

Um passo novo, o **diretor criativo**, roda depois do roteiro e antes da
redação. Ele cria um elenco e reescreve a cena de cada slide com foto: quem
está na cena, o que está fazendo, onde, com que objeto central e com que
enquadramento. O código confere a variedade e pede um reparo quando falta.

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

1. **Passo separado (abordagem B).** Uma chamada de IA dedicada, depois do
   roteiro validado e antes da redação. O roteiro continua decidindo
   narrativa, mensagem e design; o diretor decide só a cena.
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

- tese, público e idioma do deck; para cada slide: posição, etapa narrativa,
  pergunta, mensagem-chave, se tem foto (`design.photo !== 'none'`) e a cena
  atual (como ponto de partida, não como regra);
- da leitura da referência: `direction.variables`, `direction.invariants`,
  `direction.restrictions` e a descrição da pessoa da referência
  (`evidence.subjects`), marcada como **identidade a não repetir**;
- marca, tom e instruções da pessoa (as mesmas do roteiro).

## O que o diretor devolve (JSON)

```json
{
  "cast": [
    { "id": "c1", "role": "dona de padaria", "age": "60s",
      "look": "bald, thick grey beard, round tortoiseshell glasses",
      "wardrobe": "flour-dusted white apron over navy t-shirt" }
  ],
  "scenes": [
    { "index": 3, "cast": ["c1"], "subject": "...", "wardrobe": "...",
      "action": "...", "expression": "...", "setting": "...",
      "keyElement": "...", "light": "...", "graphics": "...", "shot": "..." }
  ]
}
```

- `cast`: 4 a 6 personagens. Idades, aparências, profissões e roupas
  diferentes entre si e diferentes da pessoa da referência.
- `scenes`: uma por slide com foto, na ordem do roteiro. `cast` pode ser `[]`
  (cena só de objeto, mãos, lugar ou metáfora visual).
- Campos de cena em inglês (o gerador de imagem recebe inglês, como hoje);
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

Comparação de palavras: mesmo critério de `sceneWords` do roteiro (minúsculas,
sem acento, sem palavras vazias). Mesa/notebook: lista fechada de termos em
inglês e português (`desk`, `laptop`, `notebook`, `computer`, `monitor`,
`workstation`, `escrivaninha`, `computador`).

Se houver problema, **um** reparo: o diretor recebe a própria resposta e a
lista de problemas (código + slide), e devolve a resposta inteira corrigida.
Fica a resposta com menos problemas. Se a melhor ainda tiver problemas, ela é
usada quando tiver menos problemas que as cenas originais do roteiro medidas
pelas mesmas regras; senão, ficam as cenas do roteiro.

## Como a cena entra no projeto

- `plan.slides[i].scene` recebe os campos do diretor. O `subject` passa a
  carregar a descrição do personagem ("Rosa, bakery owner in her 60s, bald,
  thick grey beard, round tortoiseshell glasses, ..."), então
  `presentationSceneQuery`, `presentationSceneBrief` e as variações entre
  slides funcionam sem mudança. `keyElement` entra no fim de `action`
  ("...; key element: <keyElement>") para o gerador tratar como parte da cena.
  A cena recebe `director: true` (marca para o estágio de imagem).
- `plan.cast` guarda o elenco; `plan.creativeDirection` guarda o diagnóstico
  `{ status: 'applied' | 'kept_plan' | 'failed', attempts, issuesBefore,
  issuesAfter, reason? }`. Vai para o projeto junto com o roteiro, como
  `presentationPlan`.
- Roteiro editável: o diretor roda na etapa "Escrever" (o roteiro aprovado
  passa pelo mesmo caminho). Não roda de novo se o roteiro já tiver
  `creativeDirection` aplicado.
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

## Não objetivos

- Carrossel e Livre social (ficam para depois, mesmo desenho).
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
- Teste de integração: geração planejada com IA simulada chama o diretor uma
  vez entre roteiro e redação; falha do diretor mantém as cenas.
- Teste real (com OK de créditos do João): ZEUS de novo, 15 slides, contar
  personagens repetidos, cenas de mesa e elementos copiados da referência.
