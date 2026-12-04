// Roteiro de 7 slides no formato do teste real de 03/12 (Café Ladeira):
// etapas 1 a 5, citação com atribuição sem "Título:", linhas "Rótulo: valor",
// um parágrafo longo de pedido e "Tela N" dentro de um roteiro por "Slide N".
export const CAFE_BLOCKS = [
  'Título: Café Ladeira\nCafé especial torrado no alto da ladeira, desde 2019.',
  'Quem somos\nSomos uma torrefação de bairro. Torramos pequenos lotes toda semana e servimos no balcão.\nTela 1: o cardápio do dia aparece no app.\nTela 2: o pedido chega pronto no balcão.',
  'Como funciona o pedido\n1. Escolha o grão no balcão ou no app.\n2. Diga como prefere a moagem.\n3. Pague no caixa ou pelo celular.\n4. Espere o seu nome no painel.\n5. Retire o café no balcão.',
  '“Foi o melhor café que tomei na vida, e voltei todos os dias do primeiro mês.”\n— Ana Souza, cliente desde 2021',
  'Números da casa\nCafés por dia: 320\nTicket médio: R$ 18\nClientes fiéis: 1.200',
  'O pedido\nQueremos abrir a segunda loja no centro até março. Precisamos de R$ 180 mil para reforma, máquina e estoque inicial. Em troca, oferecemos participação de 8% e café de graça para a equipe do investidor durante um ano. O retorno estimado vem em 30 meses, com a mesma margem da primeira loja.',
  'Título: Vamos conversar?\nEscreva para contato@cafeladeira.com.br.',
];

export const CAFE_SCRIPT_TEXT = `Roteiro do Café Ladeira para investidores.\n\n${CAFE_BLOCKS.map((text, i) => `Slide ${i + 1}\n${text}`).join('\n\n')}`;
