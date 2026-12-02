// Página isolada do sistema visual (design-system.html). Não entra no build de produção.
import React, { useState } from 'react';
import {
  ArrowRight, ArrowUpRight, BookOpen, Briefcase, CheckCircle2, Copy, Download, Eye, FileUp, FlaskConical,
  GalleryHorizontal, GraduationCap, Heart, Home, Image, Info, KeyRound, Languages, LayoutGrid, Layers,
  LineChart, Megaphone, MessageSquare, Monitor, MoreHorizontal, Palette, Paperclip, PenLine, Play, Plus,
  Presentation, Redo2, Search, Share2, SlidersHorizontal, Sparkles, Stamp, Trash2, Type, Undo2, Users, Wand2,
} from 'lucide-react';
import {
  Badge, Button, Checkbox, ChoiceCards, Chip, GuidePopover, IconButton, PillSelect, Segmented, Slider,
  SplitButton, Switch, Tabs, TextField,
} from './primitives.jsx';

const DISPLAY_FONTS = [
  { value: 'bricolage', label: 'Bricolage Grotesque', css: "'Bricolage Grotesque', 'Manrope', sans-serif" },
  { value: 'sora', label: 'Sora', css: "'Sora', 'Manrope', sans-serif" },
  { value: 'syne', label: 'Syne', css: "'Syne', 'Manrope', sans-serif" },
  { value: 'manrope', label: 'Manrope (só uma família)', css: "'Manrope', sans-serif" },
];

const TEMPLATES = [
  { title: 'Oceanos em 7 números', author: 'Ana Ribeiro', likes: 42, views: '3,1 mil', art: 'ocean' },
  { title: 'Plano de lançamento Q1', author: 'Studio Faro', likes: 18, views: '980', art: 'paper' },
  { title: 'O roteador de modelos', author: 'Equipe Moont', likes: 27, views: '1,4 mil', art: 'orbit' },
  { title: 'Treinamento de vendas', author: 'Carla Nunes', likes: 9, views: '410', art: 'aurora' },
];

function Thumb({ art, title }) {
  const styles = {
    ocean: { background: 'radial-gradient(120% 90% at 20% 0%, #2a8fb3 0%, #0b3a52 55%, #06202e 100%)', color: '#fff' },
    paper: { background: 'linear-gradient(90deg, #f1ede4 0 72%, #1d4d3a 72% 100%)', color: '#1d2a22' },
    orbit: { background: 'radial-gradient(90% 120% at 100% 0%, #3a35c9 0%, #1a1a6e 50%, #0e0e33 100%)', color: '#fff' },
    aurora: { background: 'linear-gradient(135deg, #e9ff9c 0%, #d7ff5a 50%, #b6e23a 100%)', color: '#11131b' },
  }[art];
  return (
    <div className="mds-tpl__thumb" style={{ ...styles, display: 'grid', alignContent: 'end', padding: 16 }} aria-hidden="true">
      <span style={{ font: "700 9px/1 var(--mds-font-ui)", letterSpacing: '0.14em', textTransform: 'uppercase', opacity: 0.7 }}>Moont · capa</span>
      <span style={{ font: "600 22px/1.02 var(--mds-font-display)", letterSpacing: '-0.03em', marginTop: 6, maxWidth: '75%' }}>{title}</span>
    </div>
  );
}

function DsSection({ eyebrow, title, intro, children }) {
  return (
    <section style={{ display: 'grid', gap: 24, padding: '56px 0', borderTop: '1px solid var(--mds-border)' }}>
      <div className="mds-hgroup" style={{ maxWidth: 640 }}>
        <p className="mds-eyebrow">{eyebrow}</p>
        <h2 className="mds-h2">{title}</h2>
        {intro && <p className="mds-md mds-muted" style={{ margin: '6px 0 0' }}>{intro}</p>}
      </div>
      {children}
    </section>
  );
}

function Label({ children }) {
  return <p className="mds-eyebrow mds-eyebrow--muted" style={{ marginBottom: 12 }}>{children}</p>;
}

function CreateScreen() {
  const [kind, setKind] = useState('carrossel');
  const [format, setFormat] = useState('4x5');
  const [lang, setLang] = useState('pt');
  const [scope, setScope] = useState('comunidade');
  const [cat, setCat] = useState('todos');
  return (
    <div className="mds-card" style={{ padding: '56px 32px 32px', background: 'var(--mds-bg)', display: 'grid', gap: 48 }}>
      <div style={{ display: 'grid', justifyItems: 'center', gap: 14, textAlign: 'center' }}>
        <p className="mds-eyebrow">Criar</p>
        <h1 className="mds-hero" style={{ maxWidth: 820 }}>Da ideia ao carrossel pronto</h1>
        <p className="mds-lg mds-muted" style={{ margin: 0, fontWeight: 500 }}>Escreva o tema ou anexe um documento. A Moont monta roteiro, texto e imagens.</p>
      </div>
      <div style={{ width: 'min(780px, 100%)', margin: '0 auto', display: 'grid', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <Segmented label="Tipo de projeto" value={kind} onChange={setKind}
            options={[{ value: 'carrossel', label: 'Carrossel', icon: GalleryHorizontal }, { value: 'apresentacao', label: 'Apresentação', icon: Presentation }]} />
          <div style={{ display: 'flex', gap: 8 }}>
            <PillSelect label="Formato" icon={Monitor} value={format} onChange={setFormat}
              options={[{ value: '4x5', label: '4:5 retrato' }, { value: '1x1', label: '1:1 quadrado' }, { value: '9x16', label: '9:16 stories' }]} />
            <PillSelect label="Idioma" icon={Languages} value={lang} onChange={setLang}
              options={[{ value: 'pt', label: 'Português' }, { value: 'en', label: 'Inglês' }, { value: 'es', label: 'Espanhol' }]} />
            <IconButton label="Ajustes avançados" icon={SlidersHorizontal} />
          </div>
        </div>
        <div className="mds-composer">
          <label className="mds-composer__label" htmlFor="brief"><PenLine aria-hidden="true" />Briefing</label>
          <textarea id="brief" rows={3} placeholder="Tema, público e os pontos que não podem faltar. Pode colar um link ou anexar um PDF." />
          <div className="mds-composer__bar">
            <div className="mds-composer__left">
              <IconButton label="Anexar arquivo" icon={Paperclip} />
              <Badge icon={Sparkles} tone="accent">12 créditos</Badge>
            </div>
            <div className="mds-composer__left">
              <span className="mds-xs mds-subtle">Enviar com <kbd className="mds-kbd">⌘</kbd> <kbd className="mds-kbd">Enter</kbd></span>
              <IconButton label="Gerar" icon={ArrowRight} variant="accent" />
            </div>
          </div>
        </div>
      </div>
      <div style={{ display: 'grid', gap: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          <Segmented label="Origem dos modelos" value={scope} onChange={setScope}
            options={[{ value: 'comunidade', label: 'Comunidade' }, { value: 'meus', label: 'Meus projetos' }]} />
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <div className="mds-search" style={{ width: 300 }}>
              <Search aria-hidden="true" /><input className="mds-input" placeholder="Buscar por título ou tema" aria-label="Buscar modelos" />
            </div>
            <Button variant="ghost" size="sm" iconRight={ArrowUpRight} style={{ color: 'var(--mds-accent-text)' }}>Ver todos</Button>
          </div>
        </div>
        <div className="mds-chips" role="group" aria-label="Categorias">
          {['todos', 'Negócios', 'Educação', 'Criativo', 'Vendas', 'Tendências'].map((c) => (
            <Chip key={c} pressed={cat === c} onClick={() => setCat(c)}>{c === 'todos' ? 'Todos' : c}</Chip>
          ))}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 16 }}>
          {TEMPLATES.map((t) => (
            <article key={t.title} className="mds-card mds-tpl">
              <Thumb art={t.art} title={t.title} />
              <div className="mds-tpl__body">
                <div className="mds-tpl__row">
                  <span className="mds-tpl__title">{t.title}</span>
                  <span className="mds-xs mds-subtle" style={{ display: 'inline-flex', gap: 4, alignItems: 'center', flex: 'none' }}><Heart size={13} aria-hidden="true" />{t.likes}</span>
                </div>
                <div className="mds-tpl__row" style={{ paddingTop: 10, borderTop: '1px solid var(--mds-border)' }}>
                  <span className="mds-xs mds-subtle" style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>por {t.author}</span>
                  <span style={{ display: 'flex', gap: 6, flex: 'none' }}>
                    <IconButton size="sm" label={`Ver ${t.title}`} icon={Eye} style={{ borderRadius: 999 }} />
                    <SplitButton label="Usar" menuLabel={`Mais opções para ${t.title}`} />
                  </span>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}

function EditorPanel() {
  const [tab, setTab] = useState('marca');
  const [future, setFuture] = useState(true);
  const [pos, setPos] = useState('inf-dir');
  const [size, setSize] = useState(48);
  const [opacity, setOpacity] = useState(90);
  return (
    <div style={{ display: 'flex', gap: 24, alignItems: 'flex-start', flexWrap: 'wrap' }}>
      <div className="mds-panel">
        <Tabs label="Seções do editor" value={tab} onChange={setTab} tabs={[
          { value: 'inicio', label: 'Início', icon: Home },
          { value: 'marca', label: 'Marca', icon: Stamp },
          { value: 'texto', label: 'Texto', icon: Type },
          { value: 'visual', label: 'Visual', icon: Palette },
        ]} />
        <div className="mds-panel__section">
          <div className="mds-hgroup">
            <p className="mds-eyebrow mds-eyebrow--muted">Logo do projeto</p>
            <p className="mds-sm mds-muted" style={{ margin: 0 }}>Aparece no canto de cada card.</p>
          </div>
          <Button block icon={Layers}>Aplicar em todos</Button>
          <div className="mds-row">
            <Button variant="secondary" size="sm">Remover de todos</Button>
            <Button variant="secondary" size="sm" disabled>Só nos selecionados</Button>
          </div>
          <Checkbox checked={future} onChange={setFuture} label="Usar nos próximos cards" hint="Preferência deste projeto. Dá para desligar quando quiser." />
        </div>
        <div className="mds-panel__section">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <p className="mds-eyebrow mds-eyebrow--muted">Só no card 6</p>
            <Badge>Card 6 de 15</Badge>
          </div>
          <div className="mds-field">
            <span className="mds-field__label">Posição</span>
            <PillSelect field label="Posição da logo no card 6" value={pos} onChange={setPos}
              options={[{ value: 'inf-dir', label: 'Inferior direita' }, { value: 'inf-esq', label: 'Inferior esquerda' }, { value: 'sup-dir', label: 'Superior direita' }]} />
          </div>
          <Slider label="Tamanho" value={size} min={16} max={120} onChange={setSize} unit="px" />
          <Slider label="Opacidade" value={opacity} onChange={setOpacity} unit="%" />
          <div className="mds-row">
            <Button variant="ghost" size="sm">Ocultar neste card</Button>
            <Button variant="secondary" size="sm">Usar em todos</Button>
          </div>
        </div>
        <div className="mds-panel__section" style={{ background: 'var(--mds-bg)' }}>
          <Button size="lg" block icon={Download}>Exportar</Button>
        </div>
      </div>
      <div style={{ display: 'grid', gap: 16, flex: 1, minWidth: 320 }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <div className="mds-toolbar" role="group" aria-label="Status da geração">
            <span className="mds-toolbar__item"><Badge tone="accent">Gerando</Badge></span>
            <span className="mds-toolbar__sep" />
            <span className="mds-toolbar__item">Card <b className="mds-num">6/15</b></span>
            <span className="mds-toolbar__sep" />
            <span className="mds-toolbar__item">Créditos <b className="mds-num">12</b></span>
          </div>
          <div className="mds-toolbar" role="group" aria-label="Histórico">
            <IconButton size="sm" variant="plain" label="Desfazer" icon={Undo2} />
            <IconButton size="sm" variant="plain" label="Refazer" icon={Redo2} />
            <span className="mds-toolbar__sep" />
            <IconButton size="sm" variant="plain" label="Apresentar" icon={Play} />
          </div>
          <Button variant="secondary" size="sm" icon={Share2}>Compartilhar</Button>
        </div>
        <div className="mds-card" style={{ aspectRatio: '16 / 10', display: 'grid', placeItems: 'center', background: 'linear-gradient(135deg, #f1ff7a, #d7ff5a)', color: '#141414' }}>
          <div style={{ width: '78%' }}>
            <p style={{ font: '700 11px/1 var(--mds-font-ui)', letterSpacing: '0.12em', textTransform: 'uppercase', margin: 0 }}>Card 6</p>
            <p style={{ font: '600 40px/1.02 var(--mds-font-display)', letterSpacing: '-0.035em', margin: '10px 0 0', color: '#2a22c9' }}>Todo pequeno negócio com um funcionário digital de confiança</p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <Button variant="secondary" icon={Wand2}>Regenerar imagem</Button>
          <Button variant="ghost" icon={Image}>Direção</Button>
        </div>
      </div>
    </div>
  );
}

function Primitives() {
  const [chk, setChk] = useState(true);
  const [sw, setSw] = useState(true);
  const [sw2, setSw2] = useState(false);
  const [role, setRole] = useState('fundador');
  const [step, setStep] = useState(1);
  const [chip, setChip] = useState('Negócios');
  const [val, setVal] = useState(64);
  return (
    <div style={{ display: 'grid', gap: 40 }}>
      <div>
        <Label>Botões · variantes e estados</Label>
        <div style={{ display: 'grid', gap: 12 }}>
          {['primary', 'secondary', 'ghost', 'danger', 'aurora'].map((v) => (
            <div key={v} style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
              <span className="mds-xs mds-subtle" style={{ width: 80 }}>{v}</span>
              <Button variant={v} size="sm">Pequeno</Button>
              <Button variant={v} icon={v === 'danger' ? Trash2 : Plus}>Médio</Button>
              <Button variant={v} size="lg">Grande</Button>
              <Button variant={v} disabled>Desativado</Button>
              <Button variant={v} loading>Salvando</Button>
            </div>
          ))}
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 32 }}>
        <div style={{ display: 'grid', gap: 16 }}>
          <Label>Campos</Label>
          <TextField label="Nome do projeto" placeholder="Ex.: Lançamento de março" hint="Aparece na biblioteca." />
          <TextField label="Link de referência" optional placeholder="https://" />
          <TextField label="E-mail" defaultValue="joao@" error="Falta o domínio depois do @." />
        </div>
        <div style={{ display: 'grid', gap: 18 }}>
          <Label>Escolhas</Label>
          <Checkbox checked={chk} onChange={setChk} label="Manter cores da marca" hint="Vale para os próximos cards." />
          <Switch checked={sw} onChange={setSw} label="Legenda automática" />
          <Switch checked={sw2} onChange={setSw2} label="Numerar cards" hint="Mostra 1/10 no rodapé." />
          <Slider label="Intensidade da textura" value={val} onChange={setVal} unit="%" />
        </div>
        <div style={{ display: 'grid', gap: 16, alignContent: 'start' }}>
          <Label>Rótulos e filtros</Label>
          <div className="mds-chips">
            {['Negócios', 'Educação', 'Criativo'].map((c) => <Chip key={c} pressed={chip === c} onClick={() => setChip(c)}>{c}</Chip>)}
          </div>
          <div className="mds-chips">
            <Badge>Rascunho</Badge><Badge tone="accent" icon={Sparkles}>IA</Badge><Badge tone="aurora">Novo</Badge><Badge tone="live">Ao vivo</Badge>
          </div>
          <Segmented block label="Modo" value="rapido" onChange={() => {}} options={[{ value: 'rapido', label: 'Rápido' }, { value: 'controle', label: 'Controle total' }]} />
        </div>
      </div>
      <div>
        <Label>Cartões de escolha</Label>
        <ChoiceCards label="Seu trabalho" value={role} onChange={setRole} options={[
          { value: 'estudante', label: 'Estudante', icon: GraduationCap },
          { value: 'professor', label: 'Professor', icon: BookOpen },
          { value: 'fundador', label: 'Fundador', icon: Briefcase },
          { value: 'marketing', label: 'Marketing', icon: Megaphone },
          { value: 'vendas', label: 'Vendas', icon: LineChart },
          { value: 'pesquisa', label: 'Pesquisa', icon: FlaskConical },
          { value: 'consultoria', label: 'Consultoria', icon: MessageSquare },
          { value: 'outro', label: 'Outro', icon: MoreHorizontal },
        ]} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 32, alignItems: 'start' }}>
        <div>
          <Label>Ações do painel</Label>
          <div style={{ display: 'grid', gap: 10 }}>
            {[
              { t: 'Novo carrossel', s: 'Do tema ao post em minutos', i: GalleryHorizontal, bg: 'var(--mds-accent-soft)', c: 'var(--mds-accent-text)' },
              { t: 'Nova apresentação', s: 'Roteiro, slides e gráficos', i: Presentation, bg: 'color-mix(in srgb, var(--mds-aurora) 18%, transparent)', c: 'var(--mds-text)' },
              { t: 'Importar documento', s: 'PDF, DOCX ou link', i: FileUp, bg: 'var(--mds-surface-hover)', c: 'var(--mds-text-muted)' },
            ].map((a) => (
              <button key={a.t} type="button" className="mds-card mds-action">
                <span className="mds-action__art" style={{ background: a.bg, color: a.c }}><a.i aria-hidden="true" /></span>
                <span className="mds-action__txt"><strong>{a.t}</strong><small>{a.s}</small></span>
              </button>
            ))}
          </div>
        </div>
        <div>
          <Label>Guia rápido</Label>
          <GuidePopover step={step} total={6} title="Descreva o projeto"
            onBack={() => setStep(Math.max(0, step - 1))} onNext={() => setStep((step + 1) % 6)} onClose={() => {}}>
            Conte o tema, para quem é e o que não pode faltar. Quanto mais claro, melhor o roteiro.
          </GuidePopover>
        </div>
        <div style={{ display: 'grid', gap: 16 }}>
          <Label>Menu</Label>
          <div className="mds-menu" role="menu" aria-label="Opções do modelo">
            <button role="menuitem" type="button"><Sparkles />Usar como referência</button>
            <button role="menuitem" type="button"><Copy />Copiar o briefing</button>
            <button role="menuitem" type="button"><Download />Exportar PDF</button>
            <hr />
            <button role="menuitem" type="button" data-danger=""><Trash2 />Excluir</button>
          </div>
          <div className="mds-toast" role="status">
            <CheckCircle2 aria-hidden="true" />
            <span className="mds-toast__txt">Projeto salvo<small>Sincronizado agora há pouco</small></span>
            <Button variant="ghost" size="sm">Abrir</Button>
          </div>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr 1fr', gap: 32, alignItems: 'start' }}>
        <div>
          <Label>Trilho</Label>
          <nav className="mds-rail mds-card" aria-label="Navegação principal">
            <button type="button" aria-current="page"><LayoutGrid />Início</button>
            <button type="button"><GalleryHorizontal />Modelos</button>
            <button type="button"><Wand2 />Estilos</button>
            <button type="button"><Users />Comunidade</button>
            <button type="button"><KeyRound />Chaves</button>
          </nav>
        </div>
        <div>
          <Label>Diálogo</Label>
          <div className="mds-dialog" role="dialog" aria-label="Excluir projeto">
            <div className="mds-dialog__head"><h3>Excluir este projeto?</h3><IconButton size="sm" variant="plain" label="Fechar" icon={Plus} style={{ rotate: '45deg' }} /></div>
            <div className="mds-dialog__body">Os 15 cards e as imagens geradas saem da biblioteca. Dá para recuperar pela lixeira por 30 dias.</div>
            <div className="mds-dialog__foot"><Button variant="secondary">Cancelar</Button><Button variant="danger" icon={Trash2}>Excluir</Button></div>
          </div>
        </div>
        <div>
          <Label>Vazio</Label>
          <div className="mds-empty">
            <span className="mds-empty__art"><GalleryHorizontal aria-hidden="true" /></span>
            <strong className="mds-lg">Nenhum projeto ainda</strong>
            <p>Comece por um tema ou escolha um modelo da comunidade.</p>
            <Button icon={Plus} size="sm">Criar o primeiro</Button>
          </div>
        </div>
      </div>
    </div>
  );
}

const SWATCHES = ['bg', 'surface', 'surface-raised', 'surface-hover', 'border', 'border-strong', 'border-input', 'text', 'text-muted', 'text-subtle', 'accent', 'accent-soft', 'accent-text', 'aurora', 'danger', 'success', 'warning'];
const SCALE = [['hero', 'Da ideia ao carrossel'], ['h1', 'Título de página'], ['h2', 'Título de seção'], ['title', 'Título de cartão e diálogo'], ['lg', 'Destaque de interface'], ['md', 'Texto de leitura e briefing'], ['base', 'Texto padrão de controles e listas'], ['sm', 'Rótulos de campo e botões pequenos'], ['xs', 'Legendas, metadados, contadores'], ['eyebrow', 'Rótulo de seção']];

function Foundations() {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.3fr) minmax(0, 1fr)', gap: 40 }}>
      <div>
        <Label>Escala tipográfica</Label>
        <div style={{ display: 'grid' }}>
          {SCALE.map(([k, txt]) => (
            <div key={k} style={{ display: 'grid', gridTemplateColumns: '88px 1fr', gap: 16, alignItems: 'baseline', padding: '10px 0', borderBottom: '1px solid var(--mds-border)' }}>
              <span className="mds-xs mds-subtle mds-num">{k} · {`${getVar(k, 'size')}`}</span>
              <span style={{
                fontFamily: `var(--mds-type-${k}-font)`, fontSize: `var(--mds-type-${k}-size)`, lineHeight: `var(--mds-type-${k}-line)`,
                fontWeight: `var(--mds-type-${k}-weight)`, letterSpacing: `var(--mds-type-${k}-tracking)`,
                textTransform: k === 'eyebrow' ? 'uppercase' : undefined, color: k === 'eyebrow' ? 'var(--mds-accent-text)' : undefined,
                whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
              }}>{txt}</span>
            </div>
          ))}
        </div>
      </div>
      <div>
        <Label>Cores por papel</Label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
          {SWATCHES.map((s) => (
            <div key={s} style={{ display: 'grid', gap: 6 }}>
              <span style={{ height: 44, borderRadius: 10, background: `var(--mds-${s})`, border: '1px solid var(--mds-border-strong)' }} />
              <span className="mds-xs mds-muted">{s}</span>
            </div>
          ))}
        </div>
        <p className="mds-xs mds-subtle" style={{ display: 'flex', gap: 6, marginTop: 16 }}><Info size={14} aria-hidden="true" />Paleta atual da Moont, sem mudança. 28 pares de contraste, todos AA.</p>
      </div>
    </div>
  );
}

const TYPE_SIZES = { hero: 64, h1: 48, h2: 32, title: 22, lg: 18, md: 16, base: 14, sm: 13, xs: 12, eyebrow: 11 };
function getVar(k) { return `${TYPE_SIZES[k]}px`; }

export default function DesignSystemPage() {
  const params = new URLSearchParams(window.location.search);
  const [display, setDisplay] = useState(DISPLAY_FONTS.some((f) => f.value === params.get('fonte')) ? params.get('fonte') : 'bricolage');
  const displayCss = DISPLAY_FONTS.find((f) => f.value === display).css;
  return (
    <div className="mds" style={{ minHeight: '100vh', '--mds-font-display': displayCss }}>
      <header style={{ position: 'sticky', top: 0, zIndex: 5, height: 64, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 32px', background: 'color-mix(in srgb, var(--mds-bg) 82%, transparent)', backdropFilter: 'blur(14px)', borderBottom: '1px solid var(--mds-border)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <img src="/moont-mark.svg" alt="" width={28} height={28} />
          <strong style={{ font: '600 18px/1 var(--mds-font-display)', letterSpacing: '-0.02em' }}>Moont</strong>
          <Badge>Sistema visual · rascunho</Badge>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <PillSelect label="Fonte de títulos" icon={Type} value={display} onChange={setDisplay} options={DISPLAY_FONTS} />
        </div>
      </header>
      <main style={{ maxWidth: 'var(--mds-layout-content-max)', margin: '0 auto', padding: '0 32px 96px' }}>
        <DsSection eyebrow="01 · Tela" title="Criar projeto" intro="Composição da tela de criação com as primitivas novas: tipo do projeto, formato, idioma, briefing e modelos.">
          <CreateScreen />
        </DsSection>
        <DsSection eyebrow="02 · Editor" title="Painel da marca, refeito" intro="Mesmos controles do painel atual de logo, com hierarquia: uma ação principal, secundárias contidas, seção por card separada.">
          <EditorPanel />
        </DsSection>
        <DsSection eyebrow="03 · Primitivas" title="Componentes base" intro="Cada componente com variantes, tamanhos e estados. Foco visível no teclado em todos.">
          <Primitives />
        </DsSection>
        <DsSection eyebrow="04 · Fundamentos" title="Tipografia e cor">
          <Foundations />
        </DsSection>
      </main>
    </div>
  );
}
