(function () {
  const SITE = window.DOC_SITE || {};
  const META = SITE.meta || {};
  const NAV_GROUPS = SITE.navGroups || [];
  const OVERVIEW = SITE.overview || {};
  const SECTIONS = SITE.sections || [];
  const CHANGELOG = window.DOC_CHANGELOG || [];
  const VISUALS = window.DOC_VISUALS || null;

  let activeView = 'overview';
  let activeTab = 'all';
  let collapseDetails = false;
  let clFilter = { version: '', category: '', type: '', q: '' };

  function getItems(sec) {
    return sec.items || sec.mechanics || [];
  }

  function getClItems(entry) {
    return entry.items || entry.mechanics || [];
  }

  // Build item lookup index: itemId -> { viewId, title, groupName }
  const ITEM_INDEX = {};
  const DUPLICATE_IDS = [];
  (function buildItemIndex() {
    SECTIONS.forEach(sec => {
      getItems(sec).forEach(m => {
        if (ITEM_INDEX[m.id]) DUPLICATE_IDS.push(m.id);
        ITEM_INDEX[m.id] = { viewId: sec.id, title: m.title, groupName: sec.navLabel || sec.title };
      });
    });
  })();

  function historyForItem(itemId) {
    return CHANGELOG.filter(e => {
      const ids = getClItems(e);
      return Array.isArray(ids) && ids.includes(itemId);
    });
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function proseParagraphs(text, escapeHtml) {
    const raw = String(text == null ? '' : text);
    if (!raw.trim()) return '';
    const blocks = raw.split(/\n\s*\n/).map(b => b.trim()).filter(Boolean);
    const parts = [];
    blocks.forEach(block => {
      const plain = escapeHtml ? esc(block) : block;
      if (plain.length <= 420) {
        parts.push(`<p>${plain}</p>`);
        return;
      }
      const sentences = plain.split(/(?<=[.!?])\s+/);
      let buf = [];
      let len = 0;
      const flush = () => {
        if (buf.length) { parts.push(`<p>${buf.join(' ')}</p>`); buf = []; len = 0; }
      };
      sentences.forEach(sn => {
        if (len + sn.length > 320 && buf.length) flush();
        buf.push(sn); len += sn.length + 1;
      });
      flush();
    });
    return parts.join('');
  }

  function renderFormulaEntry(f) {
    if (f && typeof f === 'object') {
      const label = f.label ? `<span class="formula-label">${esc(f.label)}</span>` : '';
      if (f.latex) {
        return `<div class="formula-row">${label}<span class="formula-math" data-tex="${esc(f.latex)}" data-display="1"></span></div>`;
      }
      return `<div class="formula-row">${label}${esc(f.expr || '')}</div>`;
    }
    const txt = String(f == null ? '' : f);
    if (/\\[a-zA-Z]+|\\frac|\\sqrt|\\Omega|\\Delta/.test(txt)) {
      return `<div class="formula-row"><span class="formula-math" data-tex="${esc(txt)}" data-display="1"></span></div>`;
    }
    return `<div class="formula-row">${esc(txt)}</div>`;
  }

  function typesetMathText(root) {
    if (!window.katex || !root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        if (parent.closest('pre, code, .katex, .katex-display, script, style, [data-tex]')) return NodeFilter.FILTER_REJECT;
        return /\$\$|\\\(|\\\[|\$/.test(node.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    const re = /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$[^$\n]+?\$)/g;
    nodes.forEach(node => {
      const text = node.nodeValue;
      re.lastIndex = 0;
      if (!re.test(text)) return;
      re.lastIndex = 0;
      const frag = document.createDocumentFragment();
      let last = 0;
      let m;
      while ((m = re.exec(text)) !== null) {
        if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
        let raw = m[0];
        let display = false;
        if (raw.startsWith('$$')) { raw = raw.slice(2, -2); display = true; }
        else if (raw.startsWith('\\[')) { raw = raw.slice(2, -2); display = true; }
        else if (raw.startsWith('\\(')) { raw = raw.slice(2, -2); }
        else { raw = raw.slice(1, -1); }
        const span = document.createElement('span');
        span.innerHTML = window.katex.renderToString(raw, { displayMode: display, throwOnError: false, strict: 'ignore' });
        frag.appendChild(span);
        last = m.index + m[0].length;
      }
      if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
      if (node.parentNode) node.parentNode.replaceChild(frag, node);
    });
  }

  function hydrateMath(root) {
    if (!window.katex) return;
    (root || document).querySelectorAll('[data-tex]').forEach(el => {
      if (el.getAttribute('data-tex-rendered') === '1') return;
      try {
        window.katex.render(el.getAttribute('data-tex'), el, {
          displayMode: el.hasAttribute('data-display'),
          throwOnError: false,
          strict: 'ignore'
        });
        el.setAttribute('data-tex-rendered', '1');
      } catch (_) {}
    });
    typesetMathText(root || document);
  }

  function copyText(text, btn) {
    const done = () => {
      if (!btn) return;
      const orig = btn.getAttribute('data-orig-text') || btn.textContent;
      if (!btn.getAttribute('data-orig-text')) btn.setAttribute('data-orig-text', orig);
      btn.textContent = '✓ Copiado';
      btn.classList.add('copied');
      setTimeout(() => {
        btn.textContent = orig;
        btn.classList.remove('copied');
      }, 1400);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    } else {
      fallbackCopy(text, done);
    }
  }

  function fallbackCopy(text, done) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (_) {}
    document.body.removeChild(ta);
    done();
  }

  function hydrateCanvases(root) {
    if (!VISUALS || typeof VISUALS.renderToCanvas !== 'function') return;
    (root || document).querySelectorAll('canvas[data-sprite]').forEach(cv => {
      VISUALS.renderToCanvas(cv, cv.getAttribute('data-sprite'));
    });
  }

  function renderIcon(spriteKey, emoji, sizePx) {
    if (spriteKey && VISUALS) {
      return `<canvas class="nav-icon-canvas" width="${sizePx}" height="${sizePx}" data-sprite="${esc(spriteKey)}"></canvas>`;
    }
    return `<span class="nav-emoji">${emoji || '📄'}</span>`;
  }

  function renderPills(pills) {
    if (!pills || !pills.length) return '';
    return `<div class="hero-pills">${pills.map(p => `<span class="pill ${esc(p.cls || 'pill-dim')}">${esc(p.label)}</span>`).join('')}</div>`;
  }

  function renderCallout(c) {
    if (!c) return '';
    const kindMap = { gold: 'callout-gold', warn: 'callout-warn', danger: 'callout-danger' };
    const cls = kindMap[c.kind] ? `callout ${kindMap[c.kind]}` : 'callout';
    const titleHtml = c.title ? `<strong>${esc(c.title)}:</strong> ` : '';
    const bodyHtml = c.html != null ? c.html : esc(c.text || '');
    return `<div class="${cls}">${titleHtml}${bodyHtml}</div>`;
  }

  function renderTableCard(tb) {
    const allowHtml = !!tb.allowHtml;
    const renderCell = (cell, idx) => {
      if (cell && typeof cell === 'object') {
        if (cell.viewId) {
          return `<td><a href="#${esc(cell.viewId)}" data-open-view="${esc(cell.viewId)}"><strong>${esc(cell.label || cell.viewId)}</strong></a></td>`;
        }
        if (cell.html != null) return `<td>${cell.html}</td>`;
        return `<td>${esc(cell.text || '')}</td>`;
      }
      const val = allowHtml ? String(cell == null ? '' : cell) : esc(cell);
      return `<td>${idx === 0 ? `<strong>${val}</strong>` : val}</td>`;
    };

    const inner = `
      <div class="table-wrap" style="margin-bottom:0;">
        <table>
          <thead><tr>${(tb.headers || []).map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead>
          <tbody>
            ${(tb.rows || []).map(row => `<tr>${row.map(renderCell).join('')}</tr>`).join('')}
          </tbody>
        </table>
      </div>`;

    if (tb.title) {
      return `<div class="card"><h4>${esc(tb.title)}</h4>${inner}</div>`;
    }
    return `<div class="table-wrap">${inner.replace('<div class="table-wrap" style="margin-bottom:0;">', '').replace(/<\/div>$/, '')}</div>`;
  }

  // ==================== BRAND & SIDEBAR ====================
  function hydrateBrand() {
    const bt = document.getElementById('brandTitle');
    const bs = document.getElementById('brandSub');
    const bm = document.getElementById('brandMeta');
    const sf = document.getElementById('sidebarFooter');
    const gs = document.getElementById('globalSearch');
    const btnCl = document.getElementById('btnOpenChangelog');

    if (bt) bt.innerHTML = META.brandHtml || esc(META.brandPlain || 'Documentación');
    if (bs) bs.textContent = META.subtitle || '';
    if (bm && Array.isArray(META.pills)) {
      bm.innerHTML = META.pills.map(p => `<span class="pill ${esc(p.cls || 'pill-dim')}">${esc(p.label)}</span>`).join('');
    }
    if (sf) sf.innerHTML = `<span>${esc(META.footer || '')}</span>`;
    if (gs && META.searchPlaceholder) gs.placeholder = META.searchPlaceholder;
    if (btnCl && !CHANGELOG.length) btnCl.hidden = true;
    if (META.brandPlain) document.title = `${META.brandPlain} — Documentación Técnica`;
  }

  function buildSidebar() {
    const nav = document.getElementById('sidebarNav');
    let html = '';

    html += `<div class="nav-group-label">General</div>`;
    html += navBtn('overview', OVERVIEW.icon || '🏠', OVERVIEW.sprite || null, OVERVIEW.navLabel || 'Visión General', SECTIONS.length);

    const grouped = new Set();
    NAV_GROUPS.forEach(grp => {
      const secs = SECTIONS.filter(s => s.group === grp.id);
      if (!secs.length) return;
      html += `<div class="nav-group-label">${esc(grp.label)}</div>`;
      secs.forEach(s => {
        grouped.add(s.id);
        const cnt = s.navCount != null ? s.navCount : getItems(s).length;
        html += navBtn(s.id, s.icon || '📄', s.sprite || null, s.navLabel || s.title, cnt);
      });
    });

    const ungrouped = SECTIONS.filter(s => !grouped.has(s.id));
    if (ungrouped.length) {
      html += `<div class="nav-group-label">Documentación</div>`;
      ungrouped.forEach(s => {
        const cnt = s.navCount != null ? s.navCount : getItems(s).length;
        html += navBtn(s.id, s.icon || '📄', s.sprite || null, s.navLabel || s.title, cnt);
      });
    }

    if (CHANGELOG.length) {
      html += `<div class="nav-group-label">Trazabilidad & Historial</div>`;
      html += navBtn('changelog', '📜', null, 'Changelog Detallado', CHANGELOG.length);
    }

    nav.innerHTML = html;
    hydrateCanvases(nav);

    nav.querySelectorAll('.nav-item').forEach(btn => {
      btn.addEventListener('click', () => {
        navigateTo(btn.getAttribute('data-view'));
        closeMobileSidebar();
      });
    });
  }

  function navBtn(viewId, emoji, spriteKey, label, count) {
    return `
      <button class="nav-item ${activeView === viewId ? 'active' : ''}" data-view="${esc(viewId)}">
        ${renderIcon(spriteKey, emoji, 22)}
        <span>${esc(label)}</span>
        <span class="nav-count">${esc(count)}</span>
      </button>`;
  }

  function updateSidebarActive() {
    document.querySelectorAll('.nav-item').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-view') === activeView);
    });
  }

  // ==================== ITEM CARD ====================
  function renderItemCard(m) {
    const hist = historyForItem(m.id);
    const histBtn = hist.length
      ? `<button class="hist-btn" data-item-history="${esc(m.id)}" title="Ver historial de cambios y motivo">
           <span class="hist-badge-icon">H</span> ${hist.length} ${hist.length === 1 ? 'cambio' : 'cambios'}
         </button>`
      : '';

    const statusBadge = m.status
      ? `<span class="status-pill status-${esc(m.status)}">${esc(m.status)}</span>`
      : '';

    let sourceBar = '';
    if (m.source || m.originDoc) {
      const src = m.source || {};
      const locStr = src.file ? (src.lines ? `${src.file}:${src.lines}` : src.file) : '';
      const fileChip = locStr
        ? `<button class="source-chip" data-copy="${esc(locStr)}" title="Copiar ruta fuente">📄 ${esc(locStr)}</button>`
        : '';
      const symChips = Array.isArray(src.symbols)
        ? src.symbols.map(sy => `<span class="symbol-chip">${esc(sy)}</span>`).join('')
        : '';
      const origBadge = m.originDoc
        ? `<span class="origin-badge">origen: ${esc(m.originDoc)}</span>`
        : '';
      sourceBar = `<div class="source-bar">${fileChip}${symChips}${origBadge}</div>`;
    }

    let formulaHtml = '';
    if (m.formula) {
      if (Array.isArray(m.formula)) {
        formulaHtml = `<div class="formula-box">${m.formula.map(renderFormulaEntry).join('')}</div>`;
      } else {
        formulaHtml = `<div class="formula-box">${renderFormulaEntry(m.formula)}</div>`;
      }
    }

    let codeHtml = '';
    if (m.code && m.code.snippet) {
      codeHtml = `
        <div class="code-block">
          <div class="code-head">
            <span>${esc(m.code.lang || 'code')}</span>
            <button class="code-copy-btn" data-copy="${esc(m.code.snippet)}">Copiar</button>
          </div>
          <pre><code>${esc(m.code.snippet)}</code></pre>
        </div>`;
    }

    const bulletsHtml = (!collapseDetails && Array.isArray(m.bullets) && m.bullets.length)
      ? `<ul class="mech-list">${m.bullets.map(b => `<li>${b}</li>`).join('')}</ul>`
      : '';
    const proseHtml = (!collapseDetails && m.html) ? `<div class="item-prose">${m.html}</div>` : '';

    const tableHtml = (!collapseDetails && m.table) ? renderTableCard(m.table) : '';
    const calloutHtml = (!collapseDetails && m.callout) ? renderCallout(m.callout) : '';

    let relatedHtml = '';
    if (Array.isArray(m.related) && m.related.length) {
      const chips = m.related.map(rid => {
        const info = ITEM_INDEX[rid];
        const lbl = info ? `${info.groupName}: ${info.title.slice(0, 32)}${info.title.length > 32 ? '…' : ''}` : rid;
        return `<button class="related-chip" data-jump-item="${esc(rid)}">→ ${esc(lbl)}</button>`;
      }).join('');
      relatedHtml = `<div class="related-bar"><span class="related-label">Relacionado:</span>${chips}</div>`;
    }

    return `
      <article class="mech-card" id="item-${esc(m.id)}">
        <div class="mech-header">
          <div class="mech-title-wrap">
            <h4 class="mech-title">${esc(m.title)}</h4>
            ${m.tag ? `<span class="mech-tag">${esc(m.tag)}</span>` : ''}
            ${statusBadge}
          </div>
          ${histBtn}
        </div>
        ${sourceBar}
        ${bulletsHtml}
        ${proseHtml}
        ${!collapseDetails ? formulaHtml : ''}
        ${!collapseDetails ? codeHtml : ''}
        ${tableHtml}
        ${calloutHtml}
        ${relatedHtml}
      </article>`;
  }

  // ==================== RENDER: OVERVIEW ====================
  function renderOverview() {
    const heroIcon = OVERVIEW.sprite
      ? `<canvas width="68" height="68" data-sprite="${esc(OVERVIEW.sprite)}"></canvas>`
      : esc(OVERVIEW.icon || '📘');

    let html = `
      <section class="hero-card" style="--accent: ${esc(OVERVIEW.accent || 'var(--cyan)')}">
        <div class="hero-info">
          <div class="hero-headline">
            <div class="hero-sprite-box">${heroIcon}</div>
            <div class="hero-heading">
              <div class="hero-kicker">${esc(OVERVIEW.kicker || '')}</div>
              <h1 class="hero-title">${esc(OVERVIEW.title || META.brandPlain || 'Visión General')}</h1>
            </div>
          </div>
          <div class="hero-desc prose">${proseParagraphs(OVERVIEW.desc || '', true)}</div>
          ${renderPills(OVERVIEW.pills || META.pills)}
        </div>
      </section>
    `;

    if (Array.isArray(OVERVIEW.stats) && OVERVIEW.stats.length) {
      html += `<div class="grid-3" style="margin-bottom:20px;">`;
      html += OVERVIEW.stats.map(s => `
        <div class="card" style="margin-bottom:0;">
          <div style="font-family:var(--font-mono);font-size:11px;color:var(--muted);text-transform:uppercase;">${esc(s.label)}</div>
          <div style="font-family:var(--font-mono);font-size:22px;font-weight:800;color:var(--cyan);margin:2px 0;">${esc(s.value)}</div>
          <div style="font-size:12px;color:var(--dim);">${esc(s.sub || '')}</div>
        </div>`).join('');
      html += `</div>`;
    }

    if (Array.isArray(OVERVIEW.callouts)) {
      html += OVERVIEW.callouts.map(renderCallout).join('');
    }

    if (Array.isArray(OVERVIEW.catalog) && OVERVIEW.catalog.length) {
      html += `<h2 class="section-heading">${esc(OVERVIEW.catalogHeading || '📚 Índice de Módulos y Secciones')}</h2>`;
      html += `<div class="grid-3" style="margin-bottom:24px;">`;
      html += OVERVIEW.catalog.map(c => {
        const iconHtml = c.sprite
          ? `<canvas width="36" height="36" data-sprite="${esc(c.sprite)}"></canvas>`
          : esc(c.icon || '📄');
        return `
          <div class="game-overview-card" style="--accent:${esc(c.accent || 'var(--cyan)')}" data-open-view="${esc(c.viewId)}">
            <div class="goc-top">
              <div class="goc-icon">${iconHtml}</div>
              <div>
                <div class="goc-title" style="color:${esc(c.accent || 'var(--cyan)')}">${esc(c.title)}</div>
                <div class="goc-sub">${esc(c.sub || '')}</div>
              </div>
            </div>
            <p class="goc-desc">${esc(c.desc || '')}</p>
            ${c.badge ? `<div class="goc-footer"><span class="pill pill-dim">${esc(c.badge)}</span></div>` : ''}
          </div>`;
      }).join('');
      html += `</div>`;
    }

    if (Array.isArray(OVERVIEW.tables)) {
      OVERVIEW.tables.forEach(tb => {
        if (tb.heading) html += `<h2 class="section-heading">${esc(tb.heading)}</h2>`;
        html += renderTableCard(tb);
      });
    }

    if (OVERVIEW.checklist && Array.isArray(OVERVIEW.checklist.items)) {
      html += `
        <div class="card">
          <h3>${esc(OVERVIEW.checklist.title || 'Checklist')}</h3>
          <ol class="mech-list">
            ${OVERVIEW.checklist.items.map(st => `<li>${st}</li>`).join('')}
          </ol>
        </div>`;
    }

    if (Array.isArray(META.originalDocs) && META.originalDocs.length) {
      html += `
        <div class="card">
          <h4>📎 Archivos y referencias del proyecto</h4>
          <div class="source-bar" style="border-bottom:none;padding-bottom:0;margin-bottom:0;">
            ${META.originalDocs.map(d => `<button class="source-chip" data-copy="${esc(d)}">📄 ${esc(d)}</button>`).join('')}
          </div>
        </div>`;
    }

    return html;
  }

  // ==================== RENDER: SECTION ====================
  function renderSection(sec) {
    const items = getItems(sec);
    const tabs = Array.isArray(sec.tabs) && sec.tabs.length ? sec.tabs : null;
    const showAll = !tabs || activeTab === 'all';
    const heroIcon = sec.sprite
      ? `<canvas width="64" height="64" data-sprite="${esc(sec.sprite)}"></canvas>`
      : esc(sec.icon || '📄');

    let html = `
      <section class="hero-card" style="--accent: ${esc(sec.accent || 'var(--cyan)')}">
        <div class="hero-info">
          <div class="hero-headline">
            <div class="hero-sprite-box">${heroIcon}</div>
            <div class="hero-heading">
              <div class="hero-kicker">${esc(sec.kicker || '')}</div>
              <h1 class="hero-title" style="color:${esc(sec.accent || 'var(--text)')}">${esc(sec.title)}</h1>
            </div>
          </div>
          <div class="hero-desc prose">${proseParagraphs(sec.desc || '', true)}</div>
          ${renderPills(sec.pills)}
        </div>
      </section>
    `;

    if (tabs) {
      html += `<div class="subtabs">
        <button class="subtab ${activeTab === 'all' ? 'active' : ''}" data-stab="all">Vista Completa</button>
        ${tabs.map(t => `<button class="subtab ${activeTab === t.id ? 'active' : ''}" data-stab="${esc(t.id)}">${esc(t.label)}</button>`).join('')}
      </div>`;
    }

    const visItems = showAll ? items : items.filter(m => m.tab === activeTab || !m.tab);

    if (visItems.length >= 4) {
      html += `<div class="toc-strip"><span class="toc-label">En esta sección:</span>${
        visItems.map(m => `<button class="toc-chip" data-scroll-to="item-${esc(m.id)}">${esc(m.title.slice(0, 40))}${m.title.length > 40 ? '…' : ''}</button>`).join('')
      }</div>`;
    }

    if (Array.isArray(sec.callouts)) {
      html += sec.callouts.map(renderCallout).join('');
    }

    if (Array.isArray(sec.visuals) && sec.visuals.length && (showAll || activeTab === 'visuals')) {
      html += `<h2 class="section-heading">🎨 Modelos y Visuales</h2><div class="model-grid">`;
      html += sec.visuals.map(v => `
        <div class="model-card">
          <div class="model-canvas-wrap">${v.svg ? v.svg : `<canvas width="150" height="86" data-sprite="${esc(v.key || '')}"></canvas>`}</div>
          <div class="model-name">${esc(v.name)}</div>
          <div class="model-sub">${esc(v.sub || '')}</div>
        </div>`).join('');
      html += `</div>`;
    }

    if (Array.isArray(sec.infoCards) && sec.infoCards.length) {
      const visCards = showAll ? sec.infoCards : sec.infoCards.filter(ic => ic.tab === activeTab || !ic.tab);
      if (visCards.length) {
        html += `<div class="grid-2" style="margin-bottom:16px;">${
          visCards.map(ic => `<div class="card"><h4>${esc(ic.title)}</h4><div>${ic.html}</div></div>`).join('')
        }</div>`;
      }
    }

    if (visItems.length) {
      html += `<h2 class="section-heading">${esc(sec.itemsHeading || '⚙️ Especificaciones, Reglas y Detalles')}</h2>`;
      html += visItems.map(renderItemCard).join('');
    }

    if (Array.isArray(sec.tables) && sec.tables.length) {
      const visTables = showAll ? sec.tables : sec.tables.filter(tb => tb.tab === activeTab || !tb.tab);
      if (visTables.length) {
        html += `<h2 class="section-heading">${esc(sec.tablesHeading || '📊 Tablas de Datos y Referencia')}</h2>`;
        html += visTables.map(renderTableCard).join('');
      }
    }

    return html;
  }

  // ==================== RENDER: CHANGELOG ====================
  function renderChangelog() {
    const versions = Array.from(new Set(CHANGELOG.map(e => e.version).filter(Boolean)));
    const cats = Array.from(new Set(CHANGELOG.map(e => e.category).filter(Boolean)));
    const types = Array.from(new Set(CHANGELOG.map(e => e.type).filter(Boolean)));

    const filtered = CHANGELOG.filter(e => {
      if (clFilter.version && e.version !== clFilter.version) return false;
      if (clFilter.category && e.category !== clFilter.category) return false;
      if (clFilter.type && e.type !== clFilter.type) return false;
      if (clFilter.q) {
        const hay = `${e.title} ${e.what} ${e.why} ${e.commit || ''} ${e.version || ''} ${e.category || ''}`.toLowerCase();
        if (!hay.includes(clFilter.q.toLowerCase())) return false;
      }
      return true;
    });

    const typePill = {
      feat: 'pill-green', rework: 'pill-purple', fix: 'pill-red', balance: 'pill-orange',
      perf: 'pill-cyan', arch: 'pill-gold', adr: 'pill-gold', bench: 'pill-sky',
      audit: 'pill-pink', 'docs/ci': 'pill-dim'
    };

    return `
      <section class="hero-card" style="--accent: var(--gold)">
        <div class="hero-sprite-box">📜</div>
        <div class="hero-info">
          <div class="hero-kicker">TRAZABILIDAD BIDIRECCIONAL · HISTORIAL DE DECISIONES</div>
          <h1 class="hero-title">Changelog Técnico y Decisiones</h1>
          <p class="hero-desc">Registro de hitos, commits, auditorías y decisiones de diseño: <strong>qué cambió</strong>, <strong>por qué se hizo</strong> y enlaces directos a las secciones afectadas.</p>
        </div>
      </section>

      <div class="cl-filters">
        <select id="clVersion">
          <option value="">Todas las versiones</option>
          ${versions.map(v => `<option value="${esc(v)}" ${clFilter.version === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}
        </select>
        <select id="clCategory">
          <option value="">Todas las categorías</option>
          ${cats.map(c => `<option value="${esc(c)}" ${clFilter.category === c ? 'selected' : ''}>${esc(String(c).toUpperCase())}</option>`).join('')}
        </select>
        <select id="clType">
          <option value="">Todos los tipos</option>
          ${types.map(t => `<option value="${esc(t)}" ${clFilter.type === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}
        </select>
        <input type="text" id="clQuery" placeholder="Filtrar texto o commit..." value="${esc(clFilter.q)}" style="flex:1;min-width:180px;" />
      </div>

      <div style="font-family:var(--font-mono);font-size:12px;color:var(--dim);margin-bottom:12px;">
        Mostrando ${filtered.length} de ${CHANGELOG.length} hitos registrados
      </div>

      ${filtered.map(e => {
        const itemIds = getClItems(e);
        return `
          <article class="cl-entry" id="cl-${esc(e.id)}">
            <div class="cl-entry-head">
              ${e.version ? `<span class="pill pill-cyan">${esc(e.version)}</span>` : ''}
              ${e.type ? `<span class="pill ${typePill[e.type] || 'pill-dim'}">${esc(e.type)}</span>` : ''}
              ${e.category ? `<span class="pill pill-dim">${esc(String(e.category).toUpperCase())}</span>` : ''}
              ${e.commit ? `<span class="cl-commit">${esc(e.commit)}</span>` : ''}
              ${e.date ? `<span class="cl-date">${esc(e.date)}</span>` : ''}
            </div>
            <div class="cl-title">${esc(e.title)}</div>
            ${(() => {
              const rawWhat = String(e.what || '');
              if (rawWhat.length > 430) {
                return `<details class="cl-details"><summary><strong>Qué cambió</strong> · detalle técnico</summary><div class="cl-what prose">${proseParagraphs(rawWhat, true)}</div></details>`;
              }
              return `<div class="cl-what prose"><strong>Qué cambió:</strong> ${proseParagraphs(rawWhat, true)}</div>`;
            })()}
            <div class="cl-why prose"><strong>Por qué se hizo:</strong> ${proseParagraphs(e.why || '', true)}</div>
            ${e.impact ? `<div class="cl-impact">Impacto: ${esc(e.impact)}</div>` : ''}
            ${itemIds.length ? `
              <div class="cl-links">
                ${itemIds.map(mid => {
                  const info = ITEM_INDEX[mid];
                  const lbl = info ? `${info.groupName}: ${info.title.slice(0, 34)}${info.title.length > 34 ? '…' : ''}` : mid;
                  return `<button class="cl-mech-link" data-jump-item="${esc(mid)}">→ ${esc(lbl)}</button>`;
                }).join('')}
              </div>` : ''}
          </article>`;
      }).join('')}
    `;
  }

  // ==================== HISTORY DRAWER ====================
  function openItemDrawer(itemId) {
    const info = ITEM_INDEX[itemId];
    const items = historyForItem(itemId);
    const drawer = document.getElementById('historyDrawer');
    const backdrop = document.getElementById('drawerBackdrop');
    document.getElementById('drawerTitle').textContent = info ? info.title : itemId;

    const body = document.getElementById('drawerBody');
    if (!items.length) {
      body.innerHTML = `<div class="callout">No hay cambios históricos específicos enlazados todavía para este elemento.</div>`;
    } else {
      body.innerHTML = items.map(e => `
        <div class="cl-entry" style="margin-bottom:14px;">
          <div class="cl-entry-head">
            ${e.version ? `<span class="pill pill-cyan">${esc(e.version)}</span>` : ''}
            ${e.commit ? `<span class="cl-commit">${esc(e.commit)}</span>` : ''}
            ${e.date ? `<span class="cl-date">${esc(e.date)}</span>` : ''}
          </div>
          <div class="cl-title" style="margin-bottom:6px;">${esc(e.title)}</div>
          <div class="cl-what prose"><strong>Qué cambió:</strong> ${proseParagraphs(e.what || '', true)}</div>
          <div class="cl-why prose"><strong>Por qué:</strong> ${proseParagraphs(e.why || '', true)}</div>
          <div class="cl-links">
            <button class="cl-mech-link" data-jump-cl="${esc(e.id)}">Ver en Changelog completo →</button>
          </div>
        </div>`).join('');

      body.querySelectorAll('[data-jump-cl]').forEach(btn => {
        btn.addEventListener('click', () => {
          const clId = btn.getAttribute('data-jump-cl');
          closeItemDrawer();
          clFilter = { version: '', category: '', type: '', q: '' };
          navigateTo('changelog', 'cl-' + clId);
        });
      });
    }

    hydrateMath(body);
    drawer.hidden = false;
    backdrop.hidden = false;
  }

  function closeItemDrawer() {
    document.getElementById('historyDrawer').hidden = true;
    document.getElementById('drawerBackdrop').hidden = true;
  }

  // ==================== NAVIGATION & RENDER ====================
  function navigateTo(viewId, targetElementId) {
    activeView = viewId;
    activeTab = 'all';
    renderMain();
    updateSidebarActive();
    window.history.replaceState(null, '', '#' + viewId + (targetElementId ? '/' + targetElementId : ''));

    if (targetElementId) {
      setTimeout(() => {
        const el = document.getElementById(targetElementId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.classList.add('highlight-flash');
          setTimeout(() => el.classList.remove('highlight-flash'), 2200);
        }
      }, 40);
    } else {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }

  function renderMain() {
    const main = document.getElementById('mainContent');
    const bc = document.getElementById('breadcrumb');
    const brandPlain = META.brandPlain || 'Documentación';

    if (activeView === 'overview') {
      bc.innerHTML = `${esc(brandPlain)} / <strong>${esc(OVERVIEW.navLabel || 'Visión General')}</strong>`;
      main.innerHTML = renderOverview();
    } else if (activeView === 'changelog') {
      bc.innerHTML = `${esc(brandPlain)} / <strong>Changelog Detallado</strong>`;
      main.innerHTML = renderChangelog();
    } else {
      const sec = SECTIONS.find(s => s.id === activeView) || SECTIONS[0];
      if (sec) {
        activeView = sec.id;
        bc.innerHTML = `${esc(brandPlain)} / <strong>${esc(sec.title)}</strong>`;
        main.innerHTML = renderSection(sec);
      } else {
        main.innerHTML = `<div class="callout">No hay secciones definidas.</div>`;
      }
    }

    hydrateCanvases(main);
    hydrateMath(main);
    wireMainEvents(main);
  }

  function wireMainEvents(main) {
    main.querySelectorAll('[data-open-view]').forEach(el => {
      el.addEventListener('click', ev => {
        ev.preventDefault();
        navigateTo(el.getAttribute('data-open-view'));
      });
    });

    main.querySelectorAll('[data-item-history]').forEach(btn => {
      btn.addEventListener('click', () => openItemDrawer(btn.getAttribute('data-item-history')));
    });

    main.querySelectorAll('[data-jump-item]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mid = btn.getAttribute('data-jump-item');
        const info = ITEM_INDEX[mid];
        if (info) {
          collapseDetails = false;
          navigateTo(info.viewId, 'item-' + mid);
        }
      });
    });

    main.querySelectorAll('[data-scroll-to]').forEach(btn => {
      btn.addEventListener('click', () => {
        const el = document.getElementById(btn.getAttribute('data-scroll-to'));
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.classList.add('highlight-flash');
          setTimeout(() => el.classList.remove('highlight-flash'), 1800);
        }
      });
    });

    main.querySelectorAll('[data-copy]').forEach(btn => {
      btn.addEventListener('click', () => copyText(btn.getAttribute('data-copy'), btn));
    });

    main.querySelectorAll('[data-stab]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeTab = btn.getAttribute('data-stab');
        renderMain();
      });
    });

    const selV = main.querySelector('#clVersion');
    const selC = main.querySelector('#clCategory');
    const selT = main.querySelector('#clType');
    const inpQ = main.querySelector('#clQuery');
    if (selV) {
      selV.addEventListener('change', () => { clFilter.version = selV.value; renderMain(); });
      selC.addEventListener('change', () => { clFilter.category = selC.value; renderMain(); });
      selT.addEventListener('change', () => { clFilter.type = selT.value; renderMain(); });
      inpQ.addEventListener('input', () => {
        clFilter.q = inpQ.value;
        const pos = inpQ.selectionStart;
        renderMain();
        const fresh = document.querySelector('#clQuery');
        if (fresh) { fresh.focus(); fresh.setSelectionRange(pos, pos); }
      });
    }
  }

  // ==================== GLOBAL SEARCH ====================
  function buildSearchIndex() {
    const idx = [];
    SECTIONS.forEach(s => {
      getItems(s).forEach(m => {
        const srcText = m.source ? `${m.source.file || ''} ${(m.source.symbols || []).join(' ')}` : '';
        const formulaText = Array.isArray(m.formula) ? m.formula.map(f => `${f.label || ''} ${f.expr}`).join(' ') : (m.formula || '');
        const codeText = m.code && m.code.snippet ? m.code.snippet : '';
        idx.push({
          cat: s.navLabel || s.title,
          title: m.title,
          text: `${m.tag || ''} ${srcText} ${(m.bullets || []).join(' ')} ${formulaText} ${codeText}`,
          viewId: s.id,
          targetId: 'item-' + m.id
        });
      });
      (s.tables || []).forEach(tb => {
        idx.push({
          cat: `${s.navLabel || s.title} · Tabla`,
          title: tb.title || s.title,
          text: `${(tb.headers || []).join(' ')} ${(tb.rows || []).map(r => r.map(c => (c && typeof c === 'object') ? (c.label || c.text || '') : c).join(' ')).join(' ')}`,
          viewId: s.id,
          targetId: null
        });
      });
    });
    CHANGELOG.forEach(e => {
      idx.push({
        cat: `Changelog · ${e.version || e.date || ''}`,
        title: `${e.commit ? e.commit + ' — ' : ''}${e.title}`,
        text: `${e.what} ${e.why}`,
        viewId: 'changelog',
        targetId: 'cl-' + e.id
      });
    });
    return idx;
  }

  const SEARCH_INDEX = buildSearchIndex();

  function setupSearch() {
    const input = document.getElementById('globalSearch');
    const clearBtn = document.getElementById('clearSearch');
    const panel = document.getElementById('searchResults');

    function run() {
      const q = input.value.trim().toLowerCase();
      clearBtn.hidden = !q;
      if (q.length < 2) { panel.hidden = true; return; }
      const hits = SEARCH_INDEX.filter(item =>
        (item.title + ' ' + item.cat + ' ' + item.text).toLowerCase().includes(q)
      ).slice(0, 20);

      if (!hits.length) {
        panel.innerHTML = `<div style="padding:10px;color:var(--dim);font-size:13px;">Sin resultados para "${esc(q)}"</div>`;
      } else {
        panel.innerHTML = hits.map((h, i) => `
          <button class="sr-item" data-sri="${i}">
            <div class="sr-cat">${esc(h.cat)}</div>
            <div class="sr-title">${esc(h.title)}</div>
            <div class="sr-snippet">${esc(h.text.replace(/<[^>]+>/g, '').slice(0, 115))}…</div>
          </button>`).join('');
        panel.querySelectorAll('.sr-item').forEach(btn => {
          btn.addEventListener('click', () => {
            const h = hits[parseInt(btn.getAttribute('data-sri'), 10)];
            panel.hidden = true;
            if (h.viewId === 'changelog') clFilter = { version: '', category: '', type: '', q: '' };
            collapseDetails = false;
            navigateTo(h.viewId, h.targetId);
            closeMobileSidebar();
          });
        });
      }
      panel.hidden = false;
    }

    input.addEventListener('input', run);
    clearBtn.addEventListener('click', () => { input.value = ''; panel.hidden = true; clearBtn.hidden = true; });
    document.addEventListener('click', ev => {
      if (!panel.contains(ev.target) && ev.target !== input) panel.hidden = true;
    });
  }

  function closeMobileSidebar() {
    document.getElementById('sidebar').classList.remove('open');
  }

  // ==================== SELF-AUDIT API ====================
  window.DOC_VERIFY = function () {
    const brokenChangelogRefs = [];
    const brokenRelatedRefs = [];
    let totalItems = 0;

    SECTIONS.forEach(s => {
      getItems(s).forEach(m => {
        totalItems++;
        if (Array.isArray(m.related)) {
          m.related.forEach(rid => {
            if (!ITEM_INDEX[rid]) brokenRelatedRefs.push({ item: m.id, missingRef: rid });
          });
        }
      });
    });

    CHANGELOG.forEach(e => {
      getClItems(e).forEach(mid => {
        if (!ITEM_INDEX[mid]) brokenChangelogRefs.push({ changelog: e.id, missingItem: mid });
      });
    });

    return {
      brand: META.brandPlain || document.title,
      sections: SECTIONS.length,
      items: totalItems,
      changelogEntries: CHANGELOG.length,
      duplicateIds: DUPLICATE_IDS,
      brokenChangelogRefs,
      brokenRelatedRefs
    };
  };

  // ==================== INIT ====================
  function init() {
    hydrateBrand();
    buildSidebar();
    setupSearch();

    document.getElementById('drawerClose').addEventListener('click', closeItemDrawer);
    document.getElementById('drawerBackdrop').addEventListener('click', closeItemDrawer);
    document.getElementById('menuToggle').addEventListener('click', () => {
      document.getElementById('sidebar').classList.toggle('open');
    });
    document.getElementById('btnOpenChangelog').addEventListener('click', () => {
      clFilter = { version: '', category: '', type: '', q: '' };
      navigateTo('changelog');
    });
    const btnExpand = document.getElementById('btnExpandAll');
    if (btnExpand) {
      btnExpand.addEventListener('click', () => {
        collapseDetails = !collapseDetails;
        btnExpand.innerHTML = collapseDetails
          ? '<span class="btn-icon">⊞</span><span class="btn-label">Expandir</span>'
          : '<span class="btn-icon">⊟</span><span class="btn-label">Compactar</span>';
        renderMain();
      });
    }
    document.addEventListener('keydown', ev => {
      const inp = document.getElementById('globalSearch');
      if (ev.key === 'Escape') {
        closeItemDrawer();
        document.getElementById('searchResults').hidden = true;
      } else if ((ev.key === '/' && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') || ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k')) {
        ev.preventDefault();
        if (inp) { inp.focus(); inp.select(); }
      }
    });

    const applyHash = () => {
      const hash = (window.location.hash || '').replace(/^#/, '');
      if (hash) {
        const [v, t] = hash.split('/');
        navigateTo(v || 'overview', t || null);
      } else {
        navigateTo('overview');
      }
    };
    window.addEventListener('hashchange', applyHash);
    applyHash();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
