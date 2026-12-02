# Moont UI — componentes

Paleta = tokens atuais da Moont (`src/styles/global-style.js`), sem mudança.
Muda: tipografia, escala, raios, sombras e acabamento.
Projeto não usa Tailwind: os tokens viram propriedades `--mds-*` (tokens.css, gerado por `node replica/design/build-tokens.mjs`)
e classes `.mds-*` em `src/design-system/primitives.css`, escopadas em `.mds`.
Página de conferência: `npx vite` → `/design-system.html` (não entra no build).

Tipografia: interface Manrope (11–18px, peso 500/600/700); títulos Bricolage Grotesque 600 (22–64px, −0,02 a −0,04em).
Contraste: 28 pares, 0 falhas AA (`python3 replica/design/contrast.py replica/design/tokens.json`).

```
Button
  variants  primary, secondary, ghost, danger, aurora
  sizes     sm 32px, md 40px, lg 48px; block
  states    default, hover, active (desce 1px), focus-visible (anel 2px focus), disabled (45%), loading (aria-busy, rótulo some e fica para leitor)
  tokens    bg accent / on-accent, raio md (sm no pequeno), base/600
  a11y      <button type=button>, foco visível, loading mantém o texto no DOM
  substitui botões em gradiente roxo e as pílulas de borda grossa do editor

IconButton
  variants  padrão (pílula com fio), plain, accent (enviar)
  sizes     sm 32, md 40
  a11y      aria-label + title obrigatórios

SplitButton (Usar ▾)
  partes    ação + menu; menu com aria-haspopup=menu e rótulo próprio

Segmented
  uso       Carrossel/Apresentação, Rápido/Controle total, Comunidade/Meus projetos
  states    ativo elevado (surface-raised + sombra), hover, foco
  a11y      role=radiogroup, setas mudam a opção, só o ativo no Tab

PillSelect
  variants  pílula (barra de opções), field (dentro de formulário)
  a11y      <select> nativo por cima: teclado e leitor de tela do sistema

TextField / Textarea / Search
  states    default, hover, focus (borda focus + halo 3px), invalid (borda danger + mensagem ligada por aria-describedby), disabled
  tokens    border-input 1px (3,4:1+), raio md, altura 40

Composer (briefing)
  partes    rótulo, área de texto sem borda, barra: anexar, créditos, atalho, enviar
  states    focus-within acende a moldura inteira

Checkbox / Switch / Slider
  Checkbox  18px, raio 5, marcado = accent; texto + dica
  Switch    role=switch + aria-checked; trilho 36×20
  Slider    trilho 4px preenchido até o valor, polegar 18px, valor em etiqueta tabular

ChoiceCards
  uso       onboarding (papel), formato
  a11y      role=radiogroup; ativo = borda accent + fundo accent-soft

Chip / Badge
  Chip      filtro, aria-pressed; ativo preenchido
  Badge     neutral, accent, aurora, live (ponto verde)

Card / TemplateCard / ActionCard
  Card      surface, fio border, raio lg, sombra card
  Template  miniatura 16:9, título + curtidas, autor + Ver + Usar▾; hover sobe 2px
  Action    arte 72×56 + título + apoio

Tabs
  a11y      role=tablist/tab, aria-selected; indicador 2px accent embaixo

GuidePopover (guia rápido)
  partes    ícone, rótulo + passo "2 de 6", título, texto, pontos de progresso, Voltar/Próximo
  a11y      role=dialog com rótulo; Fechar com aria-label

Menu / Dialog / Toast / EmptyState / Toolbar / Rail / Panel
  Menu      raio md, itens 36px, separador, item de perigo
  Dialog    raio xl, rodapé em surface com ações à direita
  Toast     role=status, ícone de sucesso, ação opcional
  Empty     borda tracejada, ícone em accent-soft, uma ação
  Toolbar   pílula com separadores (status, desfazer/refazer)
  Rail      84px, item ativo elevado com ícone em accent-text
  Panel     300px, seções separadas por fio, rodapé com ação principal

Movimento: 120/180/280ms, cubic-bezier(.2,.8,.2,1); prefers-reduced-motion zera tudo.
```

## O que ainda não está no app

Nada disso foi aplicado às telas. Próximo passo (replica-build): trocar a fonte da interface e
reestilizar os componentes compartilhados (`src/components/ui/primitives.jsx`, `global-style.js`),
mantendo nomes e cores atuais. As fontes dos cards e slides não mudam: os overlays usam `--font-ui`,
o conteúdo do card usa as fontes escolhidas pelo usuário.
