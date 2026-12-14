// O comportamento das duas propostas (o HTML de cada uma usa os mesmos data-*): o cesto (guardado só no browser), o
// contador, o menu do telemóvel, as filas com setas, a galeria da ficha, os separadores da loja que mudam no sítio,
// a encomenda e a revenda (na pré-visualização não se envia nada: aparece o aviso) e os vídeos da capa.
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const T = JSON.parse(($('#textos') || {}).textContent || '{}');
  const raiz = document.documentElement;
  const reduzir = matchMedia('(prefers-reduced-motion: reduce)');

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
  addEventListener('storage', (e) => { if (e.key === CHAVE) { contador(); desenharCesto(); desenharResumo(); } });

  let catalogoPromessa;
  const catalogo = () => (catalogoPromessa ||= fetch(document.body.dataset.catalogo).then((r) => r.json()).catch(() => ({})));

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

  // ——— juntar ao cesto (a ficha) ———
  $$('form[data-juntar]').forEach((f) => f.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = Math.max(1, Math.min(20, parseInt(f.q.value, 10) || 1));
    const tam = $('input[name="tamanho"]:checked', f);
    const op = $('input[name="opcao"]:checked', f);
    const id = f.dataset.id + (tam ? `~${tam.value}` : '') + (op ? `+${op.value}` : '');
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
    const g = $('[data-galeria]');
    if (e.target.dataset.foto && g && g.mostrar) g.mostrar(Number(e.target.dataset.foto), false);
  }));

  // ——— a página do cesto ———
  function desenharCesto() {
    const raizCesto = $('[data-cesto]');
    if (!raizCesto) return;
    catalogo().then((cat) => {
      const c = lerCesto().filter((x) => cat[x.id] && cat[x.id].p != null);
      $('[data-cesto-vazio]', raizCesto).hidden = c.length > 0;
      $('[data-cesto-cheio]', raizCesto).hidden = c.length === 0;
      if (!c.length) return;
      $('[data-cesto-lista]', raizCesto).innerHTML = c.map((x) => {
        const p = cat[x.id];
        return `<li class="cesto__item" data-item="${escHtml(x.id)}">
          <a class="cesto__foto" href="${p.u}"><img src="${p.f}" alt="" width="96" height="96" loading="lazy"></a>
          <div class="cesto__nome"><a href="${p.u}">${escHtml(p.n)}</a><small>${euros(p.p)}</small></div>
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
    });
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

  // ——— a encomenda ———
  const E = $('[data-encomenda]');
  function desenharResumo() {
    if (!E) return;
    catalogo().then((cat) => {
      const c = lerCesto().filter((x) => cat[x.id] && cat[x.id].p != null);
      if (!c.length) { location.replace(document.body.dataset.cestoUrl); return; }
      $('[data-resumo-lista]', E).innerHTML = c.map((x) => `<li><span>${x.q} × ${escHtml(cat[x.id].n)}</span><b>${euros(cat[x.id].p * x.q)}</b></li>`).join('');
      const sub = c.reduce((s, x) => s + cat[x.id].p * x.q, 0);
      const r = $('input[name="entrega"]:checked', E);
      let portes = r.dataset.preco === '' ? null : Number(r.dataset.preco);
      if (r.dataset.gratis && sub >= Number(r.dataset.gratis)) portes = 0;
      $('[data-resumo-subtotal]', E).textContent = euros(sub);
      $('[data-resumo-portes]', E).innerHTML = portes === 0 ? T.gratis : portes == null ? `<span class="por-confirmar">${T.portesConfirmar}</span>` : euros(portes);
      $('[data-resumo-total]', E).textContent = portes == null ? `${euros(sub)} ${T.aConfirmar}` : euros(sub + portes);
      const ctt = $('[data-entrega-preco="ctt"]', E);
      if (ctt && sub >= 50) ctt.textContent = T.gratis;
      const morada = r.dataset.morada === '1';
      $('[data-so-morada]', E).hidden = !morada;
      $$('[data-so-morada] input', E).forEach((i) => { i.required = morada && i.name !== 'pais' ? true : (i.name === 'pais' && r.value === 'fora'); });
      $('[data-so-loja]', E).hidden = r.value !== 'loja';
      $('[data-so-fora]', E).hidden = r.value !== 'fora';
    });
  }
  if (E) {
    E.addEventListener('change', (e) => { if (e.target.name === 'entrega') desenharResumo(); });
    E.addEventListener('submit', (e) => {
      e.preventDefault();
      const falta = $$('input[required]', E).filter((i) => !i.closest('[hidden]') && !i.checkValidity());
      $$('.campo--erro', E).forEach((x) => x.classList.remove('campo--erro'));
      if (falta.length) {
        falta.forEach((i) => i.closest('.campo')?.classList.add('campo--erro'));
        falta[0].focus();
        avisar(`${T.falta}: ${falta.map((i) => escHtml(i.closest('.campo')?.querySelector('span')?.textContent || i.name)).join(', ')}.`);
        return;
      }
      avisar(escHtml(E.dataset.previa), 8);
    });
    desenharResumo();
  }

  // ——— a revenda (na pré-visualização: o código é 123456 e nada sai do browser) ———
  const R = $('[data-revenda]');
  if (R) {
    const SESSAO = 'wis-revenda';
    const portas = $('[data-revenda-portas]', R);
    const fEmail = $('[data-revenda-email]', R);
    const fCodigo = $('[data-revenda-codigo]', R);
    const cat = $('[data-revenda-catalogo]', R);
    const entrar = (email) => {
      portas.hidden = true;
      cat.hidden = false;
      $('[data-revenda-ola]', R).textContent = T.ola.replace('{e}', email);
    };
    let email = '';
    try { email = sessionStorage.getItem(SESSAO) || ''; } catch { /* sem sessão */ }
    if (email) entrar(email);
    fEmail.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!fEmail.email.checkValidity()) { fEmail.email.closest('.campo').classList.add('campo--erro'); fEmail.email.focus(); avisar(T.emailErrado); return; }
      fEmail.email.closest('.campo').classList.remove('campo--erro');
      email = fEmail.email.value.trim();
      fCodigo.hidden = false;
      fCodigo.codigo.focus();
      avisar(escHtml(T.codigoEnviado.replace('{e}', email)));
    });
    fCodigo.addEventListener('submit', (e) => {
      e.preventDefault();
      if (fCodigo.codigo.value.trim() !== '123456') { fCodigo.codigo.closest('.campo').classList.add('campo--erro'); avisar(T.codigoErrado); return; }
      try { sessionStorage.setItem(SESSAO, email); } catch { /* sem sessão */ }
      entrar(email);
      cat.querySelector('input')?.focus();
    });
    $('[data-revenda-sair]', R).addEventListener('click', () => {
      try { sessionStorage.removeItem(SESSAO); } catch { /* sem sessão */ }
      cat.hidden = true;
      portas.hidden = false;
      fCodigo.hidden = true;
      fCodigo.reset();
    });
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
      const algum = qs.some((i) => Number(i.value) > 0);
      avisar(algum ? escHtml(R.dataset.previa) : T.nadaPedido, algum ? 8 : 4);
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

  // ——— o cabeçalho ao descer (.rolado; na A, .preso quando só ficam as categorias) ———
  const topo = $('[data-topo]');
  const aoRolar = () => {
    raiz.classList.toggle('rolado', scrollY > 24);
    if (topo) {
      const preso = parseFloat(getComputedStyle(topo).getPropertyValue('--preso')) || 0;
      raiz.classList.toggle('preso', preso > 0 && scrollY >= preso);
    }
  };
  addEventListener('scroll', aoRolar, { passive: true });
  addEventListener('resize', aoRolar, { passive: true });
  aoRolar();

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
      // a outra língua e a barrinha das propostas passam a apontar para a página nova
      const lingua = $('[data-lingua]', doc)?.getAttribute('href');
      if (lingua) $$('[data-lingua]').forEach((a) => a.setAttribute('href', lingua));
      const barrinha = $('[data-propostas]', doc);
      if (barrinha && $('[data-propostas]')) $$('[data-propostas] a').forEach((a, i) => a.setAttribute('href', $$('a', barrinha)[i]?.getAttribute('href') || a.href));
      document.title = doc.title;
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

  // ——— a barrinha das propostas sai quando chega o rodapé (não tapa os legais) ———
  // (e o botão do WhatsApp: no rodapé há o ícone ao lado do Instagram)
  const barrinha = $('[data-propostas]');
  const whatsapp = $('[data-whatsapp]');
  const base = $('.rodape__base');
  if ((barrinha || whatsapp) && base && 'IntersectionObserver' in window) {
    new IntersectionObserver((es) => {
      if (barrinha) barrinha.classList.toggle('propostas--fora', es[0].isIntersecting);
      if (whatsapp) whatsapp.classList.toggle('whatsapp--fora', es[0].isIntersecting);
    }).observe(base);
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
