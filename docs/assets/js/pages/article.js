/* Страница новости или гайда */
(async function () {
  await BM.ready;

  const parts = location.pathname.replace(window.__BM_BASE__ || '/', '/').split('/').filter(Boolean);
  const kind = parts[0] === 'guides' ? 'guides' : 'news';
  const slug = decodeURIComponent(parts[1] || '');
  const head = document.getElementById('articleHead');
  const body = document.getElementById('articleBody');
  const others = document.getElementById('articleOthers');

  if (!slug) { location.href = '/bmgla63/news'; return; }

  try {
    const data = await BM.api(`/bmgla63/api/${kind}/${encodeURIComponent(slug)}`);
    const item = data.item;
    document.title = `${item.title} — Белая мгла`;

    const isEvent = item.kind === 'event';
    const dateLine = kind === 'news'
      ? `<span>${BM.fmtDate(item.publishedAt)}</span>${item.author ? `<span>·</span><span>${BM.esc(item.author)}</span>` : ''}`
      : isEvent
        ? `<span>${BM.fmtDate(item.startsAt, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</span>` +
          (item.endsAt ? `<span>—</span><span>${BM.fmtDate(item.endsAt, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</span>` : '')
        : `<span>${BM.fmtDate(item.publishedAt)}</span><span>·</span><span>Сложность: ${BM.esc(item.difficulty)}</span>`;

    head.innerHTML = `
      <div class="breadcrumbs">
        <a href="/bmgla63/">Главная</a><span>/</span>
        <a href="${kind === 'news' ? '/bmgla63/news' : '/bmgla63/guides'}">${kind === 'news' ? 'Новости' : 'Гайды и ивенты'}</a>
        <span>/</span><span class="muted">${BM.esc(item.title)}</span>
      </div>
      <div class="flex wrap center gap-2 mb-3">
        <span class="news-tag">${BM.esc(kind === 'news' ? item.tag : (isEvent ? 'Ивент' : 'Гайд'))}</span>
        ${isEvent && item.reward ? `<span class="reward">Награда: ${BM.esc(item.reward)}</span>` : ''}
      </div>
      <h1 style="font-size:clamp(1.7rem,4vw,2.8rem);max-width:820px">${BM.esc(item.title)}</h1>
      <div class="flex gap-2 center wrap dim mt-2" style="font-size:12.5px">${dateLine}</div>
      ${kind === 'guides' && !BM.static ? `<div class="article-actions">
        <button class="btn btn-ghost btn-sm article-fav ${item.favorited ? 'on' : ''}" data-guide="${BM.esc(slug)}"
          aria-pressed="${item.favorited ? 'true' : 'false'}">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="${item.favorited ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8"><path d="M12 20s-7-4.35-7-9a4 4 0 017-2.65A4 4 0 0119 11c0 4.65-7 9-7 9z"/></svg>
          <span>${item.favorited ? 'В избранном' : 'В избранное'}</span>
        </button>
      </div>` : ''}
      ${item.cover ? `<div class="mt-3" style="border-radius:20px;overflow:hidden;border:1px solid var(--line)"><img src="${BM.esc(item.cover)}" alt="" style="width:100%;max-height:420px;object-fit:cover"></div>` : ''}
    `;

    if (kind === 'guides' && BM.static) {
      head.insertAdjacentHTML('beforeend', `<div class="mt-3">${BM.staticNoteHtml('Избранное — функционал в разработке: скоро гайды можно будет сохранять в профиль.')}</div>`);
    }

    const favBtn = head.querySelector('.article-fav');
    if (favBtn) {
      favBtn.addEventListener('click', async () => {
        if (!BM.state?.user) {
          BM.toast('Избранное доступно после входа', 'err');
          setTimeout(() => { location.href = `/bmgla63/login?next=${encodeURIComponent(location.pathname)}`; }, 900);
          return;
        }
        try {
          const res = await BM.api(`/bmgla63/api/guides/${encodeURIComponent(favBtn.dataset.guide)}/favorite`, { method: 'POST' });
          favBtn.classList.toggle('on', res.favorited);
          favBtn.setAttribute('aria-pressed', String(res.favorited));
          favBtn.querySelector('svg').setAttribute('fill', res.favorited ? 'currentColor' : 'none');
          favBtn.querySelector('span').textContent = res.favorited ? 'В избранном' : 'В избранное';
          BM.toast(res.favorited ? 'Гайд в избранном' : 'Гайд убран из избранного');
        } catch (err) {
          BM.toast(err.message, 'err');
        }
      });
    }

    /* Лёгкая разметка в тексте: «## » и «### » — подзаголовки, «> » — врезка,
       «**жирный**» — акцент, строки с «—», «-» или «•» — список,
       строки с «|» — компактная таблица. */
    const inline = (txt) => BM.esc(txt).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    const paragraphs = String(item.body || '').split(/\n{2,}/);
    body.innerHTML = paragraphs.map((p, index) => {
      const text = p.trim();
      if (/^###\s+/.test(text)) return `<h3 class="article-h3">${inline(text.replace(/^###\s+/, ''))}</h3>`;
      if (/^##\s+/.test(text)) return `<h2 class="article-h2">${inline(text.replace(/^##\s+/, ''))}</h2>`;
      if (/^>\s?/.test(text)) {
        const lines = text.split('\n').map((line) => inline(line.replace(/^>\s?/, ''))).join('<br>');
        return `<div class="article-note">${lines}</div>`;
      }
      if (/^\|/.test(text)) {
        const rows = p.split('\n').map((line) => line.trim()).filter((line) => line.startsWith('|'))
          .map((line) => line.replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim()));
        const isRule = (row) => row.every((cell) => /^:?-{2,}:?$/.test(cell));
        const cells = rows.filter((row) => !isRule(row));
        const headRow = cells.shift() || [];
        const thead = headRow.map((h) => `<th>${inline(h)}</th>`).join('');
        const tbody = cells.map((row) => `<tr>${headRow.map((h, i) =>
          `<td data-label="${BM.esc(h)}">${inline(row[i] || '')}</td>`).join('')}</tr>`).join('');
        return `<div class="article-table-wrap"><table class="article-table"><thead><tr>${thead}</tr></thead><tbody>${tbody}</tbody></table></div>`;
      }
      if (/^[—\-•]/.test(text)) {
        const items = p.split('\n').filter(Boolean).map((li) => `<li>${inline(li.replace(/^[—\-•]\s*/, ''))}</li>`).join('');
        return `<ul>${items}</ul>`;
      }
      if (/^\d\./.test(text)) {
        const items = p.split('\n').filter(Boolean).map((li) => `<li>${inline(li.replace(/^\d\.\s*/, ''))}</li>`).join('');
        return `<ol>${items}</ol>`;
      }
      const cls = index === 0 ? ' class="article-lead"' : '';
      return `<p${cls}>${inline(p).replace(/\n/g, '<br>')}</p>`;
    }).join('');

    const list = data.others || [];
    others.innerHTML = list.length
      ? list.map((n) => `
        <a class="news-mini" href="${n.url}">
          ${n.cover ? `<img class="news-mini-img" src="${BM.esc(n.cover)}" alt="">` : '<div class="news-mini-img"></div>'}
          <div>
            <div class="news-mini-title">${BM.esc(n.title)}</div>
            <div class="news-mini-meta">${BM.esc(n.tag)} · ${BM.fmtDateShort(n.publishedAt)}</div>
          </div>
        </a>`).join('')
      : '<div class="dim" style="font-size:13px">Других материалов пока нет.</div>';
  } catch (err) {
    head.innerHTML = `<div class="empty-state"><h2>Материал не найден</h2>
      <p class="muted mt-1">${BM.esc(err.message)}</p>
      <a class="btn btn-primary mt-2" href="/bmgla63/news">Все новости</a></div>`;
    body.innerHTML = '';
    others.innerHTML = '';
  }
})();
