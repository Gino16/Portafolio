const root = document.documentElement;
const siteHeader = document.querySelector('.site-header');
const scrollProgress = document.querySelector('.scroll-progress');
const menuButton = document.querySelector('.menu-toggle');
const navigation = document.querySelector('#primary-nav');
const navLinks = Array.from(navigation.querySelectorAll('a[href^="#"]'));
const narrowScreen = window.matchMedia('(max-width: 44rem)');
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

/* --- Mobile Navigation with Smooth Drawer Transition --- */
function setMenu(open) {
  menuButton.setAttribute('aria-expanded', String(open));
  if (narrowScreen.matches) {
    navigation.hidden = false;
    navigation.classList.add('is-mobile-drawer');
    navigation.classList.toggle('is-open', open);
    navigation.setAttribute('aria-hidden', String(!open));
  } else {
    navigation.hidden = false;
    navigation.classList.remove('is-mobile-drawer', 'is-open');
    navigation.removeAttribute('aria-hidden');
  }
}

function updateNavigation() {
  menuButton.hidden = !narrowScreen.matches;
  setMenu(!narrowScreen.matches);
}

menuButton.addEventListener('click', () => {
  const isOpen = menuButton.getAttribute('aria-expanded') === 'true';
  setMenu(!isOpen);
});

document.addEventListener('click', (event) => {
  if (!narrowScreen.matches) return;
  const isOpen = menuButton.getAttribute('aria-expanded') === 'true';
  if (isOpen && !navigation.contains(event.target) && !menuButton.contains(event.target)) {
    setMenu(false);
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && narrowScreen.matches && menuButton.getAttribute('aria-expanded') === 'true') {
    setMenu(false);
    menuButton.focus();
  }
});

narrowScreen.addEventListener('change', updateNavigation);
updateNavigation();

/* --- Language Switch Hash Preservation --- */
const languageSwitch = document.querySelector('.language-switch');
const alternatePage = new URL(languageSwitch.href);

function updateLanguageLink(hash = window.location.hash) {
  alternatePage.hash = hash;
  languageSwitch.href = alternatePage.href;
}

window.addEventListener('hashchange', () => updateLanguageLink());
updateLanguageLink();

/* --- Silky Smooth Section Scrolling --- */
let scrollAnimationId = null;

function cancelSmoothScroll() {
  if (scrollAnimationId !== null) {
    cancelAnimationFrame(scrollAnimationId);
    scrollAnimationId = null;
  }
}

window.addEventListener('wheel', cancelSmoothScroll, { passive: true });
window.addEventListener('touchstart', cancelSmoothScroll, { passive: true });
window.addEventListener('keydown', (event) => {
  if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) {
    cancelSmoothScroll();
  }
});

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function smoothScrollTo(target, hash) {
  cancelSmoothScroll();

  const headerOffset = siteHeader ? siteHeader.offsetHeight + 16 : 80;
  const rawTargetY = hash === '#home'
    ? 0
    : target.getBoundingClientRect().top + window.scrollY - headerOffset;
  const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  const targetY = Math.min(maxScroll, Math.max(0, rawTargetY));

  const finalize = () => {
    if (hash && window.location.hash !== hash) {
      history.pushState(null, '', hash);
      updateLanguageLink(hash);
    }
    if (hash !== '#home') {
      target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    }
  };

  if (prefersReducedMotion.matches) {
    window.scrollTo(0, targetY);
    finalize();
    return;
  }

  const startY = window.scrollY;
  const distance = targetY - startY;

  if (Math.abs(distance) < 2) {
    finalize();
    return;
  }

  const duration = Math.min(880, Math.max(460, Math.abs(distance) * 0.45));
  const startTime = performance.now();

  function step(now) {
    const elapsed = now - startTime;
    const progress = Math.min(1, elapsed / duration);
    const eased = easeInOutCubic(progress);
    window.scrollTo(0, startY + distance * eased);

    if (progress < 1) {
      scrollAnimationId = requestAnimationFrame(step);
    } else {
      scrollAnimationId = null;
      finalize();
    }
  }

  scrollAnimationId = requestAnimationFrame(step);
}

document.addEventListener('click', (event) => {
  const link = event.target.closest('a[href^="#"]');
  if (!link) return;
  const hash = link.getAttribute('href');
  if (!hash || hash === '#') return;
  const target = document.querySelector(hash);
  if (!target) return;

  event.preventDefault();
  if (narrowScreen.matches && menuButton.getAttribute('aria-expanded') === 'true') {
    setMenu(false);
  }
  smoothScrollTo(target, hash);
});

/* --- Scroll Progress Bar, Header Elevation & Active Nav Scrollspy --- */
const spySections = navLinks
  .map((link) => {
    const section = document.querySelector(link.getAttribute('href'));
    return section ? { link, section } : null;
  })
  .filter(Boolean);

let scrollTicking = false;

function updateScrollUI() {
  scrollTicking = false;
  const scrollY = window.scrollY;
  const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
  const progress = maxScroll > 0 ? Math.min(1, Math.max(0, scrollY / maxScroll)) : 0;

  if (scrollProgress) {
    scrollProgress.style.transform = `scaleX(${progress})`;
  }
  if (siteHeader) {
    siteHeader.classList.toggle('is-scrolled', scrollY > 12);
  }

  const activationLine = scrollY + (siteHeader ? siteHeader.offsetHeight : 72) + window.innerHeight * 0.28;
  let activeItem = null;

  if (scrollY + window.innerHeight >= document.documentElement.scrollHeight - 24) {
    activeItem = spySections[spySections.length - 1] || null;
  } else {
    for (const item of spySections) {
      const top = item.section.getBoundingClientRect().top + scrollY;
      if (activationLine >= top) {
        activeItem = item;
      }
    }
  }

  for (const item of spySections) {
    const isActive = item === activeItem;
    item.link.classList.toggle('is-active', isActive);
    if (isActive) {
      item.link.setAttribute('aria-current', 'location');
    } else {
      item.link.removeAttribute('aria-current');
    }
  }
}

function requestScrollUpdate() {
  if (!scrollTicking) {
    scrollTicking = true;
    requestAnimationFrame(updateScrollUI);
  }
}

window.addEventListener('scroll', requestScrollUpdate, { passive: true });
window.addEventListener('resize', requestScrollUpdate, { passive: true });
updateScrollUI();

/* --- Animated Dark / Light Theme Switch --- */
const themeButton = document.querySelector('.theme-toggle');
const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
let themeTransitionTimer = null;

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
  const dark = isDark();
  themeButton.setAttribute('aria-checked', String(dark));
  const label = dark ? themeButton.dataset.labelLight : themeButton.dataset.labelDark;
  if (label) themeButton.setAttribute('aria-label', label);
}

themeButton.classList.add('is-initializing');
themeButton.hidden = false;
updateThemeButton();
requestAnimationFrame(() => {
  requestAnimationFrame(() => {
    themeButton.classList.remove('is-initializing');
  });
});

systemTheme.addEventListener('change', updateThemeButton);

function applyTheme(nextTheme) {
  root.dataset.theme = nextTheme;
  updateThemeButton();
  try {
    localStorage.setItem('selected-theme', nextTheme);
  } catch {
    // Keep the current selection even if it cannot be saved.
  }
}

themeButton.addEventListener('click', () => {
  const nextTheme = isDark() ? 'light' : 'dark';

  if (prefersReducedMotion.matches) {
    applyTheme(nextTheme);
    return;
  }

  if (typeof document.startViewTransition === 'function') {
    const rect = themeButton.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    const transition = document.startViewTransition(() => {
      applyTheme(nextTheme);
    });

    transition.ready
      .then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${endRadius}px at ${x}px ${y}px)`
            ]
          },
          {
            duration: 540,
            easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
            pseudoElement: '::view-transition-new(root)'
          }
        );
      })
      .catch(() => {
        // Ignore if the view transition is skipped or interrupted.
      });
    return;
  }

  root.classList.add('theme-transitioning');
  applyTheme(nextTheme);
  clearTimeout(themeTransitionTimer);
  themeTransitionTimer = setTimeout(() => {
    root.classList.remove('theme-transitioning');
  }, 500);
});

/* --- Scroll-Triggered & Hero Reveal Animations --- */
function setupRevealAnimations() {
  if (prefersReducedMotion.matches) return;

  root.classList.add('js-animate');

  const heroItems = [
    document.querySelector('.hero .eyebrow'),
    document.querySelector('.hero h1'),
    document.querySelector('.hero .hero-role'),
    document.querySelector('.hero .hero-copy'),
    document.querySelector('.hero .actions')
  ].filter(Boolean);

  const heroPortrait = document.querySelector('.hero .portrait');

  heroItems.forEach((el, index) => {
    el.setAttribute('data-reveal', '');
    el.style.setProperty('--reveal-delay', `${index * 75}ms`);
  });

  if (heroPortrait) {
    heroPortrait.setAttribute('data-reveal', 'scale');
    heroPortrait.style.setProperty('--reveal-delay', '180ms');
  }

  const scrollGroups = [
    { elements: document.querySelectorAll('.profile > div'), stagger: 90 },
    { elements: document.querySelectorAll('.section-heading'), stagger: 0 },
    { elements: document.querySelectorAll('.job'), stagger: 100 },
    { elements: document.querySelectorAll('.tech-grid article'), stagger: 85 },
    { elements: document.querySelectorAll('.education > div'), stagger: 100 },
    { elements: document.querySelectorAll('.contact-panel'), stagger: 0 },
    { elements: document.querySelectorAll('.site-footer'), stagger: 0 }
  ];

  const scrollTargets = [];
  scrollGroups.forEach(({ elements, stagger }) => {
    elements.forEach((el, index) => {
      el.setAttribute('data-reveal', '');
      if (stagger) {
        el.style.setProperty('--reveal-delay', `${index * stagger}ms`);
      }
      scrollTargets.push(el);
    });
  });

  function revealElement(el) {
    const delayMs = parseInt(el.style.getPropertyValue('--reveal-delay') || '0', 10) || 0;
    el.classList.add('is-revealing', 'is-visible');
    setTimeout(() => {
      el.classList.remove('is-revealing', 'is-visible');
      el.removeAttribute('data-reveal');
      el.style.removeProperty('--reveal-delay');
    }, delayMs + 820);
  }

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      heroItems.forEach(revealElement);
      if (heroPortrait) revealElement(heroPortrait);
    });
  });

  if (!('IntersectionObserver' in window)) {
    scrollTargets.forEach(revealElement);
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        revealElement(entry.target);
        observer.unobserve(entry.target);
      });
    },
    { threshold: 0.12, rootMargin: '0px 0px -36px 0px' }
  );

  scrollTargets.forEach((el) => observer.observe(el));
}

setupRevealAnimations();

/* --- Interactive Pointer Spotlight on Technology Cards --- */
const techCards = document.querySelectorAll('.tech-grid article');
techCards.forEach((card) => {
  card.addEventListener('pointermove', (event) => {
    const rect = card.getBoundingClientRect();
    card.style.setProperty('--mx', `${event.clientX - rect.left}px`);
    card.style.setProperty('--my', `${event.clientY - rect.top}px`);
  });
});

/* --- Contact Form (EmailJS) --- */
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
