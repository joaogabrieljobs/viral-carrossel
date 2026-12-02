# Migração dos painéis do editor para as classes novas (02/12/2026)

Objetivo: tirar o acabamento visual escrito direto no componente (`style={{…}}`)
dos painéis do editor e usar as classes do CSS global
(`src/styles/global-style.js`). Resultado esperado: cartões, chips, rótulos,
textos de ajuda e botões com a mesma cara em todos os painéis: raio 12 em
cartões e controles, 8 em peças pequenas, pílula em chips, fonte da interface
(Manrope) em tudo, rótulos em caixa alta a 11px/700.

## Classes disponíveis

| Papel | Classe | Substitui |
|---|---|---|
| Cartão de painel | `vc-panel-card` (+ `--quiet`, `--flush`, `--accent`) | `background:'var(--bg-card)'`/`'var(--bg-pearl)'` + `border` + `borderRadius` 8–12 + padding ~12 |
| Cartão clicável | `<button className="vc-panel-card">` com `aria-pressed` ou `.is-selected` | botão grande de escolha (projeto, formato, modelo) |
| Chip / pílula | `vc-chip` (+ `aria-pressed="true"` ou `.is-active`) | `borderRadius:9999`/`99` + borda + fonte 11–12 |
| Rótulo caixa alta | `vc-caps` | `fontFamily:'var(--font-mono)'`, `fontSize:9–10`, `textTransform:'uppercase'`, `letterSpacing:'0.06em'` |
| Título pequeno | `vc-title-sm` | `fontSize:12–13, fontWeight:600, color:'var(--text-primary)'` |
| Texto de ajuda | `vc-hint` (+ `--sm` para 11px) | `fontSize:11–12, color:'var(--text-muted)', lineHeight:1.4…` |
| Aviso em caixa | `vc-note` (+ `--accent`, `--danger`) | caixa com `background:'var(--bg-pearl)'` + `border:'1px solid var(--hairline)'` + texto |
| Botão | `vc-btn vc-btn-ghost`, `vc-btn vc-btn-primary`, `vc-btn vc-btn-danger`, `vc-btn-sm` | botões montados à mão |
| Botão de ícone | `vc-icon-btn` | botão só com ícone |
| Campo | `vc-input`, `vc-textarea`, `vc-label`, `vc-label-sm` | campos montados à mão |
| Segmentado | `vc-seg` + `vc-seg-item` (`aria-pressed`) | grupo de opções lado a lado |
| Ajuda em cinza claro | `vc-hint vc-hint--strong` | texto de ajuda em `--text-secondary` |
| Link de texto | `vc-link` (+ `--danger`) | botão de texto sublinhado sem borda |
| Divisória | `vc-divider` | `borderTop:'1px solid var(--hairline)'` |
| Área de soltar arquivo | `vc-dropzone` (+ `.is-dragging`) | caixa tracejada de upload |
| Botão com estado | `vc-btn` + `aria-pressed="true"` / `.is-active` | escopo "Todos / Este card" |
| Girando | `vc-spin` | `animation:'spin 0.8s linear infinite'` |
| Seção | `section-label` / componente `S` de `ui/SectionLabel.jsx` | — |

Ver as definições no bloco "Painéis do editor (02/12/2026)" em
`src/styles/global-style.js` antes de começar.

## Regras

1. **Só acabamento sai do `style`.** Superfície, borda, raio, cor de texto,
   fonte, tamanho, peso, espaçamento de letras, caixa alta e sombra viram
   classe. Layout (`display`, `flex*`, `grid*`, `gap`, `margin`, `padding`,
   `width`, `height`, `position`, `overflow`, `minWidth`, `gridColumn`) pode
   ficar no `style` quando a classe não cobre. Não crie utilitários de layout.
2. **Valor dinâmico fica no `style`.** Cor que vem da marca, do slide, da
   paleta, da prévia, do usuário; posição calculada; `--pct`; tudo que depende
   de estado e não é só "ativo/inativo". Para ativo/inativo, use
   `aria-pressed`/`aria-checked` já existentes ou acrescente `is-active` /
   `is-selected` ao `className`, nunca troque o atributo ARIA.
3. **Não mude comportamento nem estrutura.** Texto, `aria-*`, `role`,
   `title`, `data-*`, handlers, condicionais, ordem dos elementos e hierarquia
   do DOM ficam como estão. Não troque `div` por `button` nem o contrário.
4. **Não toque na arte dos cards/slides.** Nada dentro de prévias de slide,
   miniaturas, `SlideCardInner`, cores de paleta mostradas como amostra,
   famílias de fonte mostradas como amostra (`fontFamily` de prévia de fonte
   fica).
5. **Alvo de toque.** Controle clicável continua com pelo menos 40px de altura
   quando já tinha (os testes em `tests/unit/touch-targets.test.js` e e2e
   medem isso). `vc-chip` tem 32px: só use em chip que já era menor que 40, ou
   mantenha `minHeight` no `style`.
6. **Contraste.** Não use `--text-muted` para texto que estava em
   `--text-secondary` ou `--text-primary`. Na dúvida, mantenha a cor no
   `style` e migre o resto.
7. **Classes juntas.** Ao somar com classe existente, concatene:
   `className={\`vc-chip ${x ? 'is-active' : ''}\`}`.
8. **Testes leem o código-fonte.** Vários testes em `tests/unit` procuram
   trechos do JSX. Antes de editar um arquivo, rode
   `grep -rln "<NomeDoArquivo>" tests/unit tests/integration` e, depois de
   editar, rode esses testes com `npx vitest run <arquivos>`. Se um teste
   procura um estilo literal que você removeu, **mantenha o estilo** naquele
   ponto (o teste protege uma correção de loja ou auditoria) e anote no
   relatório. Não edite testes.
9. Rode também `npm run check:props` e `npm run check:undef` no fim.
10. Não faça commit, não rode e2e, não suba servidor.
