/* Форма обратной связи */
(async function () {
  const state = await BM.ready;
  const form = document.getElementById('contactForm');

  /* На GitHub Pages отправлять некуда — прячем форму и показываем пояснение. */
  if (BM.static) {
    if (form) {
      form.insertAdjacentHTML('beforebegin', BM.staticNoteHtml(
        'Форма обратной связи работает в полной версии на сервере. Здесь можно прочитать правила и ответы администрации.'
      ));
      form.remove();
    }
    return;
  }
  const errBox = document.getElementById('contactError');
  const okBox = document.getElementById('contactOk');
  const submit = document.getElementById('contactSubmit');
  const message = document.getElementById('cMessage');
  const charCount = document.getElementById('charCount');

  // подставляем данные пользователя
  if (state.user) {
    document.getElementById('cName').value = state.user.displayName || state.user.username;
    document.getElementById('cEmail').value = state.user.email || '';
  }

  message.addEventListener('input', () => { charCount.textContent = message.value.length; });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errBox.classList.remove('show');
    okBox.classList.remove('show');

    const payload = {
      name: document.getElementById('cName').value.trim(),
      email: document.getElementById('cEmail').value.trim(),
      topic: document.getElementById('cTopic').value,
      message: message.value.trim()
    };

    if (payload.name.length < 2) { errBox.textContent = 'Укажите имя (минимум 2 символа)'; errBox.classList.add('show'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(payload.email)) { errBox.textContent = 'Укажите корректный e-mail'; errBox.classList.add('show'); return; }
    if (payload.message.length < 10) { errBox.textContent = 'Сообщение слишком короткое — минимум 10 символов'; errBox.classList.add('show'); return; }

    submit.disabled = true;
    submit.textContent = 'Отправляем…';
    try {
      const data = await BM.api('/bmgla63/api/contact', { method: 'POST', body: payload });
      okBox.textContent = data.message || 'Сообщение отправлено';
      okBox.classList.add('show');
      form.reset();
      if (state.user) {
        document.getElementById('cName').value = state.user.displayName || state.user.username;
        document.getElementById('cEmail').value = state.user.email || '';
      }
      charCount.textContent = '0';
      BM.toast('Сообщение отправлено администрации');
    } catch (err) {
      errBox.textContent = err.message;
      errBox.classList.add('show');
    } finally {
      submit.disabled = false;
      submit.textContent = 'Отправить сообщение';
    }
  });
})();

/* ---------- контакты, правила и FAQ из админки ---------- */
(async function () {
  await BM.ready;
  const infoEl = document.getElementById('contactInfo');
  const rulesEl = document.getElementById('rulesText');
  const faqEl = document.getElementById('faqList');
  if (!infoEl && !rulesEl && !faqEl) return;

  const ICONS = {
    email: '<path d="M3 6h18v12H3z"/><path d="M3 7l9 6 9-6"/>',
    tech_email: '<path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/>',
    telegram: '<path d="M21 4L3 11l7 3 3 6z"/><path d="M10 14l11-10"/>',
    discord: '<circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><path d="M8 17s-3-1-3-6 3-5 3-5h1l1 2h6l1-2h1s3 0 3 5-3 6-3 6l-2-1"/>',
    hours: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    platform: '<path d="M12 3l9 4.5v9L12 21 3 16.5v-9L12 3z"/><path d="M12 12l9-4.5M12 12v9M12 12L3 7.5"/>'
  };
  const LABELS = {
    email: 'Почта',
    tech_email: 'Техническая поддержка',
    telegram: 'Telegram',
    discord: 'Discord',
    hours: 'Время ответа',
    platform: 'Платформа'
  };

  try {
    const data = await BM.api('/bmgla63/api/contacts');
    const info = data.info || {};

    if (infoEl) {
      infoEl.innerHTML = Object.entries(info)
        .filter(([key]) => key !== 'rules' && info[key])
        .map(([key, value]) => `<div class="contact-item">
            <div class="contact-icon">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">${ICONS[key] || ICONS.email}</svg>
            </div>
            <div><div class="k">${BM.esc(LABELS[key] || key)}</div><div class="v">${BM.esc(value)}</div></div>
          </div>`).join('');
    }

    if (rulesEl) {
      const text = info.rules || '';
      rulesEl.innerHTML = text
        ? text.split(/\n{2,}/).map((block) => `<p>${BM.esc(block).replace(/\n/g, '<br>')}</p>`).join('')
        : '<p>Правила пока не заполнены.</p>';
    }

    if (faqEl) {
      const faq = data.faq || [];
      faqEl.innerHTML = faq.length
        ? faq.map((item) => `<details class="faq-item">
            <summary>${BM.esc(item.question)}</summary>
            <p class="muted mt-1" style="font-size:12.5px">${BM.esc(item.answer)}</p>
          </details>`).join('')
        : '<p class="muted">Вопросов пока нет.</p>';
    }
  } catch (err) {
    if (infoEl) infoEl.innerHTML = `<p class="muted" style="font-size:12.5px">Не удалось загрузить контакты: ${BM.esc(err.message)}</p>`;
    if (rulesEl) rulesEl.innerHTML = '<p class="muted">Правила временно недоступны.</p>';
    if (faqEl) faqEl.innerHTML = '<p class="muted">Частые вопросы временно недоступны.</p>';
  }
})();
