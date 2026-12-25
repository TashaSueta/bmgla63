/* Вход и регистрация */
(async function () {
  await BM.ready;

  const form = document.getElementById('authForm');
  if (!form) return;

  /* На GitHub Pages сервера нет — вместо формы показываем пояснение. */
  if (BM.static) {
    const box = document.querySelector('.auth-form') || form.parentElement;
    const isRegister = form.dataset.mode !== 'login';
    box.innerHTML = `
      <h1>${isRegister ? 'Регистрация' : 'Вход'}</h1>
      <div class="soon-banner" role="status">
        <span class="soon-banner-icon" aria-hidden="true">⚠️</span>
        <div>
          <strong>Функционал в разработке</strong>
          <p>Вход, регистрация и личный кабинет пока в разработке: аккаунты, избранное и история игр ещё не включены. Игры, гайды и новости доступны без регистрации.</p>
        </div>
      </div>
      <div class="flex gap-2 wrap mt-3">
        <a class="btn btn-emerald" href="/bmgla63/library">В библиотеку игр</a>
        <a class="btn btn-ghost" href="/bmgla63/">На главную</a>
      </div>`;
    return;
  }

  const mode = form.dataset.mode;
  const errBox = document.getElementById('authError');
  const submit = document.getElementById('authSubmit');
  const next = BM.param('next') || '/bmgla63/account';

  const showError = (text) => {
    errBox.textContent = text;
    errBox.classList.add('show');
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errBox.classList.remove('show');
    submit.disabled = true;
    const original = submit.textContent;
    submit.textContent = 'Проверяем…';

    try {
      let data;
      if (mode === 'login') {
        data = await BM.api('/bmgla63/api/auth/login', {
          method: 'POST',
          body: {
            login: document.getElementById('loginField').value.trim(),
            password: document.getElementById('passwordField').value
          }
        });
      } else {
        data = await BM.api('/bmgla63/api/auth/register', {
          method: 'POST',
          body: {
            username: document.getElementById('usernameField').value.trim(),
            email: document.getElementById('emailField').value.trim(),
            password: document.getElementById('passwordField').value
          }
        });
      }
      BM.toast(mode === 'login' ? 'С возвращением на станцию' : 'Аккаунт создан');
      const target = data.user?.isAdmin && !BM.param('next') ? '/bmgla63/admin' : next;
      setTimeout(() => { location.href = target; }, 350);
    } catch (err) {
      showError(err.message);
      submit.disabled = false;
      submit.textContent = original;
    }
  });
})();
