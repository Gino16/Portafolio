const menuButton = document.querySelector('.menu-toggle');
const navigation = document.querySelector('#primary-nav');
const narrowScreen = window.matchMedia('(max-width: 44rem)');

function setMenu(open) {
  menuButton.setAttribute('aria-expanded', String(open));
  navigation.hidden = !open;
}

function updateNavigation() {
  menuButton.hidden = !narrowScreen.matches;
  setMenu(!narrowScreen.matches);
}

menuButton.addEventListener('click', () => setMenu(navigation.hidden));
navigation.addEventListener('click', (event) => {
  const link = event.target.closest('a');
  if (!narrowScreen.matches || !link) return;

  setMenu(false);
  const section = document.querySelector(link.hash);
  section.setAttribute('tabindex', '-1');
  section.focus({ preventScroll: true });
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && narrowScreen.matches && !navigation.hidden) {
    setMenu(false);
    menuButton.focus();
  }
});
narrowScreen.addEventListener('change', updateNavigation);
updateNavigation();

const languageSwitch = document.querySelector('.language-switch');
const alternatePage = new URL(languageSwitch.href);

function updateLanguageLink() {
  alternatePage.hash = window.location.hash;
  languageSwitch.href = alternatePage.href;
}

window.addEventListener('hashchange', updateLanguageLink);
updateLanguageLink();

const themeButton = document.querySelector('.theme-toggle');
const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
const root = document.documentElement;

try {
  const savedTheme = localStorage.getItem('selected-theme');
  if (savedTheme === 'dark' || savedTheme === 'light') root.dataset.theme = savedTheme;
} catch {
  // The theme still works for the current page when storage is unavailable.
}

function isDark() {
  return root.dataset.theme ? root.dataset.theme === 'dark' : systemTheme.matches;
}

function updateThemeButton() {
  themeButton.setAttribute('aria-pressed', String(isDark()));
}

themeButton.hidden = false;
updateThemeButton();
systemTheme.addEventListener('change', updateThemeButton);
themeButton.addEventListener('click', () => {
  root.dataset.theme = isDark() ? 'light' : 'dark';
  updateThemeButton();
  try {
    localStorage.setItem('selected-theme', root.dataset.theme);
  } catch {
    // Keep the current selection even if it cannot be saved.
  }
});

const form = document.querySelector('#contact-form');
const sendButton = form.querySelector('button[type="submit"]');
const status = form.querySelector('.form-status');
const messages = form.dataset;
let emailClient;

function loadEmailClient() {
  if (emailClient) return emailClient;

  emailClient = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/emailjs-com@3/dist/email.min.js';
    script.addEventListener('load', () => resolve(window.emailjs), { once: true });
    script.addEventListener('error', () => {
      script.remove();
      emailClient = undefined;
      reject(new Error('Could not load EmailJS'));
    }, { once: true });
    document.head.append(script);
  });
  return emailClient;
}

form.hidden = false;
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (sendButton.disabled) return;

  sendButton.disabled = true;
  status.textContent = messages.sending;
  form.elements.namedItem('contact_number').value = Math.floor(10000 + Math.random() * 90000);

  try {
    const client = await loadEmailClient();
    await client.sendForm('service_hhxzn99', 'template_neujd7j', form, 'user_QuPTGsbBPFfe1R88S47jJ');
    form.reset();
    status.textContent = messages.sent;
  } catch {
    status.textContent = messages.failed;
  } finally {
    sendButton.disabled = false;
  }
});
