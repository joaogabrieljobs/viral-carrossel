import React, { useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Bot,
  Check,
  ChevronDown,
  Layers3,
  MonitorSmartphone,
} from 'lucide-react';
import BrandLogo from './BrandLogo.jsx';
import { FREE_PLAN, PLAN_ORDER, PLAN_TIERS } from '../../shared/plans.js';
import '../styles/landing-product.css';

const PRODUCT = {
  comunica: '/landing/moont-v3/product/01-interface-comunica-desktop.webp',
  apresenta: '/landing/moont-v3/product/02-interface-apresenta-desktop.webp',
  mobile: '/landing/moont-v5/product/03-interface-mobile.webp',
  workflow: '/landing/moont-v3/product/04-interface-workflow-desktop-v2.webp',
  responsiveMobile: '/landing/moont-v3/product/05-interface-responsive-mobile.webp',
  hero: '/landing/moont-v5/product/06-interface-hero-desktop.webp',
  carousel: '/landing/moont-v3/formats/01-comunica-panel.webp',
  presentation: '/landing/moont-v5/presentation/slide-01.webp',
};

const RESULT_STORY = {
  feed: '/landing/moont-v3/gallery-source/01-editorial-discovery.webp',
  deck: '/landing/moont-v3/gallery-source/02-editorial-choice.webp',
};

const WORKDAY_STORY = {
  brief: '/landing/moont-v4/story/01-pauta-no-dia-a-dia.webp',
  review: '/landing/moont-v4/story/03-revisao-em-equipe.webp',
  culture: '/landing/moont-v5/stories/slide-05.webp',
  creator: '/landing/moont-v5/stories/slide-01.webp',
  education: '/landing/moont-v5/stories/slide-13.webp',
  final: '/landing/moont-v5/stories/slide-20.webp',
};

const IMAGE_DIMENSIONS = {
  [PRODUCT.comunica]: [1600, 1000],
  [PRODUCT.apresenta]: [1600, 1000],
  [PRODUCT.mobile]: [780, 1688],
  [PRODUCT.workflow]: [1420, 700],
  [PRODUCT.responsiveMobile]: [780, 1688],
  [PRODUCT.hero]: [2256, 1104],
  [PRODUCT.carousel]: [1600, 1000],
  [PRODUCT.presentation]: [1600, 900],
  [RESULT_STORY.feed]: [1122, 1402],
  [RESULT_STORY.deck]: [1122, 1402],
  [WORKDAY_STORY.brief]: [1122, 1402],
  [WORKDAY_STORY.review]: [1508, 806],
  [WORKDAY_STORY.culture]: [720, 1280],
  [WORKDAY_STORY.creator]: [720, 1280],
  [WORKDAY_STORY.education]: [720, 1280],
  [WORKDAY_STORY.final]: [720, 1280],
};

const PRESENTATION_SAMPLES = {
  Zeus: [
    [1, 'Capa', 'Capa da Zeus, com uma mulher de amarelo sobre fundo azul'],
    [4, 'A solução', 'Zeus: um assistente que age de verdade, com cinco funções apresentadas'],
    [8, 'No dia a dia', 'Zeus: o cliente fecha o app e o assistente continua trabalhando'],
    [9, 'Aprovações', 'Zeus: aprovações pelo Telegram, com ilustração de um celular'],
  ].map(([number, label, alt]) => ({ number, label, alt, src: `/landing/moont-v5/presentation/slide-${String(number).padStart(2, '0')}.webp` })),
  Apoteose: [
    [1, 'Capa', 'Capa da Apoteose, com retrato de uma mulher e grafismos em roxo, laranja e azul'],
    [3, 'Conceito', 'Apoteose: Carnaval como comportamento, com uma mulher dançando'],
    [5, 'Música', 'Apoteose: curadoria brasileira sem fronteiras, com fotografia de um DJ'],
    [7, 'Posicionamento', 'Apoteose: o esquenta de Carnaval de São Paulo, com uma pista de dança vista de cima'],
  ].map(([number, label, alt]) => ({ number, label, alt, src: `/landing/moont-v5/apoteose/slide-${String(number).padStart(2, '0')}.webp` })),
};

const STEPS = [
  ['01', 'Junte o material', 'Cole a pauta, o briefing, um link ou o roteiro que você já escreveu. Texto pronto é diagramado sem trocar palavra.'],
  ['02', 'Diga o que a peça precisa fazer', 'Prender atenção, ensinar, propor, mostrar resultado. O Moont escreve a sequência, desenha cada página para esse objetivo e transforma os números do material em gráfico.'],
  ['03', 'Ajuste do seu jeito', 'Peça em português, como “mais curto” ou “fundo azul”, ou abra o editor e mexa em cada caixa. Tudo tem desfazer.'],
];

const FAQ = [
  ['Preciso saber design?', 'Não. O Moont entrega a primeira versão inteira, com texto e visual. Quem não quer mexer em detalhe usa o Criar rápido; quem quer controle abre o mesmo projeto no editor completo.'],
  ['Posso usar um texto que eu já escrevi?', 'Pode. Em “Já tenho o roteiro”, o Moont diagrama o seu texto na ordem dos blocos, sem trocar palavra. O que não cabe no card vai para a legenda ou para as notas do slide.'],
  ['Posso usar a identidade da minha marca?', 'Sim. Cada projeto guarda briefing, tom de voz, paleta, logo e referências. E você pode salvar até 24 padrões visuais próprios para reaplicar em projetos novos.'],
  ['Já uso o Canva. Por que o Moont?', 'O Canva é ótimo para desenhar a partir de templates. O Moont começa antes do design: lê o seu material, escreve a sequência com um objetivo, cria o visual para aquele conteúdo e transforma os números em gráfico, usando só os dados que você trouxe. Se o texto já está pronto, ele diagrama sem trocar palavra.'],
  ['Dá para criar pelo ChatGPT ou pelo Claude?', 'Dá. Conecte o ChatGPT, o Claude ou o Codex ao Moont em moont.ai/mcp. De lá, o assistente prepara o projeto com o seu material, edita texto e visual e gera imagens, que gastam crédito do plano como no app. A primeira versão do texto sai no Moont, com um clique em Gerar.'],
  ['Em que formatos eu exporto?', 'PNG em alta resolução, PDF com texto selecionável e vídeo quando o card tem vídeo. Exportação para PowerPoint ainda não existe.'],
];

function ActionButton({ children, onClick, tone = 'primary', className = '' }) {
  return (
    <button type="button" onClick={onClick} className={`moont-lp-button moont-lp-button--${tone} ${className}`}>
      {children}
    </button>
  );
}

function scrollToSection(id) {
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  document.getElementById(id)?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });
}

function ProductImage({ src, alt, className = '', eager = false }) {
  const [width, height] = IMAGE_DIMENSIONS[src] || (src.includes('/moont-users/') ? [1440, 960] : []);
  return (
    <img
      src={src}
      alt={alt}
      className={className}
      width={width}
      height={height}
      loading={eager ? 'eager' : 'lazy'}
      fetchPriority={eager ? 'high' : 'auto'}
      decoding="async"
    />
  );
}

function ProductWindow({ src, alt, className = '', eager = false }) {
  return (
    <figure className={`moont-lp-window ${className}`}>
      <div className="moont-lp-window__bar" aria-hidden="true">
        <span /><span /><span />
        <small>moont · studio</small>
      </div>
      <ProductImage src={src} alt={alt} eager={eager} />
    </figure>
  );
}

function ProjectSample({ project, panel = false }) {
  const pages = PRESENTATION_SAMPLES[project];
  const [selected, setSelected] = useState(0);
  const current = pages[selected];
  return (
    <div className="moont-lp-sample" role="group" aria-label={`Amostra da apresentação ${project}`}>
      <div className="moont-lp-sample__heading">
        <strong>{project}</strong>
        <a href={current.src} target="_blank" rel="noopener noreferrer" aria-label={`Ampliar página ${current.number} de ${project}`}>Ampliar página <ArrowRight aria-hidden="true" /></a>
      </div>
      <img className={`moont-lp-sample__main ${panel ? 'moont-lp-format__panel moont-lp-format__panel--presentation' : ''}`} src={current.src} alt={current.alt} width={1600} height={900} loading="lazy" decoding="async" />
      <div className="moont-lp-sample__pages" aria-label={`Páginas de ${project}`}>
        {pages.map((page, index) => (
          <button key={page.src} type="button" aria-label={`Ver página ${page.number} de ${project}: ${page.label}`} aria-pressed={selected === index} onClick={() => setSelected(index)}>
            <img src={page.src} alt="" width={1600} height={900} loading="lazy" decoding="async" />
            <span>{page.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function WorkflowDemo({ onEnter }) {
  const [scope, setScope] = useState('images');
  const [selected, setSelected] = useState(0);
  const [logos, setLogos] = useState([]);
  const cards = [
    ['Pão de verdade,\nfeito sem pressa.', 'Fermentação natural e cuidado em cada fornada, aqui no Rio Vermelho.', '/landing/moont-v5/feed/slide-01.webp', 'Pães artesanais com casca dourada', 'bread'],
    ['O sabor começa\nno tempo.', 'A massa descansa por 36 horas. Depois, o forno faz o resto.', '/landing/moont-v5/feed/slide-02.webp', 'Mãos preparando uma massa de pão', 'dough'],
    ['Quer garantir\no seu pão?', 'É só chamar no WhatsApp com um dia de antecedência.', '/landing/moont-v5/feed/slide-06.webp', 'Mulher sorrindo enquanto faz um pedido pelo celular', 'bread'],
  ];

  const toggleLogo = () => {
    setLogos((current) => (
      current.includes(selected)
        ? current.filter((index) => index !== selected)
        : [...current, selected]
    ));
  };

  return (
    <section id="contexto-projeto" className="moont-lp-section moont-lp-context" aria-labelledby="moont-context-title">
      <div className="moont-lp-container moont-lp-context__grid">
        <div className="moont-lp-context__copy">
          <p className="moont-lp-kicker">Sua marca já está no projeto</p>
          <h2 id="moont-context-title">Cada nova peça começa com o que você já definiu.</h2>
          <p className="moont-lp-lead">
            Briefing, tom de voz, paleta, logo e referências ficam no projeto. Gostou de um visual? Salve como seu padrão: o próximo projeto já nasce com ele, e o texto novo se encaixa no layout.
          </p>
          <ul className="moont-lp-checklist">
            {[
              'Um contexto separado para cada projeto',
              'Até 24 padrões visuais seus, salvos na conta',
              'Texto e imagem juntos ou por etapa',
              'Logo onde fizer sentido, card a card',
            ].map((item) => <li key={item}><Check aria-hidden="true" />{item}</li>)}
          </ul>
          <ActionButton onClick={onEnter}>
            Criar com minha marca <ArrowRight aria-hidden="true" />
          </ActionButton>
        </div>

        <div className="moont-lp-demo" aria-label="Demonstração do projeto">
          <div className="moont-lp-demo__header">
            <div>
              <span className="moont-lp-demo__eyebrow">Projeto</span>
              <strong>Fermento Lento · carrossel</strong>
            </div>
            <span className="moont-lp-demo__state"><i /> Contexto ON</span>
          </div>

          <fieldset className="moont-lp-scope">
            <legend>O que você quer criar?</legend>
            <label className={scope === 'text' ? 'is-active' : ''}>
              <input type="radio" name="landing-product-demo-scope" checked={scope === 'text'} onChange={() => setScope('text')} />
              Só texto
            </label>
            <label className={scope === 'images' ? 'is-active' : ''}>
              <input type="radio" name="landing-product-demo-scope" checked={scope === 'images'} onChange={() => setScope('images')} />
              Texto e imagens
            </label>
          </fieldset>

          <p className="moont-lp-demo__status" role="status">
            {scope === 'text'
              ? 'A narrativa ganha forma primeiro. As imagens entram quando você decidir.'
              : 'Texto e direção visual juntos. Tudo continua editável antes de publicar.'}
          </p>

          <div className="moont-lp-demo__cards" role="group" aria-label="Cards da demonstração">
            {cards.map(([title, copy, image, alt, crop], index) => (
              <button
                key={title}
                type="button"
                aria-label={`Selecionar card ${index + 1} da demonstração`}
                aria-pressed={selected === index}
                className={`moont-lp-bread-card ${selected === index ? 'is-selected' : ''} ${scope === 'images' ? 'has-artwork' : 'is-text-only'}`}
                onClick={() => setSelected(index)}
              >
                {scope === 'images' && <div className={`moont-lp-bread-card__photo moont-lp-bread-card__photo--${crop}`}><img src={image} alt={alt} width={1200} height={1500} loading="lazy" decoding="async" /></div>}
                <div className="moont-lp-bread-card__copy"><strong>{title}</strong><p>{copy}</p></div>
                {logos.includes(index) && <b aria-label={`Logo aplicada no card ${index + 1}`}>MOONT</b>}
              </button>
            ))}
          </div>

          <button type="button" className="moont-lp-demo__logo" onClick={toggleLogo}>
            {logos.includes(selected) ? 'Remover logo' : 'Aplicar logo salva'} no card {selected + 1}
          </button>
        </div>
      </div>
    </section>
  );
}

function Plans({ onEnter, onRegister }) {
  return (
    <section id="planos" className="moont-lp-section moont-lp-plans" aria-labelledby="moont-plans-title">
      <div className="moont-lp-container">
        <p className="moont-lp-kicker">Planos</p>
        <div className="moont-lp-section-heading moont-lp-section-heading--split">
          <h2 id="moont-plans-title">Escolha quanto você quer criar por mês.</h2>
          <p>Os planos pagos incluem texto com IA, editor completo, contexto por projeto e exportação. Os planos com imagem trazem um saldo mensal para gerar e trocar visuais.</p>
        </div>
        {onRegister && (
          <aside className="moont-lp-free" aria-label={FREE_PLAN.name} style={{
            display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16,
            margin: '0 0 28px', padding: '20px 24px', borderRadius: 20,
            border: '1px solid rgba(17,18,24,0.22)', background: 'rgba(255,255,255,0.5)',
          }}>
            <div style={{ flex: '1 1 320px', minWidth: 0 }}>
              <h3 style={{ margin: 0, fontSize: 20 }}>{FREE_PLAN.name} · {FREE_PLAN.priceLabel}</h3>
              <p style={{ margin: '8px 0 0', lineHeight: 1.5 }}>
                Crie à mão no editor completo: textos, layout, estilos, suas fotos e exportação. Sem IA e sem imagem gerada. Até {FREE_PLAN.projectLimit} projetos, guardados no seu aparelho.
              </p>
            </div>
            <ActionButton onClick={onRegister}>Começar grátis <ArrowRight aria-hidden="true" /></ActionButton>
          </aside>
        )}
        <p className="moont-lp-swipe-hint" aria-hidden="true">Deslize para comparar os planos <ArrowRight /></p>
        <div className="moont-lp-plans__grid" role="region" aria-label="Comparação dos planos do Moont" tabIndex={0}>
          {PLAN_ORDER.map((id) => {
            const plan = PLAN_TIERS[id];
            return (
              <article key={id} aria-label={plan.name} className={id === 'creator' ? 'is-featured' : ''}>
                {id === 'creator' && <span className="moont-lp-plan__tag">Recomendado</span>}
                <h3>{plan.name}</h3>
                <p className="moont-lp-plan__price"><strong>{plan.priceLabel}</strong><span>/mês</span></p>
                <p className="moont-lp-plan__quota">{plan.imageQuota ? `${plan.imageQuota} imagens por mês` : 'Sem imagens de IA inclusas'}</p>
                <ul>
                  {[
                    'Texto com IA incluso',
                    'Editor e exportação completos',
                    'Contexto e logo por projeto',
                  ].map((line) => <li key={line}><Check aria-hidden="true" />{line}</li>)}
                </ul>
              </article>
            );
          })}
        </div>
        <div className="moont-lp-plans__action">
          <ActionButton onClick={onEnter}>Escolher meu plano <ArrowRight aria-hidden="true" /></ActionButton>
          <p>O saldo de imagens renova a cada ciclo mensal.</p>
        </div>
      </div>
    </section>
  );
}

export default function OnboardingLandingProduct({ onEnter, onLogin, onRegister }) {
  return (
    <main className="moont-product-landing">
      <a className="moont-lp-skip" href="#conteudo-principal">Ir para o conteúdo</a>

      <header className="moont-lp-header">
        <div className="moont-lp-container moont-lp-header__inner">
          <a href="#topo" className="moont-lp-logo" aria-label="Moont — início">
            <BrandLogo height={31} />
          </a>
          <nav aria-label="Navegação principal">
            <a href="#resultados">Resultados</a>
            <a href="#modos">Produto</a>
            <a href="#como-funciona">Como funciona</a>
            <a href="#planos">Planos</a>
          </nav>
          <div className="moont-lp-header__actions">
            <button type="button" className="moont-lp-login" onClick={onLogin}>Entrar</button>
            {onRegister && <button type="button" className="moont-lp-login" onClick={onRegister}>Criar conta</button>}
            <ActionButton onClick={onEnter} className="moont-lp-header__cta">Ver planos</ActionButton>
          </div>
        </div>
      </header>

      <section id="topo" className="moont-lp-hero">
        <div id="conteudo-principal" className="moont-lp-container moont-lp-hero__inner">
          <div className="moont-lp-hero__copy">
            <p className="moont-lp-kicker">Para quem cria todos os dias</p>
            <h1>Carrossel e apresentação<br /><span>feitos para o seu assunto.</span></h1>
            <p className="moont-lp-hero__lead">
              Cole a pauta, o briefing ou o roteiro que você já tem. O Moont escreve a sequência, cria um visual próprio para aquele conteúdo e entrega a primeira versão para você ajustar, no modo rápido ou com controle total.
            </p>
            <div className="moont-lp-hero__actions">
              <ActionButton onClick={onEnter}>Escolher plano e começar <ArrowRight aria-hidden="true" /></ActionButton>
              <button
                type="button"
                className="moont-lp-button moont-lp-button--secondary"
                onClick={() => scrollToSection('como-funciona')}
              >
                Ver o Moont em ação
              </button>
            </div>
            <div className="moont-lp-hero__proof" aria-label="Recursos principais">
              <span><Check aria-hidden="true" /> Texto escrito a partir do seu material</span>
              <span><Check aria-hidden="true" /> Visual feito para cada projeto</span>
              <span><Check aria-hidden="true" /> Feed, quadrado e Stories sem redesenhar</span>
            </div>
          </div>

          <div className="moont-lp-hero__product">
            <ProductWindow
              src={PRODUCT.hero}
              alt="Editor do Moont com cinco cenas de uma mentoria de moda, com títulos únicos e texto legível"
              eager
            />
            <figure className="moont-lp-hero__mobile">
              <ProductImage src={PRODUCT.mobile} alt="Mentoria de moda no celular, com fotografia em uma banca de flores e texto em alto contraste" eager />
            </figure>
          </div>
        </div>
      </section>

      <section id="resultados" className="moont-lp-section moont-lp-results" aria-labelledby="moont-results-title">
        <div className="moont-lp-container">
          <p className="moont-lp-kicker">Um briefing. Dois formatos.</p>
          <div className="moont-lp-section-heading moont-lp-section-heading--split">
            <h2 id="moont-results-title">A mesma ideia pode virar carrossel hoje e apresentação amanhã.</h2>
            <p>Tom de voz, paleta e referências vão junto. A história se reorganiza para cada formato, e o mesmo carrossel passa do feed para o Stories ou o quadrado sem ser redesenhado.</p>
          </div>
          <div className="moont-lp-results__proof" role="group" aria-label="A mesma campanha adaptada para carrossel e apresentação">
            <div className="moont-lp-results__direction">
              <div>
                <span>O que continua</span>
                <strong>A identidade da história</strong>
              </div>
              <ul aria-label="Decisões preservadas nos dois formatos">
                <li>Tom de voz</li>
                <li>Paleta</li>
                <li>Referências</li>
              </ul>
            </div>

            <div className="moont-lp-results__formats">
              <article className="moont-lp-output moont-lp-output--feed" aria-label="Exemplo de carrossel para feed">
                <ProductImage
                  src={RESULT_STORY.feed}
                  alt="Mulher saindo de uma livraria à noite, em uma rua molhada pela chuva"
                />
                <div className="moont-lp-output__topline" aria-hidden="true">
                  <span>moont · comunica</span>
                  <b>01 / 06</b>
                </div>
                <div className="moont-lp-output__message">
                  <span>Carrossel · 4:5</span>
                  <h3>Pare de salvar.<br />Comece a usar.</h3>
                  <p>Referência só ganha valor quando orienta uma escolha.</p>
                </div>
              </article>

              <article className="moont-lp-output moont-lp-output--deck" aria-label="Exemplo de apresentação em formato widescreen">
                <div className="moont-lp-output__deck-copy">
                  <span>Apresentação · 16:9</span>
                  <h3>Da referência solta à direção aprovada.</h3>
                  <p>Uma tese clara para alinhar, produzir e publicar.</p>
                  <small>01 / 08</small>
                </div>
                <div className="moont-lp-output__deck-photo">
                  <ProductImage
                    src={RESULT_STORY.deck}
                    alt="Mulher pesquisando livros e discos em uma loja de arte"
                  />
                  <span aria-hidden="true">Escolha → sistema</span>
                </div>
              </article>
            </div>

            <div className="moont-lp-results__continuity" aria-label="Fluxo de adaptação do Moont">
              <span>Briefing</span>
              <i aria-hidden="true" />
              <span>Carrossel</span>
              <i aria-hidden="true" />
              <span>Apresentação</span>
            </div>
          </div>
        </div>
      </section>

      <div id="demonstracao"><WorkflowDemo onEnter={onEnter} /></div>

      <section id="modos" className="moont-lp-section moont-lp-formats" aria-labelledby="moont-formats-title">
        <div className="moont-lp-container">
          <p className="moont-lp-kicker">Visual feito para o assunto</p>
          <div className="moont-lp-section-heading">
            <h2 id="moont-formats-title">Cada projeto ganha uma direção visual própria, não um template preenchido.</h2>
            <p>São 21 estilos para carrossel e 10 para apresentação. No modo Livre, o Moont compõe cada página para aquele conteúdo, com paleta e fontes escolhidas para o projeto. Zeus e Apoteose, aqui embaixo, saíram do mesmo produto.</p>
          </div>

          <p className="moont-lp-swipe-hint" aria-hidden="true">Deslize para comparar os formatos <ArrowRight /></p>
          <div className="moont-lp-formats__grid" role="region" aria-label="Comparação entre carrossel e apresentação" tabIndex={0}>
            <article className="moont-lp-format moont-lp-format--comunica">
              <div className="moont-lp-format__copy">
                <span>Feed · 4:5</span>
                <h3>Moont Comunica</h3>
                <p>Começa com um gancho claro, desenvolve uma ideia por card e fecha com um próximo passo.</p>
                <ul><li>Carrosséis</li><li>Posts</li><li>Stories</li></ul>
              </div>
              <div className="moont-lp-format__visual">
                <ProductImage
                  src={PRODUCT.carousel}
                  className="moont-lp-format__panel"
                  alt="Painel do Moont Comunica com quatro cards de uma campanha editorial"
                />
              </div>
            </article>

            <article className="moont-lp-format moont-lp-format--apresenta">
              <div className="moont-lp-format__copy">
                <span>Deck · 16:9</span>
                <h3>Moont Apresenta</h3>
                <p>Abre com o problema, organiza o raciocínio e leva a sala até uma decisão.</p>
                <ul><li>Propostas</li><li>Aulas</li><li>Apresentações</li></ul>
              </div>
              <div className="moont-lp-format__visual">
                <ProjectSample project="Zeus" panel />
              </div>
            </article>
          </div>
          <div className="moont-lp-apoteose">
            <div className="moont-lp-apoteose__copy">
              <p className="moont-lp-kicker">Outra história, outra direção</p>
              <h3>Apoteose: uma festa que começa na apresentação.</h3>
              <p>Do conceito à pista, quatro páginas para conhecer a identidade do projeto.</p>
            </div>
            <ProjectSample project="Apoteose" />
          </div>
        </div>
      </section>

      <section id="como-funciona" className="moont-lp-section moont-lp-process" aria-labelledby="moont-process-title">
        <div className="moont-lp-container">
          <div className="moont-lp-section-heading moont-lp-section-heading--split">
            <div>
              <p className="moont-lp-kicker">Da pauta à primeira versão</p>
              <h2 id="moont-process-title">Cole o material e receba uma sequência pronta para revisar.</h2>
            </div>
            <p>Você avalia o trabalho cedo, enquanto ainda é fácil trocar o texto, mudar a imagem e ajustar o rumo.</p>
          </div>
          <ol className="moont-lp-process__steps">
            {STEPS.map(([number, title, copy]) => (
              <li key={number}><span>{number}</span><h3>{title}</h3><p>{copy}</p></li>
            ))}
          </ol>
          <ProductWindow
            src={PRODUCT.workflow}
            alt="Interface do Moont com uma apresentação em edição no desktop"
            className="moont-lp-process__window"
          />
        </div>
      </section>

      <section className="moont-lp-section moont-lp-journey" aria-labelledby="moont-journey-title">
        <div className="moont-lp-container">
          <p className="moont-lp-kicker">Do primeiro rascunho à publicação</p>
          <div className="moont-lp-section-heading moont-lp-section-heading--split">
            <h2 id="moont-journey-title">Uma ideia passa por muita gente antes de ficar pronta.</h2>
            <p>A pauta muda, o cliente comenta e o time encontra um caminho melhor. O Moont mantém cada ajuste no mesmo projeto e na versão mais recente.</p>
          </div>
          <p className="moont-lp-swipe-hint" aria-hidden="true">Deslize para acompanhar a história <ArrowRight /></p>
          <div className="moont-lp-journey__grid" role="region" aria-label="Jornada da pauta à publicação" tabIndex={0}>
            <article className="moont-lp-journey__chapter moont-lp-journey__chapter--capture">
              <div className="moont-lp-journey__capture-media">
                <figure><ProductImage src={WORKDAY_STORY.brief} alt="Profissional reunindo referências no celular enquanto trabalha no notebook" /></figure>
              </div>
              <div className="moont-lp-journey__copy">
                <span>01 · Quando a pauta aparece</span>
                <h3>Capture o que surgiu.</h3>
                <p>Guarde pauta, link e referência assim que aparecerem. O material pode chegar aos poucos; o projeto continua no mesmo lugar.</p>
              </div>
            </article>

            <article className="moont-lp-journey__chapter moont-lp-journey__chapter--direction">
              <div className="moont-lp-journey__outputs moont-lp-journey__outputs--stories" aria-label="Três páginas verticais do projeto Salve">
                <figure><ProductImage src={WORKDAY_STORY.creator} alt="Capa vertical do projeto Salve, com um profissional olhando para o celular" /></figure>
                <figure><ProductImage src={WORKDAY_STORY.culture} alt="Página vertical do Salve: transformamos trabalho realizado em capital disponível" /></figure>
                <figure><ProductImage src={WORKDAY_STORY.education} alt="Página vertical do Salve com uma equipe reunida e o potencial de novos clientes" /></figure>
              </div>
              <div className="moont-lp-journey__copy">
                <span>02 · Quando a história ganha forma</span>
                <h3>Aprove a história antes do visual.</h3>
                <p>Veja a sequência de páginas, mude a ordem ou corte o que sobra antes de o Moont escrever tudo e gerar as imagens.</p>
              </div>
            </article>

            <article className="moont-lp-journey__chapter moont-lp-journey__chapter--review">
              <figure className="moont-lp-journey__media"><ProductImage src={WORKDAY_STORY.review} alt="Equipe reunida diante do computador para revisar uma sequência visual" /></figure>
              <div className="moont-lp-journey__copy">
                <span>03 · Quando chega a hora de decidir</span>
                <h3>Revise com quem precisa aprovar.</h3>
                <p>Mande o PDF para aprovação e acompanhe cada projeto: em aprovação, ajustes solicitados, aprovado.</p>
              </div>
            </article>

            <article className="moont-lp-journey__chapter moont-lp-journey__chapter--final">
              <figure className="moont-lp-journey__media"><ProductImage src={WORKDAY_STORY.final} alt="Encerramento vertical do Salve: Seu trabalho. Seu dinheiro. Seu tempo." /></figure>
              <div className="moont-lp-journey__copy">
                <span>04 · Quando a versão fica pronta</span>
                <h3>Faça o último ajuste e exporte.</h3>
                <p>Troque o que ainda não convenceu e exporte em PNG de alta resolução, PDF ou vídeo. O projeto fica pronto para a próxima pauta.</p>
              </div>
            </article>
          </div>
        </div>
      </section>

      <section className="moont-lp-section moont-lp-responsive" aria-labelledby="moont-responsive-title">
        <div className="moont-lp-container moont-lp-responsive__grid">
          <div className="moont-lp-responsive__copy">
            <p className="moont-lp-kicker">Tudo continua editável</p>
            <h2 id="moont-responsive-title">Revise a sequência inteira e ajuste um detalhe por vez.</h2>
            <p>Comece no Criar rápido e, quando quiser mais controle, abra o mesmo projeto no editor completo: cada caixa, fonte e foto fica na sua mão. Nos planos pagos, a versão mais recente continua no mesmo projeto, no desktop ou no celular.</p>
            <div className="moont-lp-responsive__features">
              <span><Layers3 aria-hidden="true" /> Veja todos os cards lado a lado</span>
              <span><BarChart3 aria-hidden="true" /> Números do material viram gráfico</span>
              <span><Bot aria-hidden="true" /> Prepare e edite pelo ChatGPT ou pelo Claude</span>
              <span><MonitorSmartphone aria-hidden="true" /> Revise no desktop e no celular</span>
            </div>
          </div>
          <div className="moont-lp-responsive__visual">
            <ProductWindow src={PRODUCT.comunica} alt="Projeto de carrossel visto na interface desktop do Moont" />
            <figure><ProductImage src={PRODUCT.responsiveMobile} alt="O mesmo projeto de carrossel adaptado ao editor no celular" /></figure>
          </div>
        </div>
      </section>

      <Plans onEnter={onEnter} onRegister={onRegister} />

      <section className="moont-lp-section moont-lp-faq" aria-labelledby="moont-faq-title">
        <div className="moont-lp-container moont-lp-faq__grid">
          <div>
            <p className="moont-lp-kicker">Dúvidas</p>
            <h2 id="moont-faq-title">Antes de assinar</h2>
          </div>
          <div className="moont-lp-faq__items">
            {FAQ.map(([question, answer]) => (
              <details key={question}>
                <summary>{question}<ChevronDown aria-hidden="true" /></summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="moont-lp-closing" aria-labelledby="moont-closing-title">
        <div className="moont-lp-container moont-lp-closing__inner">
          <span className="moont-lp-closing__mark" aria-hidden="true" />
          <h2 id="moont-closing-title">A próxima pauta já pode começar com tudo o que você reuniu hoje.</h2>
          <p>Traga o material como ele está, mesmo espalhado. A primeira versão sai pronta para você ajustar.</p>
          <ActionButton onClick={onEnter}>Escolher plano e começar <ArrowRight aria-hidden="true" /></ActionButton>
        </div>
      </section>

      <footer className="moont-lp-footer">
        <div className="moont-lp-container">
          <BrandLogo height={26} />
          <p>Carrosséis e apresentações que começam com contexto.</p>
          <a href="/privacidade">Privacidade</a>
          <a href="/termos">Termos</a>
          <a href="/creators">Seja um Moont Creator</a>
          <button type="button" onClick={() => window.moontGA4?.abrirPreferencias()}>Preferências de cookies</button>
          <button type="button" onClick={onLogin}>Entrar</button>
        </div>
        <nav className="moont-lp-container moont-lp-platforms" aria-label="Conheça nossas plataformas">
          <span>Conheça nossas plataformas</span>
          <ul>
            <li>
              <a href="https://musacontent.com.br" target="_blank" rel="noopener" aria-label="MUSA">
                <img src="/landing/plataformas/musa.png" alt="MUSA" width="160" height="26" loading="lazy" />
              </a>
            </li>
            <li>
              <a href="https://branddy.app" target="_blank" rel="noopener" aria-label="Branddy">
                <img src="/landing/plataformas/branddy.svg" alt="Branddy" width="85" height="26" loading="lazy" />
              </a>
            </li>
          </ul>
        </nav>
      </footer>
    </main>
  );
}
