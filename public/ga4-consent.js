/* GA4 com consentimento básico: nada do Google é carregado antes do "Aceitar".
 * Arquivo externo para manter a CSP sem script inline. O ID de medição vem do
 * atributo data-ga4-id da tag em index.html; sem ID, o arquivo fica inerte.
 * Só vale no domínio de produção e nunca em páginas com segredo na URL. */
(function ga4ComConsentimento() {
  var CHAVE = 'ga4_consent';
  var CHAVE_MKT = 'mkt_consent';
  var HOSTS = ['moont.ai', 'www.moont.ai'];
  var UTMS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
  var id = (document.currentScript && document.currentScript.dataset.ga4Id) || '';
  var carregado = false;
  var ligado = false;
  var aviso = null;

  function podeMedir() {
    var local = window.location;
    if (!id || HOSTS.indexOf(local.hostname) === -1) return false;
    if (local.pathname === '/redefinir-senha' || local.pathname.indexOf('/admin') === 0) return false;
    return !new URLSearchParams(local.search).has('share');
  }

  function urlLimpa(href) {
    try {
      var url = new URL(href);
      var query = new URLSearchParams();
      UTMS.forEach(function (chave) {
        var valor = url.searchParams.get(chave);
        if (valor) query.set(chave, valor);
      });
      var texto = query.toString();
      return url.origin + url.pathname + (texto ? '?' + texto : '');
    } catch (erro) {
      return '';
    }
  }

  function ler() {
    try { return window.localStorage.getItem(CHAVE); } catch (erro) { return null; }
  }

  function gravar(valor) {
    try { window.localStorage.setItem(CHAVE, valor); } catch (erro) { /* vale só nesta página */ }
  }

  // O gtag exige o objeto `arguments`, não um array.
  function gtag() { window.dataLayer.push(arguments); }

  function ligar() {
    if (ligado || !podeMedir()) return;
    ligado = true;
    window['ga-disable-' + id] = false;
    // Aceitou de novo depois de recusar: o gtag já está na página.
    if (carregado) {
      gtag('consent', 'update', { analytics_storage: 'granted' });
      return;
    }
    carregado = true;
    window.dataLayer = window.dataLayer || [];
    gtag('consent', 'default', {
      analytics_storage: 'granted',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    });
    // A tag do Google envia um page_view por conta própria, antes de ler o
    // `config`. O `set` precisa vir antes do `js` para esse envio (e todos os
    // eventos) levar o endereço limpo; por isso também não há page_view manual.
    var enderecos = { page_location: urlLimpa(window.location.href) };
    enderecos.page_referrer = document.referrer ? urlLimpa(document.referrer) : '';
    gtag('set', enderecos);
    gtag('js', new Date());
    gtag('config', id, { send_page_view: false });
    var script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
    document.head.appendChild(script);
  }

  // Só o nome: propriedades nunca saem daqui.
  function evento(nome) {
    if (ligado && podeMedir()) gtag('event', nome);
  }

  function apagarCookies() {
    var dominio = window.location.hostname.replace(/^www\./, '');
    document.cookie.split(';').forEach(function (par) {
      var nome = par.split('=')[0].trim();
      if (nome.indexOf('_ga') !== 0) return;
      ['', '; domain=.' + dominio].forEach(function (escopo) {
        document.cookie = nome + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + escopo;
      });
    });
  }

  // Sem recarregar a página, para não cortar uma geração ou edição no studio.
  // `ga-disable` é a chave oficial que impede o gtag de enviar e de gravar cookie.
  function desligar() {
    if (carregado) {
      window['ga-disable-' + id] = true;
      if (ligado) gtag('consent', 'update', { analytics_storage: 'denied' });
    }
    ligado = false;
    apagarCookies();
  }

  // Medição própria da Elevessy (/t/t.js, servido pelo próprio domínio).
  // Sem aceite o evento entra anônimo no nosso banco e não vai a GA4 nem Meta.
  function rastreio(consentiu) {
    if (!window.elv) {
      window.elv = function () { (window.elv.q = window.elv.q || []).push(arguments); };
    }
    if (consentiu !== undefined) window.elv('consent', consentiu);
  }

  function carregarRastreio() {
    rastreio();
    var script = document.createElement('script');
    script.defer = true;
    script.src = '/t/t.js';
    document.head.appendChild(script);
  }

  function lerMarketing() {
    try { return window.localStorage.getItem(CHAVE_MKT); } catch (erro) { return null; }
  }

  function gravarMarketing(valor) {
    try { window.localStorage.setItem(CHAVE_MKT, valor); } catch (erro) { /* vale só nesta página */ }
  }

  // Uma escolha por categoria; "Essenciais" não entra porque não pode ser desligada.
  function aplicar(analise, marketing) {
    gravar(analise ? 'granted' : 'denied');
    gravarMarketing(marketing ? 'granted' : 'denied');
    if (analise) ligar(); else desligar();
    rastreio(marketing);
  }

  function revogar() {
    aplicar(false, false);
  }

  function fechar() {
    if (aviso) aviso.remove();
    aviso = null;
  }

  function criar(tag, estilo, texto) {
    var no = document.createElement(tag);
    no.style.cssText = estilo;
    if (texto) no.textContent = texto;
    return no;
  }

  var CATEGORIAS = [
    {
      chave: 'essenciais',
      nome: 'Essenciais',
      fixa: true,
      descricao: 'Fazem o site funcionar: login, segurança e a lembrança desta escolha. Ficam sempre ligados.',
      itens: ['Sessão da sua conta Moont', 'Sua escolha de cookies (ga4_consent e mkt_consent)'],
    },
    {
      chave: 'analise',
      nome: 'Análise e desempenho',
      descricao: 'Mostram quais páginas são visitadas e como o site é usado, para aperfeiçoarmos o Moont.',
      itens: ['Google Analytics: cookies _ga e _ga_*'],
    },
    {
      chave: 'marketing',
      nome: 'Marketing e anúncios',
      descricao: 'Medem o resultado dos nossos anúncios. Sem esta permissão contamos as visitas sem identificar você.',
      itens: [
        'Medição própria do Moont: cookie _elv_cid e origem da campanha (elv_*)',
        'Envio dessa medição ao Google Analytics e à Meta, feito pelo nosso servidor',
        'Cookies da Meta (_fbp e _fbc), quando já existirem no seu navegador',
      ],
    },
  ];

  var ESTILO_CAIXA = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:2147483000;max-width:520px;max-height:calc(100vh - 24px);overflow-y:auto;margin:0 auto;padding:16px;border-radius:14px;background:#14161d;color:#f3f0e7;border:1px solid #3a3e4b;box-shadow:0 12px 40px rgba(0,0,0,.45);font:14px/1.45 system-ui,sans-serif;';
  var ESTILO_BOTAO = 'flex:1;min-height:44px;padding:0 10px;border-radius:10px;border:1px solid #f3f0e7;background:transparent;color:#f3f0e7;font:600 14px system-ui,sans-serif;cursor:pointer;';

  function botao(texto, acao) {
    var no = criar('button', ESTILO_BOTAO, texto);
    no.type = 'button';
    no.addEventListener('click', acao);
    return no;
  }

  function linhaBotoes(lista) {
    var linha = criar('div', 'display:flex;flex-wrap:wrap;gap:8px;');
    lista.forEach(function (b) { linha.appendChild(b); });
    return linha;
  }

  function linkPolitica() {
    var link = criar('a', 'color:#f3f0e7;text-decoration:underline;', 'Política de privacidade');
    link.href = '/privacidade';
    return link;
  }

  function novaCaixa(rotulo) {
    fechar();
    aviso = criar('div', ESTILO_CAIXA);
    aviso.setAttribute('role', 'dialog');
    aviso.setAttribute('aria-label', rotulo);
    return aviso;
  }

  // Tela curta: texto genérico e três saídas.
  function mostrarAviso() {
    var caixa = novaCaixa('Aviso de cookies');
    var texto = criar('p', 'margin:0 0 12px;', 'Usamos cookies e tecnologias parecidas para melhorar sua experiência, entender o uso do site e aperfeiçoar nossos serviços. Você pode aceitar todos, recusar os opcionais ou escolher quais permitir. ');
    texto.appendChild(linkPolitica());
    caixa.appendChild(texto);
    caixa.appendChild(linhaBotoes([
      botao('Personalizar', mostrarPreferencias),
      botao('Recusar', function () { fechar(); aplicar(false, false); }),
      botao('Aceitar todos', function () { fechar(); aplicar(true, true); }),
    ]));
    document.body.appendChild(caixa);
  }

  // Tela completa: o que cada categoria usa, com a escolha atual já marcada.
  function mostrarPreferencias() {
    var caixa = novaCaixa('Preferências de cookies');
    caixa.appendChild(criar('p', 'margin:0 0 12px;font-weight:600;font-size:16px;', 'Preferências de cookies'));
    var caixas = {};
    var atual = { analise: ler() === 'granted', marketing: lerMarketing() === 'granted' };
    CATEGORIAS.forEach(function (cat) {
      var bloco = criar('div', 'margin:0 0 12px;padding:12px;border:1px solid #3a3e4b;border-radius:10px;');
      var topo = criar('label', 'display:flex;align-items:center;justify-content:space-between;gap:12px;font-weight:600;cursor:pointer;');
      topo.appendChild(criar('span', '', cat.nome));
      var marca = criar('input', 'width:20px;height:20px;accent-color:#f3f0e7;');
      marca.type = 'checkbox';
      marca.setAttribute('data-categoria', cat.chave);
      marca.setAttribute('aria-label', cat.nome);
      marca.checked = cat.fixa ? true : atual[cat.chave];
      marca.disabled = !!cat.fixa;
      caixas[cat.chave] = marca;
      topo.appendChild(marca);
      bloco.appendChild(topo);
      bloco.appendChild(criar('p', 'margin:6px 0;color:#c9c5ba;', cat.descricao));
      var lista = criar('ul', 'margin:0;padding-left:18px;color:#c9c5ba;font-size:13px;');
      cat.itens.forEach(function (item) { lista.appendChild(criar('li', '', item)); });
      bloco.appendChild(lista);
      caixa.appendChild(bloco);
    });
    var rodape = criar('p', 'margin:0 0 12px;font-size:13px;', 'Você pode mudar isso quando quiser em "Preferências de cookies", no rodapé. ');
    rodape.appendChild(linkPolitica());
    caixa.appendChild(rodape);
    caixa.appendChild(linhaBotoes([
      botao('Salvar escolhas', function () {
        fechar();
        aplicar(!!caixas.analise.checked, !!caixas.marketing.checked);
      }),
      botao('Aceitar todos', function () { fechar(); aplicar(true, true); }),
    ]));
    document.body.appendChild(caixa);
  }

  // Do rodapé: quem já escolheu vê o detalhe para conferir e editar.
  function abrirPreferencias() {
    if (!podeMedir() || aviso || !document.body) return;
    if (ler() === null) mostrarAviso(); else mostrarPreferencias();
  }

  window.moontGA4 = { evento: evento, abrirPreferencias: abrirPreferencias, revogar: revogar };
  window.addEventListener('storage', function (mudanca) {
    if (mudanca.key === CHAVE && mudanca.newValue === 'denied') desligar();
    if (mudanca.key === CHAVE_MKT && mudanca.newValue === 'denied' && window.elv) window.elv('consent', false);
  });

  if (!podeMedir()) return;
  carregarRastreio();
  var escolha = ler();
  if (escolha === null) {
    mostrarAviso();
  } else {
    if (escolha === 'granted') ligar();
    // Quem aceitou o aviso antigo (só GA4) não autorizou marketing.
    rastreio(lerMarketing() === 'granted');
  }
})();
