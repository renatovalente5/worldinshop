// O comportamento do site: o cesto (guardado só no browser), o contador, o menu do telemóvel, as filas com setas, a
// galeria da ficha, os separadores da loja que mudam no sítio, a encomenda (com o Worker das encomendas e a Stripe), o
// obrigado, a revenda (sem data-api, na pré-visualização, não se envia nada: aparece o aviso) e o vídeo da capa.
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const T = JSON.parse(($('#textos') || {}).textContent || '{}');
  const raiz = document.documentElement;
  const reduzir = matchMedia('(prefers-reduced-motion: reduce)');

  // ——— a contagem das visitas (docs/ENCOMENDAS.md, §11): só no site a sério (o <body> traz data-contar, o /visita do
  // próprio domínio). Uma vez por página carregada, o caminho e o nome do sítio de onde a pessoa veio ('' sem referrer);
  // sem cookies e sem nada guardado no browser. Recarregar ou voltar atrás não é outra visita: a página diz o próprio
  // site. Os browsers comandados por programas (navigator.webdriver) não contam. Vem antes do resto, e nunca estraga a
  // página. ———
  try {
    const contarEm = document.body && document.body.dataset.contar;
    if (contarEm && navigator.sendBeacon && !navigator.webdriver) {
      let veioDe = '';
      try {
        const chegou = (performance.getEntriesByType('navigation')[0] || {}).type;
        veioDe = /^(reload|back_forward)$/.test(chegou) ? location.hostname : document.referrer ? new URL(document.referrer).hostname : '';
      } catch { veioDe = ''; }
      navigator.sendBeacon(contarEm, new Blob([JSON.stringify({ c: location.pathname, o: veioDe })], { type: 'text/plain' }));
    }
  } catch { /* a contagem nunca estraga a página */ }

  // ——— dinheiro ———
  const euros = (n) => {
    const v = Number(n).toFixed(2);
    return T.moeda === 'en' ? `€${v}` : `${v.replace('.', ',')} €`;
  };
  const escHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ——— o aviso (role=status) ———
  let avisoTempo;
  const avisar = (html, segundos = 5) => {
    const a = $('[data-aviso]');
    if (!a) return;
    a.innerHTML = html;
    a.hidden = false;
    requestAnimationFrame(() => a.classList.add('aviso--visivel'));
    clearTimeout(avisoTempo);
    avisoTempo = setTimeout(() => {
      a.classList.remove('aviso--visivel');
      setTimeout(() => { a.hidden = true; }, 300);
    }, segundos * 1000);
  };

  // ——— o cesto: [{ id, q }] no localStorage ———
  const CHAVE = 'wis-cesto';
  const lerCesto = () => {
    try { const c = JSON.parse(localStorage.getItem(CHAVE) || '[]'); return Array.isArray(c) ? c.filter((x) => x && x.id && x.q > 0) : []; } catch { return []; }
  };
  const gravarCesto = (c) => {
    try { localStorage.setItem(CHAVE, JSON.stringify(c)); } catch { /* sem armazenamento: o cesto vive só nesta página */ }
    contador();
  };
  const contador = () => {
    const n = lerCesto().reduce((s, x) => s + x.q, 0);
    $$('[data-cesto-n]').forEach((e) => { e.textContent = n; e.hidden = n === 0; });
  };
  contador();
  addEventListener('storage', (e) => { if (e.key === CHAVE) { contador(); desenharCesto(); if (typeof desenharResumo === 'function') desenharResumo(); } });

  let catalogoPromessa;
  const catalogo = () => (catalogoPromessa ||= fetch(document.body.dataset.catalogo).then((r) => r.json()).catch(() => ({})));

  // ——— o Worker das encomendas (data-api; vazio na pré-visualização: aí nada sai do browser) ———
  const API = document.body.dataset.api || '';
  const LINGUA = raiz.lang.toLowerCase().startsWith('en') ? 'en' : 'pt';
  const eurosC = (c) => euros(c / 100);
  const enc = encodeURIComponent;
  const pedir = (caminho, { corpo, token } = {}) => fetch(API + caminho, {
    method: corpo === undefined ? 'GET' : 'POST',
    headers: { ...(corpo === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  }).then(async (r) => ({ ok: r.ok, status: r.status, j: await r.json().catch(() => ({})) }));
  const separador = {
    ler: (k) => { try { return JSON.parse(sessionStorage.getItem(k) || 'null'); } catch { return null; } },
    gravar: (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* sem armazenamento */ } },
    largar: (k) => { try { sessionStorage.removeItem(k); } catch { /* sem armazenamento */ } },
  };
  const PAGAMENTO = 'wis-pagamento'; // { e, c }: a encomenda que foi para a Stripe (para o «voltar» do browser)
  const DADOS = 'wis-dados'; // o que a pessoa escreveu (para voltar da Stripe com tudo preenchido)
  const PAGAS = ['paga', 'pronta', 'enviada', 'entregue'];

  // ——— a encomenda que ficou a meio na página do pagamento ———
  // Quem volta da Stripe sem pagar deixou uma encomenda aberta, que ainda lhe guarda as peças. Fecha-se (POST
  // /encomenda/desistir, sem emails) ANTES de perguntar o que está esgotado: senão a última peça, que é da própria
  // pessoa, contava como se tivesse acabado. O «Voltar» da página da Stripe traz o número e a chave (`a`); o do browser
  // não traz nada, mas a encomenda ficou guardada neste separador.
  // → null: não há nenhuma. Ou { ficou }: 'fechada'; 'feita', se afinal pagou nesse instante, ou o Multibanco já deu a
  // referência (`vai`: o obrigado dela); 'aberta', sem resposta, ou se a página da Stripe não se fechou: fica guardada
  // para se tentar outra vez, e até lá não se sabe o que está esgotado.
  let aFechar = null;
  const fecharAMeio = (a = separador.ler(PAGAMENTO)) => {
    if (aFechar && (!a || a.e === aFechar.e)) return aFechar.p;
    if (!API || !a || !a.e || !a.c) return Promise.resolve(null);
    const p = pedir('/encomenda/desistir', { corpo: { e: a.e, c: a.c } }).then(({ ok, status, j }) => {
      if (ok && (j.feita === true || PAGAS.includes(j.estado))) return { ficou: 'feita', vai: `${document.body.dataset.obrigadoUrl}?e=${enc(a.e)}&c=${enc(a.c)}${typeof j.s === 'string' ? `&s=${enc(j.s)}` : ''}` };
      if (status !== 404 && (!ok || j.estado === 'pendente')) throw new Error('aberta');
      separador.largar(PAGAMENTO);
      return { ficou: 'fechada' };
    }).catch(() => { aFechar = null; separador.gravar(PAGAMENTO, { e: a.e, c: a.c }); return { ficou: 'aberta' }; });
    aFechar = { e: a.e, p };
    return p;
  };

  // ——— o stock: as linhas esgotadas (GET /stock do Worker das encomendas; docs/ENCOMENDAS.md, §10) ———
  // Um Set dos ids, ou null se não se sabe (sem data-api, na pré-visualização, sem rede, ou com uma encomenda a meio por
  // fechar): aí fica o que o build deixou.
  // As que o /checkout disse que esgotaram entretanto ficam um minuto neste separador (o GET /stock guarda-se 15 s).
  const SOUBE = 'wis-esgotados';
  let esgotadosPromessa;
  const esgotados = (fresco = false) => {
    if (fresco) esgotadosPromessa = null;
    if (!API) return Promise.resolve(null);
    return (esgotadosPromessa ||= fecharAMeio()
      .then((f) => (f && f.ficou === 'aberta' ? Promise.reject(new Error('a meio')) : fetch(`${API}/stock`, fresco || f ? { cache: 'no-store' } : {})))
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((j) => {
        const s = new Set(Array.isArray(j.esgotados) ? j.esgotados : []);
        try {
          const x = JSON.parse(sessionStorage.getItem(SOUBE) || 'null');
          if (x && x.ate > Date.now() && Array.isArray(x.ids)) x.ids.forEach((id) => s.add(id));
        } catch { /* sem armazenamento */ }
        return s;
      })
      .catch(() => null));
  };
  const soubeEsgotados = (ids) => {
    try { sessionStorage.setItem(SOUBE, JSON.stringify({ ids, ate: Date.now() + 60_000 })); } catch { /* sem armazenamento */ }
    esgotadosPromessa = esgotados().then((s) => { const n = new Set(s || []); ids.forEach((id) => n.add(id)); return n; });
  };
  // os cartões: «Esgotado» quando todas as linhas da peça estão esgotadas
  const marcarCartoes = () => {
    const cartoes = $$('[data-peca]');
    if (!cartoes.length) return;
    esgotados().then((fora) => {
      if (!fora) return;
      const pinta = (cat) => cartoes.forEach((c) => {
        const id = c.dataset.peca;
        // as linhas que se compram (a peça com tamanhos ou opções está no catálogo sem preço: compram-se as variantes)
        const linhas = Object.keys(cat).filter((k) => (k === id || k.startsWith(`${id}~`) || k.startsWith(`${id}+`)) && cat[k] && cat[k].p != null);
        const e = $('[data-esgotado]', c);
        if (e) e.hidden = !(linhas.length && linhas.every((k) => fora.has(k)));
      });
      if (!fora.size) pinta({});
      else catalogo().then(pinta);
    });
  };
  marcarCartoes();

  // ——— a quantidade (− n +) ———
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-menos], [data-mais]');
    if (!b) return;
    const q = b.closest('[data-quantidade]');
    const i = q && $('input', q);
    if (!i) return;
    const v = Math.min(Number(i.max) || 99, Math.max(Number(i.min) || 1, (parseInt(i.value, 10) || 1) + (b.hasAttribute('data-mais') ? 1 : -1)));
    i.value = v;
    i.dispatchEvent(new Event('change', { bubbles: true }));
  });

  // ——— a ficha: a linha escolhida (a peça, e o tamanho e a opção) ———
  const idDaFicha = (f, troca = {}) => {
    const tam = troca.tamanho ?? $('input[name="tamanho"]:checked', f)?.value;
    const op = troca.opcao ?? $('input[name="opcao"]:checked', f)?.value;
    return f.dataset.id + (tam ? `~${tam}` : '') + (op ? `+${op}` : '');
  };
  // esgotada: o botão diz «Esgotado» e não junta; a pastilha que levaria a uma esgotada fica riscada (escolhe-se na
  // mesma, para se ver); e os dados estruturados da página dizem se ainda há alguma
  const stockDaFicha = (f, fora) => {
    const botao = $('button[type="submit"]', f);
    const rotulo = botao && $('span', botao);
    if (!rotulo) return;
    rotulo.dataset.texto ||= rotulo.textContent;
    const esgotada = fora.has(idDaFicha(f));
    botao.disabled = esgotada;
    rotulo.textContent = esgotada ? T.esgotado : rotulo.dataset.texto;
    $$('[data-quantidade] button, [data-quantidade] input', f).forEach((x) => { x.disabled = esgotada; });
    $$('input[name="tamanho"], input[name="opcao"]', f).forEach((i) => i.closest('.tamanho')?.classList.toggle('tamanho--esgotado', fora.has(idDaFicha(f, { [i.name]: i.value }))));
    const tams = $$('input[name="tamanho"]', f).map((i) => `~${i.value}`);
    const ops = $$('input[name="opcao"]', f).map((i) => `+${i.value}`);
    const todas = (tams.length ? tams : ['']).flatMap((a) => (ops.length ? ops : ['']).map((o) => f.dataset.id + a + o));
    const disponivel = `https://schema.org/${todas.every((id) => fora.has(id)) ? 'OutOfStock' : 'InStock'}`;
    $$('script[type="application/ld+json"]').forEach((s) => {
      try {
        const ld = JSON.parse(s.textContent);
        if (ld['@type'] !== 'Product' || !ld.offers || ld.offers.availability === disponivel) return;
        ld.offers.availability = disponivel;
        s.textContent = JSON.stringify(ld);
      } catch { /* não é o do produto */ }
    });
  };
  const fichas = $$('form[data-juntar]');
  if (fichas.length) {
    esgotados().then((fora) => {
      if (!fora) return;
      fichas.forEach((f) => {
        stockDaFicha(f, fora);
        f.addEventListener('change', (e) => { if (e.target.name === 'tamanho' || e.target.name === 'opcao') stockDaFicha(f, fora); });
      });
    });
  }

  // ——— juntar ao cesto (a ficha) ———
  $$('form[data-juntar]').forEach((f) => f.addEventListener('submit', (e) => {
    e.preventDefault();
    if ($('button[type="submit"]', f)?.disabled) return;
    const q = Math.max(1, Math.min(20, parseInt(f.q.value, 10) || 1));
    const id = idDaFicha(f);
    const c = lerCesto();
    const x = c.find((y) => y.id === id);
    if (x) x.q = Math.min(99, x.q + q); else c.push({ id, q });
    gravarCesto(c);
    avisar(`<span>${T.juntou}</span> <a href="${document.body.dataset.cestoUrl}">${T.verCesto}</a>`);
  }));

  // ——— as escolhas na ficha: o preço passa a ser o do tamanho escolhido; a escolha com foto mostra-a na galeria ———
  $$('form[data-juntar]').forEach((f) => f.addEventListener('change', (e) => {
    if (e.target.name !== 'tamanho' && e.target.name !== 'opcao') return;
    const preco = $('[data-ficha-preco]');
    if (e.target.name === 'tamanho' && preco) preco.textContent = euros(e.target.dataset.preco);
    const medida = $('[data-ficha-medida]'); // o preço por litro ou por quilo, nos alimentos
    if (e.target.name === 'tamanho' && medida) medida.textContent = e.target.dataset.medida || '';
    const g = $('[data-galeria]');
    if (e.target.dataset.foto && g && g.mostrar) g.mostrar(Number(e.target.dataset.foto), false);
  }));

  // ——— a página do cesto ———
  // Desenha-se logo que chega o catálogo (do próprio site). O stock vem do Worker das encomendas e chega depois: só
  // redesenha se uma linha do cesto esgotou (o «Esgotado» e o aviso). Até ao primeiro desenho, o rodapé espera
  // escondido («cesto-espera», posto pelo cestoCorpo): não aparece logo abaixo do título para depois saltar.
  function desenharCesto() {
    const raizCesto = $('[data-cesto]');
    if (!raizCesto) return;
    catalogo().then((cat) => {
      pintarCesto(raizCesto, cat, null);
      esgotados().then((fora) => { if (fora && lerCesto().some((x) => fora.has(x.id))) pintarCesto(raizCesto, cat, fora); });
    });
  }
  function pintarCesto(raizCesto, cat, fora) {
    const c = lerCesto().filter((x) => cat[x.id] && cat[x.id].p != null);
    $('[data-cesto-vazio]', raizCesto).hidden = c.length > 0;
    $('[data-cesto-cheio]', raizCesto).hidden = c.length === 0;
    document.body.classList.remove('cesto-espera');
    if (!c.length) return;
    // uma linha esgotada não segue para a encomenda: diz-se qual, e o «Finalizar» só volta sem ela
    const esgotada = (id) => Boolean(fora && fora.has(id));
    const algumaEsgotada = c.some((x) => esgotada(x.id));
    $('[data-cesto-esgotado]', raizCesto).hidden = !algumaEsgotada;
    $('[data-cesto-seguir]', raizCesto).hidden = algumaEsgotada;
    $('[data-cesto-lista]', raizCesto).innerHTML = c.map((x) => {
      const p = cat[x.id];
      return `<li class="cesto__item${esgotada(x.id) ? ' cesto__item--esgotado' : ''}" data-item="${escHtml(x.id)}">
        <a class="cesto__foto" href="${p.u}"><img src="${p.f}" alt="" width="96" height="96" loading="lazy"></a>
        <div class="cesto__nome"><a href="${p.u}">${escHtml(p.n)}</a><small>${euros(p.p)}</small>${esgotada(x.id) ? `<em class="cesto__esgotado">${T.esgotado}</em>` : ''}</div>
        <div class="quantidade quantidade--pequena" data-quantidade>
          <button type="button" data-menos aria-label="${T.menos}"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg></button>
          <input type="number" min="1" max="99" value="${x.q}" inputmode="numeric" aria-label="${escHtml(p.n)}">
          <button type="button" data-mais aria-label="${T.mais}"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>
        </div>
        <b class="cesto__total">${euros(p.p * x.q)}</b>
        <button type="button" class="cesto__tirar" data-tirar aria-label="${T.remover}: ${escHtml(p.n)}"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
      </li>`;
    }).join('');
    const sub = c.reduce((s, x) => s + cat[x.id].p * x.q, 0);
    $('[data-cesto-subtotal]', raizCesto).textContent = euros(sub);
    const falta = 50 - sub;
    $('[data-cesto-portes]', raizCesto).textContent = falta > 0 ? T.faltam.replace('{v}', euros(falta)) : T.temGratis;
  }
  document.addEventListener('change', (e) => {
    const item = e.target.closest('[data-item]');
    if (!item || e.target.type !== 'number') return;
    const c = lerCesto();
    const x = c.find((y) => y.id === item.dataset.item);
    if (x) x.q = Math.max(1, Math.min(99, parseInt(e.target.value, 10) || 1));
    gravarCesto(c);
    desenharCesto();
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tirar]');
    if (!b) return;
    const id = b.closest('[data-item]').dataset.item;
    gravarCesto(lerCesto().filter((x) => x.id !== id));
    desenharCesto();
  });
  desenharCesto();

  // ——— partilhar o cesto: uma ligação com as peças (a loja manda-a a um cliente pelo WhatsApp; ele abre-a e paga) ———
  // As peças vão como «id:quantidade» separadas por vírgulas, com tudo o que não é letra, algarismo, «-» ou «.» em %XX:
  // o WhatsApp faz negrito com *, itálico com _ e risca com ~, e estragava a ligação.
  if ($('[data-cesto]')) {
    const recebido = new URLSearchParams(location.search).get('cesto');
    if (recebido != null) {
      const itens = recebido.split(',').map((s) => {
        const [id, q] = s.split(':');
        return { id, q: Math.max(1, Math.min(99, parseInt(q, 10) || 1)) };
      }).filter((x) => x.id);
      catalogo().then((cat) => {
        const bons = itens.filter((x) => cat[x.id] && cat[x.id].p != null);
        history.replaceState(null, '', location.pathname);
        if (!bons.length) return;
        gravarCesto(bons);
        desenharCesto();
        avisar(escHtml(T.cestoRecebido));
      });
    }
  }
  document.addEventListener('click', async (e) => {
    if (!e.target.closest('[data-cesto-partilhar]')) return;
    const c = lerCesto();
    if (!c.length) return;
    const seguro = (s) => encodeURIComponent(s).replace(/[!'()*~_]/g, (x) => `%${x.charCodeAt(0).toString(16).toUpperCase()}`);
    const ligacao = `${location.origin}${location.pathname}?cesto=${seguro(c.map((x) => `${x.id}:${x.q}`).join(','))}`;
    if (navigator.share) {
      try { await navigator.share({ title: T.partilharTitulo, url: ligacao }); return; } catch (err) { if (err && err.name === 'AbortError') return; }
    }
    try {
      await navigator.clipboard.writeText(ligacao);
      avisar(escHtml(T.ligacaoCopiada), 6);
    } catch {
      avisar(`${escHtml(T.ligacaoCopiar)} <a href="${escHtml(ligacao)}">${escHtml(ligacao)}</a>`, 15);
    }
  });

  // as contas da encomenda: as regras do Worker (o mesmo ficheiro) e o catálogo da loja, feito com o site
  let lojaPromessa;
  const carregarLoja = (fresco = false) => {
    if (fresco) lojaPromessa = null;
    return (lojaPromessa ||= Promise.all([
      import(document.body.dataset.regras),
      fetch(document.body.dataset.dados, fresco ? { cache: 'reload' } : {}).then((r) => (r.ok ? r.json() : Promise.reject(r.status))),
    ]).then(([regras, catalogo]) => ({ regras, catalogo })).catch((e) => { lojaPromessa = null; throw e; }));
  };

  // ——— a encomenda ———
  const E = $('[data-encomenda]');
  function desenharResumo() {
    if (E) E.desenhar();
  }
  if (E) {
    const aviso = $('[data-encomenda-aviso]', E);
    const resumoAviso = $('[data-resumo-aviso]', E);
    const botao = $('[data-encomendar]', E);
    const textoBotao = botao.innerHTML;
    const CAMPOS = ['nome', 'email', 'telefone', 'nif', 'morada', 'codigoPostal', 'localidade', 'pais', 'loja'];
    const valor = (n) => (E.elements[n] ? String(E.elements[n].value || '').trim() : '');
    const escolha = (n) => ($(`input[name="${n}"]:checked`, E) || {}).value || '';
    let contas = null; // as últimas contas: { linhas, c }
    let aVoltar = false; // de volta da Stripe, enquanto a encomenda a meio se fecha: o resumo desenha-se já, sem o stock
    const mostrarAviso = (html) => {
      aviso.innerHTML = html;
      aviso.hidden = !html;
      if (html) aviso.scrollIntoView({ block: 'nearest', behavior: reduzir.matches ? 'auto' : 'smooth' });
    };
    const pronto = () => { botao.removeAttribute('aria-busy'); botao.innerHTML = textoBotao; E.desenhar(); };
    const marcar = (n) => {
      const c = $(`[data-campo="${n}"]`, E);
      if (!c) return;
      c.classList.add('campo--erro');
      const i = $('input, select', c);
      if (i) i.focus();
    };
    E.desenhar = () => Promise.all([carregarLoja(), aVoltar ? null : esgotados()]).then(([{ regras, catalogo }, fora]) => {
      const linhas = lerCesto().filter((x) => catalogo.produtos[x.id]).map((x) => ({ id: x.id, qtd: Math.min(regras.LIMITES.qtd, x.q) }));
      if (!linhas.length) { location.replace(document.body.dataset.cestoUrl); return; }
      const entrega = escolha('entrega');
      const c = regras.contas(catalogo, { linhas, entrega, pais: entrega === 'ue' ? valor('pais') : 'PT', codigoPostal: valor('codigoPostal'), lingua: LINGUA });
      contas = { linhas, c };
      if (c.erro) { mostrarAviso(escHtml(regras.erro(c.erro.chave, LINGUA))); return; }
      $('[data-resumo-lista]', E).innerHTML = c.linhas.map((l) => `<li><span>${l.qtd} × ${escHtml(l.nome)}</span><b>${eurosC(l.total_cents)}</b></li>`).join('');
      $('[data-resumo-subtotal]', E).textContent = eurosC(c.subtotal_cents);
      const p = c.portes || {};
      const gratisAcima = c.subtotal_cents >= catalogo.entrega.gratis_cents;
      let portes = '';
      let parar = '';
      if (p.estado === 'loja' || p.estado === 'gratis') portes = T.gratis;
      else if (p.estado === 'ok') portes = eurosC(p.cents);
      else if (p.estado === 'sem-zona' && entrega === 'ctt' && !regras.codigoPostalPt(valor('codigoPostal'))) portes = gratisAcima ? T.gratis : `<small>${T.portesCodigo}</small>`;
      else if (p.estado === 'sem-zona' && entrega === 'ue' && !valor('pais')) portes = `<small>${T.portesPais}</small>`;
      else { portes = '—'; parar = regras.erro(p.estado || 'sem-zona', LINGUA); }
      // uma linha esgotada (o stock): volta-se ao cesto para a tirar
      const esgotada = fora ? c.linhas.find((l) => fora.has(l.id)) : null;
      $('[data-resumo-portes]', E).innerHTML = portes;
      $('[data-resumo-total]', E).textContent = c.total_cents != null ? eurosC(c.total_cents)
        : portes === T.gratis ? eurosC(c.subtotal_cents) : parar ? '—' : `${eurosC(c.subtotal_cents)} ${T.aConfirmar}`;
      resumoAviso.innerHTML = esgotada ? `${escHtml(regras.erro('esgotado', LINGUA, { nome: esgotada.nome }))} <a href="${escHtml(document.body.dataset.cestoUrl)}">${T.verCesto}</a>`
        : parar ? `${escHtml(parar)} <a href="${escHtml(document.body.dataset.whatsappUrl)}" target="_blank" rel="noopener">${T.whatsapp}</a>` : '';
      resumoAviso.hidden = !esgotada && !parar;
      botao.disabled = Boolean(esgotada) || Boolean(parar) || botao.hasAttribute('aria-busy');
      const ctt = $('[data-entrega-preco="ctt"]', E);
      if (ctt) {
        ctt.dataset.original ||= ctt.innerHTML;
        ctt.innerHTML = gratisAcima ? T.gratis : ctt.dataset.original;
      }
      const morada = entrega === 'ctt' || entrega === 'ue';
      $('[data-so-morada]', E).hidden = !morada;
      $('[data-so-ue]', E).hidden = entrega !== 'ue';
      $('[data-so-loja]', E).hidden = entrega !== 'loja';
      ['morada', 'codigoPostal', 'localidade'].forEach((n) => { E.elements[n].required = morada; });
      E.elements.pais.required = entrega === 'ue';
    }).catch(() => mostrarAviso(escHtml(T.semRede)));

    E.addEventListener('change', (e) => { if (['entrega', 'pais', 'codigoPostal'].includes(e.target.name)) E.desenhar(); });
    /* O que se escreveu guarda-se ao ir pagar e, daí em diante, a cada mudança: a morada corrigida nunca volta à antiga. */
    const guardarDados = () => separador.gravar(DADOS, { ...Object.fromEntries(CAMPOS.map((k) => [k, valor(k)])), entrega: escolha('entrega'), pagamento: escolha('pagamento') });
    E.addEventListener('input', (e) => {
      e.target.closest('.campo')?.classList.remove('campo--erro');
      if (e.target.name === 'codigoPostal') E.desenhar();
      if (separador.ler(DADOS)) guardarDados();
    });
    E.addEventListener('submit', (e) => {
      e.preventDefault();
      $$('.campo--erro', E).forEach((x) => x.classList.remove('campo--erro'));
      mostrarAviso('');
      const falta = $$('input[required], select[required]', E).filter((i) => !i.closest('[hidden]') && !i.checkValidity());
      if (falta.length) {
        falta.forEach((i) => i.closest('.campo')?.classList.add('campo--erro'));
        falta[0].focus();
        avisar(`${T.falta}: ${falta.map((i) => escHtml(i.closest('.campo')?.querySelector('span')?.textContent || i.name)).join(', ')}.`);
        return;
      }
      if (!API) { avisar(escHtml(E.dataset.previa), 8); return; }
      if (!contas || contas.c.erro || contas.c.total_cents == null) { E.desenhar(); return; }
      const entrega = escolha('entrega');
      const morada = entrega !== 'loja';
      const corpo = {
        lingua: LINGUA,
        linhas: contas.linhas,
        entrega,
        loja: entrega === 'loja' ? valor('loja') : null,
        pagamento: escolha('pagamento'),
        cliente: {
          nome: valor('nome'), email: valor('email'), telefone: valor('telefone'), nif: valor('nif'),
          morada: morada ? valor('morada') : '', codigoPostal: morada ? valor('codigoPostal') : '', localidade: morada ? valor('localidade') : '',
          pais: entrega === 'ue' ? valor('pais') : 'PT',
        },
        total_cents: contas.c.total_cents,
      };
      guardarDados();
      botao.disabled = true;
      botao.setAttribute('aria-busy', 'true');
      botao.innerHTML = `<span>${escHtml(T.abrir)}</span>`;
      fecharAMeio().then((f) => {
        if (f && f.ficou === 'feita') { location.replace(f.vai); return new Promise(() => {}); }
        return pedir('/checkout', { corpo });
      }).then(({ ok, status, j }) => {
        if (ok && j.url) {
          separador.gravar(PAGAMENTO, { e: j.encomenda, c: j.chave });
          location.href = j.url;
          return;
        }
        // o stock: uma peça esgotou entretanto (o resumo passa a dizê-lo e a parar), ou há menos do que se pede
        if (status === 409 && j.campo === 'stock') {
          const fora = (Array.isArray(j.esgotados) ? j.esgotados : []).filter((x) => x && x.ha === 0).map((x) => x.id);
          if (fora.length) soubeEsgotados(fora);
          pronto();
          mostrarAviso(fora.length ? '' : `${escHtml(j.erro || T.semRede)} <a href="${escHtml(document.body.dataset.cestoUrl)}">${T.verCesto}</a>`);
          if (fora.length) resumoAviso.scrollIntoView({ block: 'nearest', behavior: reduzir.matches ? 'auto' : 'smooth' });
          return;
        }
        // os preços ou os portes mudaram entretanto: refazer as contas com o catálogo novo
        if (status === 409) carregarLoja(true).catch(() => {});
        pronto();
        if (j.campo) marcar(j.campo);
        mostrarAviso(escHtml(j.erro || T.semRede));
      }).catch(() => { pronto(); mostrarAviso(escHtml(T.semRede)); });
    });

    /* O aviso leva a pessoa até ele, e por isso espera que a página pare: no iPhone, a que vem da memória volta ao topo e só uns
       100 ms depois desce para onde estava; a que se abre de novo só lá volta quando acaba de carregar, e o resumo desenha-se
       com o catálogo. Antes disso, a página voltava a fugir do aviso. No máximo, espera-se 6 segundos. */
    const parada = () => Promise.race([
      new Promise((ok) => { setTimeout(ok, 6000); }),
      Promise.all([carregarLoja().catch(() => {}), document.readyState === 'complete' || new Promise((ok) => { addEventListener('load', ok, { once: true }); })])
        .then(() => new Promise((ok) => { setTimeout(ok, 300); })),
    ]);
    /* De volta da Stripe sem pagar (?cancelado=&c=, ou o «voltar» do browser): os campos voltam a ter o que se escreveu, a
       encomenda que ficou a meio fecha-se e diz-se que não se cobrou nada. Se afinal ficou feita, segue para o obrigado. */
    const deVolta = () => {
      const q = new URLSearchParams(location.search);
      const pelaMorada = q.get('cancelado') && q.get('c') ? { e: q.get('cancelado'), c: q.get('c') } : null;
      if (q.has('cancelado')) history.replaceState(null, '', location.pathname); // a chave não fica na barra
      const d = separador.ler(DADOS);
      if (d && typeof d === 'object') {
        CAMPOS.forEach((k) => { if (typeof d[k] === 'string' && d[k] && E.elements[k]) E.elements[k].value = d[k]; });
        ['entrega', 'pagamento'].forEach((k) => {
          const r = typeof d[k] === 'string' && $$(`input[name="${k}"]`, E).find((x) => x.value === d[k]);
          if (r) r.checked = true;
        });
      }
      const a = pelaMorada || separador.ler(PAGAMENTO);
      if (!API || !a || !a.e || !a.c) return;
      aVoltar = true;
      const quieta = parada();
      fecharAMeio(a).then((f) => {
        if (f.ficou === 'feita') { location.replace(f.vai); return; }
        aVoltar = false;
        esgotados(true);
        E.desenhar();
        // quem já carregou outra vez em pagar vai a caminho: não precisa do aviso
        quieta.then(() => { if (!botao.hasAttribute('aria-busy')) mostrarAviso(escHtml(f.ficou === 'aberta' ? T.porSaber : T.naoConcluido)); });
      });
    };
    deVolta();
    E.desenhar();
    // ao voltar atrás para esta página (bfcache), ela volta como estava: com o botão em «A abrir o pagamento…»
    addEventListener('pageshow', (e) => {
      if (!e.persisted) return;
      pronto();
      deVolta();
    });
  }

  // ——— o obrigado: como está a encomenda (o Worker só dá o que a pessoa já sabe: sem email, telefone nem morada) ———
  const O = $('[data-obrigado]');
  if (O) {
    const ob = T.ob;
    const q = new URLSearchParams(location.search);
    const corpo = $('[data-obrigado-corpo]', O);
    const titulo = $('h1');
    const id = q.get('e');
    const chave = q.get('c');
    const sessao = q.get('s');
    const consulta = id && chave ? `e=${enc(id)}&c=${enc(chave)}${sessao ? `&s=${enc(sessao)}` : ''}` : sessao ? `s=${enc(sessao)}` : '';
    // a encomenda está feita: o cesto e o que se guardou para o «voltar» já não servem
    const feita = () => { gravarCesto([]); separador.largar(PAGAMENTO); separador.largar(DADOS); };
    const numero = (n) => `<strong class="obrigado__numero">${escHtml(n)}</strong>`;
    const mostrar = (t, html) => { if (titulo && t) titulo.textContent = t; corpo.innerHTML = html; };
    const desenhar = (e) => {
      if (['anulada', 'expirou', 'falhou', 'reembolsada'].includes(e.estado)) {
        const voltar = e.estado === 'expirou' || e.estado === 'falhou' ? `<p><a class="botao" href="${document.body.dataset.encomendaUrl}">${escHtml(ob.voltar)}</a></p>` : '';
        mostrar(ob.sua, `<p>${numero(e.encomenda)}: ${escHtml(ob[e.estado])}</p>${voltar}`);
        return;
      }
      feita();
      const pago = PAGAS.includes(e.estado);
      const mb = e.estado === 'pendente' && e.multibanco;
      const nome = e.cliente && e.cliente.nome ? `${escHtml(e.cliente.nome)}, ` : '';
      let ola = ob.recebemos.replace('{n}', nome).replace('{e}', numero(e.encomenda));
      if (!nome) ola = ola.charAt(0).toUpperCase() + ola.slice(1);
      const proximo = pago ? ob.paga : mb ? ob.mb : ob.espera;
      const loja = e.entrega === 'loja' && e.loja && T.lojas[e.loja] ? `<p>${escHtml(ob.loja.replace('{l}', T.lojas[e.loja]))}</p>` : '';
      const validade = mb && mb.validade ? new Date(mb.validade * 1000).toLocaleDateString(LINGUA === 'en' ? 'en-GB' : 'pt-PT', { timeZone: 'Europe/Lisbon', day: 'numeric', month: 'long' }) : '';
      const referencia = mb ? String(mb.referencia).replace(/\s/g, '').replace(/^(\d{3})(\d{3})(\d{3})$/, '$1 $2 $3') : '';
      const caixaMB = mb ? `<dl class="obrigado__multibanco"><div><dt>${ob.entidade}</dt><dd>${escHtml(mb.entidade)}</dd></div><div><dt>${ob.referencia}</dt><dd>${escHtml(referencia)}</dd></div><div><dt>${ob.valor}</dt><dd>${eurosC(e.total_cents)}</dd></div>${validade ? `<div><dt>${ob.ate}</dt><dd>${escHtml(validade)}</dd></div>` : ''}</dl>` : '';
      const linhas = (e.linhas || []).map((l) => `<li><span>${l.qtd} × ${escHtml(l.nome)}</span><b>${eurosC(l.total_cents)}</b></li>`).join('');
      mostrar(mb ? ob.falta : ob.titulo, `<p>${ola}</p><p>${escHtml(proximo)}</p>${caixaMB}${pago ? loja : ''}<p class="obrigado__nota">${escHtml(ob.spam)}</p>
        <div class="obrigado__resumo"><ul class="resumo__lista">${linhas}</ul>
        <p class="resumo__linha"><span>${ob.subtotal}</span><b>${eurosC(e.subtotal_cents)}</b></p>
        <p class="resumo__linha"><span>${ob.portes}</span><b>${e.portes_cents ? eurosC(e.portes_cents) : ob.gratis}</b></p>
        <p class="resumo__linha resumo__total"><span>${ob.total}</span><b>${eurosC(e.total_cents)}</b></p></div>`);
    };
    let ultimo = '';
    const ver = (tentativa) => {
      pedir(`/encomenda?${consulta}`).then(({ ok, status, j }) => {
        if (!ok) return Promise.reject(status);
        const marca = j.estado + (j.multibanco ? ':mb' : '');
        if (marca !== ultimo) { ultimo = marca; desenhar(j); }
        // o aviso da Stripe chega em segundos: enquanto não chega, pergunta-se outra vez, umas poucas vezes
        if (j.estado === 'pendente' && !j.multibanco && tentativa < 8) setTimeout(() => ver(tentativa + 1), 2500 + tentativa * 1000);
      }).catch((st) => {
        if (ultimo) return;
        if (st === 404) { mostrar(ob.sua, `<p>${escHtml(ob.naoExiste)}</p>`); return; }
        // sem rede: vinda da Stripe, só se chega aqui depois de pagar
        if (sessao) feita();
        mostrar(ob.titulo, `<p>${ob.simples.replace('{e}', numero(id || ''))}</p>`);
      });
    };
    if (!consulta) mostrar(ob.sua, `<p>${escHtml(ob.semEncomenda)}</p>`);
    else if (!API) mostrar(ob.titulo, `<p>${ob.simples.replace('{e}', numero(id || ''))}</p>`);
    else ver(0);
  }

  // ——— a revenda: entra-se com o email e um código que chega por email (na pré-visualização: o código é 123456 e nada
  // sai do browser); os preços de revenda só vêm do Worker, depois de entrar ———
  const R = $('[data-revenda]');
  if (R) {
    const SESSAO = 'wis-revenda'; // { email, token, expira } (30 dias)
    const portas = $('[data-revenda-portas]', R);
    const fEmail = $('[data-revenda-email]', R);
    const fCodigo = $('[data-revenda-codigo]', R);
    const cat = $('[data-revenda-catalogo]', R);
    const lerSessao = () => {
      try {
        const s = JSON.parse(localStorage.getItem(SESSAO) || 'null');
        return s && s.email && (!API || (s.token && Date.parse(s.expira) > Date.now())) ? s : null;
      } catch { return null; }
    };
    const gravarSessao = (s) => { try { if (s) localStorage.setItem(SESSAO, JSON.stringify(s)); else localStorage.removeItem(SESSAO); } catch { /* sem armazenamento */ } };
    const sair = (frase) => {
      gravarSessao(null);
      cat.hidden = true;
      portas.hidden = false;
      fCodigo.hidden = true;
      fCodigo.reset();
      if (frase) avisar(escHtml(frase), 6);
    };
    const entrar = (s) => {
      portas.hidden = true;
      cat.hidden = false;
      $('[data-revenda-ola]', R).textContent = T.ola.replace('{e}', s.email);
      if (!API) return;
      pedir('/revenda/precos', { token: s.token }).then(({ ok, status, j }) => {
        if (status === 401) { carregarLoja().then(({ regras }) => sair(regras.erro('revenda-sessao', LINGUA))).catch(() => sair()); return; }
        if (!ok) return;
        $$('[data-revenda-preco]', R).forEach((b) => {
          const c = j.precos && j.precos[b.dataset.revendaPreco];
          b.textContent = Number.isInteger(c) ? `${eurosC(c)} ${T.maisIva}` : T.sobConsulta;
        });
      }).catch(() => avisar(escHtml(T.semRede)));
    };
    let email = '';
    const s0 = lerSessao();
    if (s0) entrar(s0);
    fEmail.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!fEmail.email.checkValidity()) { fEmail.email.closest('.campo').classList.add('campo--erro'); fEmail.email.focus(); avisar(T.emailErrado); return; }
      fEmail.email.closest('.campo').classList.remove('campo--erro');
      email = fEmail.email.value.trim();
      const seguir = () => {
        fCodigo.hidden = false;
        fCodigo.codigo.focus();
        avisar(escHtml(T.codigoEnviado.replace('{e}', email)), 8);
      };
      if (!API) { seguir(); return; }
      pedir('/revenda/codigo', { corpo: { email, lingua: LINGUA } }).then(({ ok, j }) => {
        if (ok) seguir(); else avisar(escHtml(j.erro || T.semRede), 8);
      }).catch(() => avisar(escHtml(T.semRede)));
    });
    fCodigo.addEventListener('submit', (e) => {
      e.preventDefault();
      const codigo = fCodigo.codigo.value.trim();
      const errado = (frase) => { fCodigo.codigo.closest('.campo').classList.add('campo--erro'); avisar(escHtml(frase || T.codigoErrado), 6); };
      if (!/^\d{6}$/.test(codigo)) { errado(); return; }
      if (!API) {
        if (codigo !== '123456') { errado(); return; }
        gravarSessao({ email });
        entrar({ email });
        return;
      }
      pedir('/revenda/entrar', { corpo: { email, codigo } }).then(({ ok, j }) => {
        if (!ok || !j.token) { errado(j.erro); return; }
        const s = { email: j.email || email, token: j.token, expira: j.expira };
        gravarSessao(s);
        fCodigo.codigo.closest('.campo').classList.remove('campo--erro');
        entrar(s);
        cat.querySelector('input')?.focus();
      }).catch(() => avisar(escHtml(T.semRede)));
    });
    $('[data-revenda-sair]', R).addEventListener('click', () => sair());
    cat.addEventListener('submit', (e) => {
      e.preventDefault();
      const qs = $$('input[type="number"]', cat);
      // cada peça tem um mínimo (a Zaba Zabi vende às dúzias): 0 ou, pelo menos, o mínimo
      qs.forEach((i) => i.closest('.revenda__q').classList.remove('revenda__q--erro'));
      const curto = qs.find((i) => Number(i.value) > 0 && Number(i.value) < Number(i.dataset.minimo || 0));
      if (curto) {
        curto.closest('.revenda__q').classList.add('revenda__q--erro');
        curto.focus();
        avisar(escHtml(T.minimo.replace('{p}', curto.dataset.nome).replace('{n}', curto.dataset.minimo)), 5);
        return;
      }
      const linhas = qs.filter((i) => Number(i.value) > 0).map((i) => ({ id: i.name, qtd: Math.floor(Number(i.value)) }));
      if (!linhas.length) { avisar(T.nadaPedido, 4); return; }
      if (!API) { avisar(escHtml(R.dataset.previa), 8); return; }
      const s = lerSessao();
      if (!s) { sair(); return; }
      const b = $('button[type="submit"]', cat);
      b.disabled = true;
      pedir('/revenda/pedido', { token: s.token, corpo: { linhas, notas: (cat.notas?.value || '').trim(), lingua: LINGUA } }).then(({ ok, status, j }) => {
        b.disabled = false;
        if (status === 401) { sair(j.erro); return; }
        if (!ok) { avisar(escHtml(j.erro || T.semRede), 8); return; }
        qs.forEach((i) => { i.value = 0; });
        if (cat.notas) cat.notas.value = '';
        avisar(escHtml(T.pedidoEnviado.replace('{p}', j.pedido || '')), 10);
      }).catch(() => { b.disabled = false; avisar(escHtml(T.semRede)); });
    });
  }

  // ——— o menu do telemóvel ———
  const gaveta = $('[data-gaveta]');
  const abrir = $('[data-menu-abrir]');
  if (gaveta && abrir) {
    const fechar = () => {
      gaveta.classList.remove('gaveta--aberta');
      abrir.setAttribute('aria-expanded', 'false');
      raiz.classList.remove('sem-rolar');
      setTimeout(() => { gaveta.hidden = true; }, 250);
      abrir.focus();
    };
    abrir.addEventListener('click', () => {
      gaveta.hidden = false;
      raiz.classList.add('sem-rolar');
      abrir.setAttribute('aria-expanded', 'true');
      requestAnimationFrame(() => gaveta.classList.add('gaveta--aberta'));
      $('[data-menu-fechar]', gaveta).focus();
    });
    $('[data-menu-fechar]', gaveta).addEventListener('click', fechar);
    gaveta.addEventListener('click', (e) => { if (e.target === gaveta) fechar(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !gaveta.hidden) fechar(); });
  }

  // ——— a lista das línguas: é um <details> e abre sem JS. Aqui fecha: com Escape (o foco volta ao botão), com um toque
  // fora e quando o foco sai dela. ———
  const escolha = $('[data-lingua-escolha]');
  if (escolha) {
    const fecharLingua = (focar) => {
      if (!escolha.open) return;
      escolha.open = false;
      if (focar) $('summary', escolha).focus();
    };
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fecharLingua(true); });
    document.addEventListener('pointerdown', (e) => { if (!escolha.contains(e.target)) fecharLingua(); });
    escolha.addEventListener('focusout', (e) => { if (e.relatedTarget && !escolha.contains(e.relatedTarget)) fecharLingua(); });
  }

  // ——— o cabeçalho ao descer (.rolado; na A, .preso quando só ficam as categorias) ———
  // Fica verde depois de 32 px e só volta a transparente abaixo de 16 px: com um limite só, um dedo parado à volta dele
  // fazia o verde entrar e sair.
  // E o logótipo, maior no topo e a encolher ao descer, a acompanhar o dedo (o Renato, 18 dez 2026: «o logo maior quando
  // a página está no topo, e diminuis quando se começa a descer na página, tem de ser de forma fluida e suave»): --p vai
  // de 0 (no topo) a 1 (depois de descer a diferença entre a altura grande e a pequena do cabeçalho, --topo-max e
  // --topo-min no CSS), e o CSS faz com ele SÓ o tamanho do logótipo. A posição da fila é toda do CSS (dois «sticky»): se
  // dependesse daqui, a subir depressa chegava um fotograma atrasada e saltava (19 dez 2026). As medidas leem-se ao abrir
  // e quando o ecrã muda, e não a cada fotograma.
  const topo = $('[data-topo]');
  let preso = 0;
  let encolher = 0;
  let pAgora = -1;
  const medirTopo = () => {
    if (!topo) return;
    const cs = getComputedStyle(topo);
    preso = parseFloat(cs.getPropertyValue('--preso')) || 0;
    encolher = Math.max(0, (parseFloat(cs.getPropertyValue('--topo-max')) || 0) - (parseFloat(cs.getPropertyValue('--topo-min')) || 0));
  };
  const aoRolar = () => {
    raiz.classList.toggle('rolado', raiz.classList.contains('rolado') ? scrollY > 16 : scrollY > 32);
    if (!topo) return;
    // sem medidas, volta a medir: o Safari pode correr o script antes de o CSS chegar
    if (!encolher) medirTopo();
    raiz.classList.toggle('preso', preso > 0 && scrollY >= preso);
    // sem diferença entre as alturas (com «reduzir movimento», ou ainda sem CSS), fica o --p do CSS
    if (!encolher) return;
    const p = Math.round(Math.min(1, Math.max(0, scrollY / encolher)) * 1000) / 1000;
    if (p !== pAgora) { pAgora = p; topo.style.setProperty('--p', String(p)); }
  };
  const remedir = () => { medirTopo(); aoRolar(); };
  addEventListener('scroll', aoRolar, { passive: true });
  addEventListener('resize', remedir, { passive: true });
  addEventListener('load', remedir);
  reduzir.addEventListener?.('change', remedir);
  remedir();

  // ——— as filas com setas ———
  $$('[data-fila]').forEach((fila) => {
    const faixa = $('[data-fila-faixa]', fila);
    const setas = $$('[data-fila-seta]', fila);
    if (!faixa) return;
    const atualizar = () => {
      const fim = faixa.scrollWidth - faixa.clientWidth - 2;
      setas.forEach((s) => {
        const d = Number(s.dataset.filaSeta);
        const parado = d < 0 ? faixa.scrollLeft <= 2 : faixa.scrollLeft >= fim;
        s.setAttribute('aria-disabled', String(parado));
      });
      fila.classList.toggle('fila--cabe', faixa.scrollWidth <= faixa.clientWidth + 2);
    };
    setas.forEach((s) => s.addEventListener('click', () => {
      if (s.getAttribute('aria-disabled') === 'true') return;
      faixa.scrollBy({ left: Number(s.dataset.filaSeta) * faixa.clientWidth * 0.9, behavior: reduzir.matches ? 'auto' : 'smooth' });
    }));
    faixa.addEventListener('scroll', atualizar, { passive: true });
    addEventListener('resize', atualizar, { passive: true });
    atualizar();
  });

  // ——— a galeria da ficha ———
  $$('[data-galeria]').forEach((g) => {
    const faixa = $('[data-galeria-faixa]', g);
    const minis = $$('[data-galeria-mini]', g);
    if (!faixa || !minis.length) return;
    const fotos = $$('.galeria__foto', faixa);
    // mostrar a foto i: na faixa que desliza, desliza; nas fotos umas por baixo das outras, a página só desce a ela
    // quando se carrega numa miniatura (escolher uma cor na ficha não faz a página saltar)
    g.mostrar = (i, descer = true) => {
      const f = fotos[i];
      if (!f) return;
      if (faixa.scrollWidth > faixa.clientWidth + 2) faixa.scrollTo({ left: f.offsetLeft - faixa.offsetLeft, behavior: reduzir.matches ? 'auto' : 'smooth' });
      else if (descer) f.scrollIntoView({ block: 'nearest', behavior: reduzir.matches ? 'auto' : 'smooth' });
      marcar(i);
    };
    minis.forEach((m) => m.addEventListener('click', () => g.mostrar(Number(m.dataset.galeriaMini))));
    // marcar a miniatura da foto à vista e trazê-la à vista na fila (ou na coluna) das miniaturas, sem mexer na página
    let atual = 0;
    const marcar = (i) => {
      if (i === atual) return;
      atual = i;
      minis.forEach((m, j) => (j === i ? m.setAttribute('aria-current', 'true') : m.removeAttribute('aria-current')));
      const m = minis[i];
      const fila = m && m.parentElement;
      if (!fila) return;
      const comportamento = reduzir.matches ? 'auto' : 'smooth';
      if (fila.scrollWidth > fila.clientWidth + 2) fila.scrollTo({ left: m.offsetLeft - fila.offsetLeft - (fila.clientWidth - m.offsetWidth) / 2, behavior: comportamento });
      else if (fila.scrollHeight > fila.clientHeight + 2) fila.scrollTo({ top: m.offsetTop - fila.offsetTop - (fila.clientHeight - m.offsetHeight) / 2, behavior: comportamento });
    };
    faixa.addEventListener('scroll', () => {
      if (faixa.scrollWidth <= faixa.clientWidth + 2) return;
      marcar(Math.round(faixa.scrollLeft / faixa.clientWidth));
    }, { passive: true });
  });

  // ——— os separadores da loja: trocam a grelha no sítio (fetch + pushState), sem saltar para o topo ———
  const trocar = async (href, empurrar) => {
    try {
      const r = await fetch(href);
      if (!r.ok) throw new Error(r.status);
      const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
      const novos = $$('[data-troca]', doc);
      if (!novos.length) throw new Error('sem zonas');
      novos.forEach((n) => { const v = $(`[data-troca="${n.dataset.troca}"]`); if (v) v.replaceWith(document.importNode(n, true)); });
      $$('[data-separadores] a').forEach((a) => (a.href === new URL(href, location.href).href ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
      // as línguas (no cabeçalho e no menu) passam a apontar para a página nova
      const linguas = new Map($$('[data-lingua]', doc).map((a) => [a.dataset.lingua, a.getAttribute('href')]));
      $$('[data-lingua]').forEach((a) => { const h = linguas.get(a.dataset.lingua); if (h) a.setAttribute('href', h); });
      document.title = doc.title;
      marcarCartoes();
      if (empurrar) history.pushState({ loja: true }, '', href);
    } catch { location.href = href; }
  };
  $$('[data-separadores] a').forEach((a) => a.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !$('[data-troca]')) return;
    e.preventDefault();
    if (a.getAttribute('aria-current') === 'page') return;
    trocar(a.href, true);
  }));
  addEventListener('popstate', () => { if ($('[data-troca]') && $('[data-separadores]')) trocar(location.href, false); });

  // ——— o botão do WhatsApp sai quando chega o rodapé (no rodapé há o ícone ao lado do Instagram) ———
  const whatsapp = $('[data-whatsapp]');
  const base = $('.rodape__base');
  if (whatsapp && base && 'IntersectionObserver' in window) {
    new IntersectionObserver((es) => whatsapp.classList.toggle('whatsapp--fora', es[0].isIntersecting)).observe(base);
  }

  // ——— a fotografia seguinte com o dedo (a Brenda, 18 dez 2026, com o pedegalo.shop: «quando se passa pelas fotos dos
  // produtos aquilo vai mostrando a fotografia seguinte»): enquanto o dedo está num cartão com 2.ª fotografia, ela
  // aparece; ao levantar o dedo, volta a 1.ª. Com o rato é o :hover do CSS. São toques passivos: o rolar não espera. ———
  let tocado = null;
  const largarCartao = () => { if (tocado) tocado.classList.remove('cartao--seguinte'); tocado = null; };
  document.addEventListener('touchstart', (e) => {
    const c = e.target instanceof Element ? e.target.closest('.cartao[data-seguinte]') : null;
    if (c === tocado) return;
    largarCartao();
    if (c) { tocado = c; c.classList.add('cartao--seguinte'); }
  }, { passive: true });
  document.addEventListener('touchend', (e) => { if (!e.touches.length) largarCartao(); }, { passive: true });
  document.addEventListener('touchcancel', largarCartao, { passive: true });

  // ——— as coisas aparecem ao descer (o Renato, 18 dez 2026: «que o site seja mais animado e as coisas apareçam quando
  // se desce na página»): o que está abaixo do ecrã ao abrir a página fica escondido (.revelar) e entra a subir e a
  // aparecer quando chega ao ecrã. Os cartões de uma fila entram um a seguir ao outro quando a fila chega; os de uma
  // grelha, cada um quando chega (os da mesma linha, em escada). O que já se vê ao abrir nunca se esconde (nada pisca nem
  // espera pelo JavaScript), com «reduzir movimento» nada se mexe, e quando acaba de entrar fica sem classe nenhuma. ———
  if (!reduzir.matches && 'IntersectionObserver' in window) {
    const SOZINHOS = '.bloco__cabeca, .bloco__mais, .revenda-inicio__texto, .lojas__extra, .ajuda__seccao, .revenda__portas';
    const FILAS = '.categorias, .fila, .revenda-inicio__fotos, .lojas, .revenda__faixa';
    const UM_A_UM = '.grelha > li';
    const ESCADA = 90; // ms entre um cartão e o seguinte
    // só o que está todo abaixo do ecrã (nem uma ponta à vista) se esconde à espera
    const abaixo = (el) => el.getBoundingClientRect().top >= innerHeight;
    const mostrar = (el, atraso = 0) => {
      if (atraso) el.style.setProperty('--atraso', `${atraso}ms`);
      el.classList.add('revelado');
      const fim = (e) => {
        if (e && (e.target !== el || e.propertyName !== 'transform')) return;
        el.removeEventListener('transitionend', fim);
        el.classList.remove('revelar', 'revelado');
        el.style.removeProperty('--atraso');
      };
      el.addEventListener('transitionend', fim);
      setTimeout(fim, 1600 + atraso); // se o transitionend não vier (separador escondido), fica limpo na mesma
    };
    const io = new IntersectionObserver((entradas) => {
      const chegaram = entradas.filter((en) => en.isIntersecting).map((en) => en.target);
      chegaram.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top || a.getBoundingClientRect().left - b.getBoundingClientRect().left);
      let n = 0;
      chegaram.forEach((el) => {
        io.unobserve(el);
        if (el.matches(FILAS)) [...el.children].forEach((f, i) => mostrar(f, Math.min(i, 6) * ESCADA));
        else mostrar(el, el.matches(UM_A_UM) ? Math.min(n++, 4) * ESCADA : 0);
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    const preparar = () => {
      $$(`${SOZINHOS}, ${UM_A_UM}`).filter(abaixo).forEach((el) => { el.classList.add('revelar'); io.observe(el); });
      $$(FILAS).filter(abaixo).forEach((fila) => { [...fila.children].forEach((f) => f.classList.add('revelar')); io.observe(fila); });
    };
    // as medidas só contam com o CSS: o Safari pode correr este script antes de o CSS chegar, e numa página sem ele as
    // fotografias têm o tamanho do ficheiro e o que vai ficar no primeiro ecrã parece estar muito abaixo (escondia-se e
    // entrava logo ao abrir); então espera pelo «load», quando o CSS já chegou
    if ($$('link[rel="stylesheet"]').every((l) => !!l.sheet)) preparar();
    else addEventListener('load', preparar);
  }

  // ——— os vídeos da capa: só depois do «load», só os que se veem, e nunca com «reduzir movimento» ———
  $$('video[data-video]').forEach((v) => v.addEventListener('playing', () => v.classList.add('a-tocar'), { once: true }));
  addEventListener('load', () => {
    if (reduzir.matches) return;
    const vs = $$('video[data-video]').filter((v) => getComputedStyle(v).display !== 'none');
    if (!vs.length) return;
    const io = new IntersectionObserver((es) => es.forEach((en) => {
      const v = en.target;
      if (en.isIntersecting) {
        if (v.preload !== 'auto') { v.preload = 'auto'; v.load(); }
        v.play().catch(() => {});
      } else v.pause();
    }), { threshold: 0.15 });
    vs.forEach((v) => io.observe(v));
  });
})();

/* ——— assinatura-r-digital 1.5.0: vem de ~/Websites/_ferramentas/assinatura-r-digital; atualiza-se com o instalar.mjs de lá ——— */
/* No iPhone, por trás da barra do Safari vê-se a página até ao fundo do ecrã; por baixo do fim dela, só a cor de fundo da página: a faixa parecia cortada.
   Ao chegar devagar, o fundo da página passa a ser o da faixa, e a cor de sempre fica por cima dele, numa imagem lisa: à vista não muda nada, e por baixo
   da faixa a cor segue. Mas o Safari mostra o fundo em tudo o que ainda não pintou, e mudá-lo obriga-o a pintar tudo: num impulso, o ecrã ficava escuro 0,1 s.
   Por isso, num impulso até ao fim, e com a página parada nele, a cor vem de uma tira fixa de 12 px, que o Safari estica até ao fundo do ecrã.
   Nos outros programas do iPhone, e com ele deitado, em que os lados também mostram o fundo, há só a tira, que entra quando a faixa a tapa. Por baixo da
   faixa vai mais um bocado da mesma cor, que só se vê no ressalto. Num rodapé em cartão não faz nada.
   Em todos os aparelhos, o <html> tem a classe assinatura-rd-rodape enquanto o rodapé está no ecrã, e assinatura-rd-vista enquanto está a faixa: com a
   primeira sai a barra de compra, com a segunda desviam-se os botões. O ponto e vírgula do princípio separa-o do que o site tiver antes. */
;(function () {
  var html = document.documentElement, body = document.body, faixa = document.querySelector('.assinatura-rd'), rodape, safari, tira, cauda, cimo, pagina = '', escrito, fechada = false, posta = false, dentro = false,
    suja = false, olhou = -1e3, prazo = 0, vez, desce = false, calmo = true, pressa = 0, sobe = 0, toques, andou, dedo, passos = [[0, 0]], seguidas = 0, impulso = 0, partida = 0, tocou = 0, entrada = 0, vem, calma,
    capa, menu, corDoMenu, atento, quadro, espera;
  if (!faixa || !window.IntersectionObserver) return;
  rodape = faixa.closest('footer') || faixa;
  function diz(quem, classe) { new IntersectionObserver(function (es) { html.classList.toggle(classe, es[es.length - 1].isIntersecting); }).observe(quem); }
  diz(faixa, 'assinatura-rd-vista');
  if (!window.CSS || !CSS.supports('-webkit-touch-callout', 'none')) return diz(rodape, 'assinatura-rd-rodape'); // no iPhone é o ver() que a põe
  safari = /iPhone.+Version\/(2[6-9]|[3-9]\d)\./.test(navigator.userAgent); // o Safari com a barra por cima da página: desde o iOS 26
  // a cor de um elemento tal como se vê: o véu dele por cima do que tiver atrás
  function cor(e) {
    var soma = [0, 0, 0], falta = 1, c, n, k, i;
    for (; falta > .001; e = e && e.parentElement) {
      c = e === body && pagina || (e ? getComputedStyle(e).backgroundColor : 'rgb(255, 255, 255)');
      n = (c.match(/[\d.]+(?:e-?\d+)?/g) || []).map(Number); k = /^rgb/.test(c) ? 1 : /^color\(srgb /.test(c) ? 255 : 0;
      if (!k || n.length < 3) return '';
      if (n.length < 4) n[3] = 1;
      for (i = 0; i < 3; i++) soma[i] += n[i] * k * n[3] * falta;
      falta *= 1 - n[3];
    }
    return 'rgb(' + soma.map(Math.round).join(', ') + ')';
  }
  // o que está preso a uma altura do ecrã, de lado a lado: é a meio dela que o Safari lê
  function largo(e) { return e.offsetWidth >= innerWidth * .9; }
  function preso(e) { return largo(e) && /fixed|sticky/.test(getComputedStyle(e).position); }
  function presoEm(y) { for (var e = document.elementFromPoint(innerWidth / 2, y); e; e = e.parentElement) if (e !== tira && preso(e)) return e; }
  // A faixa da hora é ele que a pinta, com a cor do que estiver preso no cimo. Mas se essa cor for meio transparente, ou se houver desfoque, entra nela a do
  // fundo da página: enquanto essa for a da faixa, uma peça que não se vê, por cima do cabeçalho, dá-lhe a cor que lá estava. Por baixo de um menu aberto, não.
  // Num cabeçalho sem cor nenhuma ele não a pinta (vê-se a página a passar), e a peça não entra
  function doCimo() {
    var e = document.elementFromPoint(innerWidth / 2, 4), z = 'auto', turva, c, s;
    if (!presoEm(4)) e = [].find.call(document.querySelectorAll('header'), function (h) { var r = h.getBoundingClientRect(); return preso(h) && r.top < 4 && r.bottom > 4; }); // não se deixa tocar
    for (;; e = e.parentElement) {
      if (!e || e === body) return;
      s = getComputedStyle(e);
      if ((s.backdropFilter || s.webkitBackdropFilter || 'none') !== 'none') turva = true;
      else if (!c && largo(e) && !/, 0\)$/.test(s.backgroundColor)) c = e;
      if ((turva || c) && preso(e)) break;
    }
    if (!turva && /^rgb\(/.test(getComputedStyle(c).backgroundColor)) return;
    cimo.style.backgroundColor = cor(turva ? body : c);
    for (; e; e = e.parentElement) if ((s = getComputedStyle(e).zIndex) !== 'auto') z = s;
    cimo.style.zIndex = z; cimo.style.display = 'block';
  }
  // Por baixo do fim da página o Safari mostra a cor do <body> por cima da do <html>, e às imagens não liga: por isso a cor de sempre passa a imagem, no
  // <html>, que fica atrás de tudo
  function fundo(c) {
    var i = getComputedStyle(html).backgroundImage, d = c && cor(body), h = html.style, b = body.style;
    if (!c === !pagina || c && !d) return;
    cimo.style.display = 'none';
    if (c) { doCimo(); escrito = [h.backgroundColor, h.backgroundImage, b.backgroundColor]; }
    pagina = d;
    h.backgroundColor = c || escrito[0]; b.backgroundColor = c ? 'transparent' : escrito[2];
    h.backgroundImage = c ? (i === 'none' ? '' : i + ', ') + 'linear-gradient(' + d + ', ' + d + ')' : escrito[1];
  }
  // A tira entra na página e sai dela (display), e não só da vista: o Safari só torna a ler o que está fixo na borda de baixo quando uma peça fixa entra ou sai
  function por(c) {
    tira.style.display = 'none';
    if (!c) return;
    tira.getBoundingClientRect(); tira.style.backgroundColor = c; tira.style.display = 'block';
  }
  function presa() { return !!presoEm(innerHeight - 4); }
  // Uma barra de compra ou um aviso que saem a deslizar continuam a existir, e o Safari guardava a cor deles por trás da barra dele. Com o sítio livre, e fora
  // do ressalto (onde não lê), a tira entra um instante com a cor do que lá está a passar e sai: ele larga a cor, e torna a ver-se a página. Se ela for a
  // caminho do fim num impulso, espera: a tira vai entrar para ficar, e faz o mesmo
  function larga() {
    cancelAnimationFrame(vez); if (!posta) por(''); prazo = performance.now() + 2000;
    vez = requestAnimationFrame(function tenta() {
      if (!dentro || posta) return;
      if (presa() || pressa > 4 && entrada < 1 / 0 || scrollY > html.scrollHeight - innerHeight + .5) { if (performance.now() < prazo) vez = requestAnimationFrame(tenta); return; }
      por(cor([faixa, rodape].filter(function (e) { return e.getBoundingClientRect().top < innerHeight + 30; })[0] || body));
      vez = requestAnimationFrame(function () { if (posta) return; por(''); suja = presa(); if (suja) vez = requestAnimationFrame(tenta); });
    });
  }
  // De pé, no Safari, de onde vem a cor: 1 do fundo da página, 2 da tira, 0 de lado nenhum. Até 4 px por ms é o fundo, que só muda com o rodapé a entrar (ou
  // um pouco antes, se ele for baixo): o que aparece por pintar enquanto o Safari pinta tudo outra vez já é o rodapé, e não a página clara
  function sitio(falta, vista, ressalta) {
    var ja = posta ? 2 : pagina ? 1 : 0, livre = scrollY > 0 || !scrollY && (calmo || desce); // em cima, ao puxar a página para baixo, também se vê o fundo
    if (ressalta) return ja || 1; // aqui o Safari não lê a tira: não se troca nada
    if (calmo) return falta > 160 ? 0 : falta > 1 && livre ? 1 : 2;
    if (desce) return ja || (pressa > 4 ? performance.now() > entrada ? 2 : 0 : vista || falta < pressa * 150 + 130 ? 1 : 0);
    // a subir devagar, já é o fundo; num impulso, é a tira até o fim da página sair de trás da barra
    return !ja || falta > 160 ? 0 : livre && sobe < (posta ? .5 : 2) ? 1 : falta < 120 ? 2 : 0;
  }
  function ver() {
    var f = faixa.getBoundingClientRect(), topo = rodape.getBoundingClientRect().top, alto = html.scrollHeight, dePe = safari && innerHeight > innerWidth, t = performance.now(), tapada = f.top <= innerHeight - 11.5, c,
      fecha = f.bottom + scrollY >= alto - 1 && f.width >= html.clientWidth - 1, // a faixa tem de fechar a página, de lado a lado
      lugar = !fecha ? 0 : dePe ? sitio(f.bottom - innerHeight, topo - pressa * 40 < innerHeight, scrollY > alto - innerHeight + .5) : tapada ? 2 : 0, quer = lugar > 1,
      entra = dePe && quer || topo - pressa * 120 < innerHeight && (dentro || !dePe || pressa <= 4 || entrada === 1 / 0); // com a tira a caminho, é quando ela entrar
    if (safari && !suja && (entra !== dentro || t - olhou > 250)) { olhou = t; suja = presa(); }
    if (entra !== dentro) { // já, e não quando o observador avisar: a barra de compra tem de largar o sítio antes de o Safari ler
      html.classList.toggle('assinatura-rd-rodape', dentro = entra);
      if (suja && entra) larga();
    }
    c = fecha ? cor(faixa) : '';
    fundo(lugar === 1 ? c : '');
    if (fecha !== fechada || quer !== posta) { cauda.style.color = c; cauda.style.display = c ? 'block' : 'none'; } // a cauda está sempre posta: a meio de um impulso, o Safari já não a mostrava a tempo
    fechada = fecha;
    if (quer === posta) return;
    posta = quer; por(quer ? c : '');
    if (safari && !quer) { suja = presa(); if (suja && dentro) larga(); }
  }
  function peca(nome, onde) { var e = document.createElement('i'); e.className = 'assinatura-rd__' + nome; e.setAttribute('aria-hidden', 'true'); e.style.display = 'none'; return onde.appendChild(e); }
  tira = peca('tira', faixa); cauda = peca('cauda', faixa); cimo = peca('cimo', body);
  new IntersectionObserver(ver, { threshold: [0, .1, .2, .3, .4, .5, .6, .7, .8, .9, 1] }).observe(rodape);
  addEventListener('resize', ver);
  // Num impulso forte, o Safari só diz por onde vai a página de 100 em 100 ms, ou menos vezes ainda: a primeira notícia já vinha do fim. Por isso conta-se com a
  // pressa e faz-se a conta às horas: um impulso a tantos px por ms ainda anda 499 vezes isso, sempre a abrandar. A tira entra com o rodapé, mas nunca mais de
  // 0,2 s nem menos de 0,11 s antes de a página chegar ao fim. Se afinal ela parar antes, volta tudo atrás; acabado de largar o dedo espera-se mais, que com o
  // telemóvel ocupado ela pode demorar a mexer-se
  function corre(v, largou) {
    var t = performance.now(), x, fim;
    function hora(d) { return d <= 0 ? t : d < x ? t + Math.log(x / (x - d)) * 499 : 1 / 0; } // a que horas já terá andado d px
    calmo = false; pressa = Math.max(0, Math.min(v, 12)); sobe = Math.max(0, -v); x = pressa * 499; fim = hora(faixa.getBoundingClientRect().bottom - innerHeight);
    entrada = Math.max(fim - 200, Math.min(fim - 110, hora(rodape.getBoundingClientRect().top - innerHeight)));
    ver(); clearTimeout(vem); clearTimeout(calma);
    if (entrada > t && entrada < t + 300) vem = setTimeout(ver, entrada - t + 5); // mais do que isto sem notícias é a página que ainda não arrancou
    calma = setTimeout(function () { clearTimeout(vem); calmo = true; pressa = sobe = 0; ver(); }, Math.abs(v) > 1 ? largou ? 1000 : 400 : 200);
  }
  // Sem dedo há pouco tempo, é a própria página que anda: ao deslizar, com um link do menu, avisa a cada desenho; um salto de uma vez só não tem pressa.
  // A pressa mede-se em 60 ms, ou na última notícia se vier de mais longe: entre duas seguidas, um atraso do telemóvel fazia-a parecer metade, ou o dobro.
  // Depois de um impulso do dedo há uma conta mais segura, que não depende das horas: por cada 499 px andados perdeu 1 px por ms. Vale a maior das duas
  addEventListener('scroll', function () {
    var t = performance.now(), u = passos[passos.length - 1], d = scrollY - u[1], w = impulso - (scrollY - partida) / 499, a, v;
    passos = passos.filter(function (x) { return x === u || t - x[0] < 60 && (u[1] - x[1]) * d > 0; }).concat([[t, scrollY]]);
    a = passos[0]; v = (scrollY - a[1]) / Math.max(16, Math.min(t - a[0], calmo ? 100 : 400)); // parada, não se sabe quando arrancou
    if (d && !toques && u[1] >= 0 && u[1] <= html.scrollHeight - innerHeight) desce = d > 0; // o regresso de um ressalto não conta
    if (!toques && t - Math.max(u[0], tocou) > 1500) dedo = false;
    seguidas = t - u[0] < 40 ? seguidas + 1 : 0;
    if (d && (dedo || seguidas > 1)) corre(w * impulso > 0 && w / v > 1 ? w : v); else ver();
  }, { passive: true });
  if (safari) ['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach(function (nome, i) {
    addEventListener(nome, function (e) {
      var y = i < 2 ? e.touches[0].clientY : 0, d, a; // o clientY, que é a posição do dedo no ecrã: o pageY e o screenY andam com a página
      if (i < 1) { toques = []; andou = false; dedo = true; impulso = 0; }
      if (i < 2) {
        toques = (toques || []).concat([[e.timeStamp, y]]).slice(-6); d = toques[0][1] - y;
        if (Math.abs(d) <= 10) return; // um dedo a tremer
        andou = true; desce = d > 0;
      }
      a = (toques || []).filter(function (x) { return e.timeStamp - x[0] < 100; }); if (i > 1) toques = null; tocou = performance.now(); partida = scrollY;
      dedo = i < 2 || i < 3 && andou; // um toque num link não é impulso: o salto que se segue é da própria página
      impulso = dedo && a[1] ? (a[0][1] - a[a.length - 1][1]) / Math.max(16, e.timeStamp - a[0][0]) : 0;
      if (andou) corre(impulso, i > 1);
    }, { passive: true });
  });
  // Um menu que vai de cima a baixo do ecrã fica com a cor que o Safari já tiver para a borda de baixo, em vez de lhe dar a dele: aberto no fim da página, ficava
  // por baixo dele uma barra da cor da faixa. E se só mudar de sítio ou de opacidade, sem entrar na página nem sair dela, o Safari nem torna a ler. Por isso,
  // depois de cada toque olha-se para a borda e, no desenho em que o menu lá chega, entra por cima dele uma peça da cor dele, que não se vê nem se deixa tocar:
  // a essa o Safari lê-a sempre. Quando o menu já não se vê, a peça sai, e ele torna a ler o que lá estava.
  // O visto() diz se um menu chega à borda, a meio dela, e se tem mais do que tanto de opacidade. O elementFromPoint não chega para isso: num <dialog>, também dá
  // com o véu que ele põe à volta, e não dá com um menu que, ao fechar, já não se deixa tocar
  function visto(e, tanto) {
    var r = e.getBoundingClientRect(), s = getComputedStyle(e), x = innerWidth / 2, y = innerHeight - 4;
    if (r.left > x || r.right < x || r.top > y || r.bottom < y || s.visibility !== 'visible') return;
    if (s.clipPath !== 'none' && s.pointerEvents !== 'none' && !e.contains(document.elementFromPoint(x, y))) return; // um que se feche em círculo larga a borda antes de sair
    for (y = 1; e; e = e.parentElement) y *= getComputedStyle(e).opacity;
    return y > tanto;
  }
  function alto(e) { return e.offsetHeight > innerHeight * .8; }
  function tapa() {
    for (var e = document.elementFromPoint(innerWidth / 2, innerHeight - 4), c, s; e; e = e.parentElement) {
      s = getComputedStyle(e);
      if (!c && e.offsetWidth > innerWidth / 2 && /^rgb\(|^color\([^/]+$|[,/] 0?\.9\d*\)$/.test(s.backgroundColor)) c = e; // um véu, que deixa ver a página, não conta
      // preso ao ecrã, ou pendurado de um cabeçalho que o está; uma secção que pare a meio da página (sticky, da altura do ecrã) não é um menu
      if (c && (s.position === 'fixed' || s.position === 'sticky' && !alto(e) && alto(c))) return (alto(e) || alto(c)) && visto(c, .5) && { menu: c, cor: cor(c) };
    }
  }
  // Por cima de um <dialog> só fica o que está dentro dele (um popover também ficaria, mas o Safari não o lê). O estilo vai aqui, para o do menu não lhe chegar
  function cobre(c) {
    corDoMenu = c;
    if (capa) capa.remove();
    if (!c) return;
    capa = peca('capa', menu.closest('dialog') || body);
    capa.style.cssText = ['all:initial', 'position:fixed', 'inset:auto 0 0', 'z-index:2147483647', 'height:12px', 'pointer-events:none', '-webkit-background-clip:text', 'background-clip:text', 'background-color:' + c, ''].join('!important;');
  }
  function olha() {
    var t = tapa();
    if (t && t.cor) { if (t.menu !== menu || t.cor !== corDoMenu) { menu = t.menu; cobre(t.cor); } } else if (menu && !visto(menu, .05)) { menu = null; cobre(''); }
    clearTimeout(espera); cancelAnimationFrame(quadro);
    if (performance.now() < atento) quadro = requestAnimationFrame(olha); else if (menu) espera = setTimeout(olha, 150); // com ele aberto, para o caso de se fechar sem um toque
  }
  if (safari) addEventListener('click', function () { atento = performance.now() + 1500; cancelAnimationFrame(quadro); quadro = requestAnimationFrame(olha); }, true);
  // acabou de sair o que estava fixo por cima: o Safari tem de tornar a ler
  addEventListener('transitionend', function (e) {
    var q = e.target;
    if (q.nodeType !== 1 || getComputedStyle(q).position !== 'fixed') return;
    if (posta) por(cor(faixa));
    else if (safari && q.offsetWidth >= innerWidth * .9 && q.getBoundingClientRect().top > innerHeight / 2) { suja = true; larga(); }
  });
})();
/* ——— fim da assinatura-r-digital ——— */
