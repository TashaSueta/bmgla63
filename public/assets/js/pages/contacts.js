/* Форма обратной связи */
(async function () {
  const state = await BM.ready;
  const form = document.getElementById('contactForm');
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
      const data = await BM.api('/api/contact', { method: 'POST', body: payload });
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
