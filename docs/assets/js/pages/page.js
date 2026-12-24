/* Свой раздел сайта, добавленный в админ-панели (Конструктор → Разделы) */
(async function () {
  const state = await BM.ready;
  const root = document.getElementById('pageRoot');
  const key = decodeURIComponent(location.pathname.replace(window.__BM_BASE__ || '/', '/').replace(/^\/p\//, '').replace(/\/+$/, ''));

  const section = (state?.site?.sections || []).find((s) => s.kind === 'page' && s.key === key);

  if (!section) {
    root.innerHTML = `
      <section class="page-head">
        <div class="container">
          <span class="eyebrow">Раздел не найден</span>
          <h1 class="mt-1">Такой страницы пока нет</h1>
          <p>Возможно, раздел переименовали или удалили. Загляните в библиотеку игр или на главную.</p>
          <div class="flex gap-2 wrap mt-3">
            <a class="btn btn-primary" href="/bmgla63/">На главную</a>
            <a class="btn btn-ghost" href="/bmgla63/library">Библиотека игр</a>
          </div>
        </div>
      </section>`;
    return;
  }

  document.title = `${section.title} — Белая мгла`;
  const description = document.querySelector('meta[name="description"]');
  if (description) description.setAttribute('content', section.subtitle || section.title);

  const paragraphs = String(section.body || '')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${BM.esc(p).replace(/\n/g, '<br>')}</p>`)
    .join('');

  root.innerHTML = `
    <section class="page-head">
      <div class="container">
        ${section.eyebrow ? `<span class="eyebrow">${BM.esc(section.eyebrow)}</span>` : ''}
        <h1 class="mt-1">${BM.esc(section.title)}</h1>
        ${section.subtitle ? `<p>${BM.esc(section.subtitle)}</p>` : ''}
      </div>
    </section>

    <div class="container" style="padding:26px 0 72px">
      ${paragraphs
        ? `<div class="prose-block reveal">${paragraphs}</div>`
        : '<div class="empty-state">Автор пока не добавил текст в этот раздел.</div>'}
      ${section.linkHref && section.linkLabel
        ? `<a class="btn btn-emerald mt-3" href="${BM.esc(section.linkHref)}">${BM.esc(section.linkLabel)}</a>`
        : ''}
    </div>`;

  BM.reveal();
})();
