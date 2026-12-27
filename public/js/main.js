const root = () => document.documentElement;
const narrowScreen = window.matchMedia('(max-width: 44rem)');
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');

const state = {
  siteHeader: null,
  scrollProgress: null,
  menuButton: null,
  navigation: null,
  navLinks: [],
  spySections: [],
  languageSwitch: null,
  alternatePage: null,
  themeButton: null,
  scrollAnimationId: null,
  scrollTicking: false,
  themeTransitionTimer: null,
  revealObserver: null,
  emailClient: null,
};

function setMenu(open) {
  if (!state.menuButton || !state.navigation) return;
  state.menuButton.setAttribute('aria-expanded', String(open));
  if (narrowScreen.matches) {
    state.navigation.hidden = false;
    state.navigation.classList.add('is-mobile-drawer');
    state.navigation.classList.toggle('is-open', open);
    state.navigation.setAttribute('aria-hidden', String(!open));
  } else {
    state.navigation.hidden = false;
    state.navigation.classList.remove('is-mobile-drawer', 'is-open');
    state.navigation.removeAttribute('aria-hidden');
  }
}

function updateNavigation() {
  if (!state.menuButton || !state.navigation) return;
  state.menuButton.hidden = !narrowScreen.matches;
  setMenu(!narrowScreen.matches);
}

function updateLanguageLink(hash = window.location.hash) {
  if (!state.languageSwitch || !state.alternatePage) return;
  state.alternatePage.hash = hash;
  state.languageSwitch.href = state.alternatePage.href;
}

function cancelSmoothScroll() {
  if (state.scrollAnimationId !== null) {
    cancelAnimationFrame(state.scrollAnimationId);
    state.scrollAnimationId = null;
  }
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function smoothScrollTo(target, hash) {
  cancelSmoothScroll();

  const headerOffset = state.siteHeader ? state.siteHeader.offsetHeight + 16 : 80;
  const rawTargetY =
    hash === '#home' || hash === '#top'
      ? 0
      : target.getBoundingClientRect().top + window.scrollY - headerOffset;
  const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  const targetY = Math.min(maxScroll, Math.max(0, rawTargetY));

  const finalize = () => {
    if (hash && window.location.hash !== hash) {
      history.pushState(null, '', hash);
      updateLanguageLink(hash);
    }
    if (hash !== '#home' && hash !== '#top') {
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
      state.scrollAnimationId = requestAnimationFrame(step);
    } else {
      state.scrollAnimationId = null;
      finalize();
    }
  }

  state.scrollAnimationId = requestAnimationFrame(step);
}

function updateScrollUI() {
  state.scrollTicking = false;
  const scrollY = window.scrollY;
  const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
  const progress = maxScroll > 0 ? Math.min(1, Math.max(0, scrollY / maxScroll)) : 0;

  if (state.scrollProgress) {
    state.scrollProgress.style.transform = `scaleX(${progress})`;
  }
  if (state.siteHeader) {
    state.siteHeader.classList.toggle('is-scrolled', scrollY > 12);
  }

  if (!state.spySections.length) return;

  const activationLine =
    scrollY + (state.siteHeader ? state.siteHeader.offsetHeight : 72) + window.innerHeight * 0.28;
  let activeItem = null;

  if (scrollY + window.innerHeight >= document.documentElement.scrollHeight - 24) {
    activeItem = state.spySections[state.spySections.length - 1] || null;
  } else {
    for (const item of state.spySections) {
      const top = item.section.getBoundingClientRect().top + scrollY;
      if (activationLine >= top) {
        activeItem = item;
      }
    }
  }

  for (const item of state.spySections) {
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
  if (!state.scrollTicking) {
    state.scrollTicking = true;
    requestAnimationFrame(updateScrollUI);
  }
}

function isDark() {
  const el = root();
  return el.dataset.theme ? el.dataset.theme === 'dark' : systemTheme.matches;
}

function updateThemeButton() {
  if (!state.themeButton) return;
  const dark = isDark();
  state.themeButton.setAttribute('aria-checked', String(dark));
  const label = dark ? state.themeButton.dataset.labelLight : state.themeButton.dataset.labelDark;
  if (label) state.themeButton.setAttribute('aria-label', label);
}

function applyTheme(nextTheme) {
  root().dataset.theme = nextTheme;
  updateThemeButton();
  try {
    localStorage.setItem('selected-theme', nextTheme);
  } catch {
    // Keep the current selection even if it cannot be saved.
  }
  window.dispatchEvent(new CustomEvent('themechange', { detail: { theme: nextTheme } }));
}

function loadEmailClient() {
  if (state.emailClient) return state.emailClient;

  state.emailClient = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/emailjs-com@3/dist/email.min.js';
    script.addEventListener('load', () => resolve(window.emailjs), { once: true });
    script.addEventListener(
      'error',
      () => {
        script.remove();
        state.emailClient = null;
        reject(new Error('Could not load EmailJS'));
      },
      { once: true }
    );
    document.head.append(script);
  });
  return state.emailClient;
}

function restoreLanguageScroll(clear) {
  const pending = window.__pendingLangScroll;
  if (!pending) return;

  const newMaxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  const targetY =
    pending.y <= 0 ? 0 : Math.min(newMaxScroll, Math.round(pending.ratio * newMaxScroll));
  window.scrollTo({ top: targetY, behavior: 'instant' });

  if (clear) {
    delete window.__pendingLangScroll;
    updateScrollUI();
  }
}

function setupRevealAnimations() {
  if (state.revealObserver) {
    state.revealObserver.disconnect();
    state.revealObserver = null;
  }

  if (prefersReducedMotion.matches) return;

  root().classList.add('js-animate');

  const heroItems = [
    document.querySelector('.hero .eyebrow'),
    document.querySelector('.hero h1'),
    document.querySelector('.hero .hero-role'),
    document.querySelector('.hero .hero-copy'),
    document.querySelector('.hero .actions'),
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
    { elements: document.querySelectorAll('.featured-project'), stagger: 100 },
    { elements: document.querySelectorAll('.tech-grid article'), stagger: 85 },
    { elements: document.querySelectorAll('.education > div'), stagger: 100 },
    { elements: document.querySelectorAll('.contact-panel'), stagger: 0 },
    { elements: document.querySelectorAll('.site-footer'), stagger: 0 },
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

  if (!heroItems.length && !heroPortrait && !scrollTargets.length) return;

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
      scrollTargets.forEach((el) => {
        if (el.getBoundingClientRect().top < window.innerHeight) {
          revealElement(el);
        }
      });
    });
  });

  if (!('IntersectionObserver' in window)) {
    scrollTargets.forEach(revealElement);
    return;
  }

  state.revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        revealElement(entry.target);
        state.revealObserver?.unobserve(entry.target);
      });
    },
    { threshold: 0.12, rootMargin: '0px 0px -36px 0px' }
  );

  scrollTargets.forEach((el) => state.revealObserver.observe(el));
}

function bindGlobalListenersOnce() {
  if (window.__portfolioGlobalInit) return;
  window.__portfolioGlobalInit = true;

  document.addEventListener('click', (event) => {
    const langLink = event.target.closest('.language-switch');
    if (langLink) {
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      window.__pendingLangScroll = {
        y: window.scrollY,
        ratio: maxScroll > 0 ? window.scrollY / maxScroll : 0,
      };
      if (window.scrollY > 0 && langLink.dataset.preserveHash === 'true') {
        const cleanUrl = new URL(langLink.href);
        cleanUrl.hash = '';
        langLink.href = cleanUrl.href;
      }
    }

    if (narrowScreen.matches && state.menuButton && state.navigation) {
      const isOpen = state.menuButton.getAttribute('aria-expanded') === 'true';
      if (
        isOpen &&
        !state.navigation.contains(event.target) &&
        !state.menuButton.contains(event.target)
      ) {
        setMenu(false);
      }
    }

    const link = event.target.closest('a[href^="#"]');
    if (!link) return;
    const hash = link.getAttribute('href');
    if (!hash || hash === '#') return;
    const target = document.querySelector(hash);
    if (!target) return;

    event.preventDefault();
    if (
      narrowScreen.matches &&
      state.menuButton &&
      state.menuButton.getAttribute('aria-expanded') === 'true'
    ) {
      setMenu(false);
    }
    smoothScrollTo(target, hash);
  });

  document.addEventListener('keydown', (event) => {
    if (
      event.key === 'Escape' &&
      narrowScreen.matches &&
      state.menuButton &&
      state.menuButton.getAttribute('aria-expanded') === 'true'
    ) {
      setMenu(false);
      state.menuButton.focus();
    }
    if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) {
      cancelSmoothScroll();
    }
  });

  window.addEventListener('wheel', cancelSmoothScroll, { passive: true });
  window.addEventListener('touchstart', cancelSmoothScroll, { passive: true });
  window.addEventListener('scroll', requestScrollUpdate, { passive: true });
  window.addEventListener('resize', requestScrollUpdate, { passive: true });
  window.addEventListener('hashchange', () => updateLanguageLink());
  document.addEventListener('astro:after-swap', () => restoreLanguageScroll(false));
  narrowScreen.addEventListener('change', updateNavigation);
  systemTheme.addEventListener('change', updateThemeButton);
}

function initPage() {
  cancelSmoothScroll();

  state.siteHeader = document.querySelector('.site-header');
  state.scrollProgress = document.querySelector('.scroll-progress');
  state.menuButton = document.querySelector('.menu-toggle');
  state.navigation = document.querySelector('#primary-nav');
  state.navLinks = state.navigation
    ? Array.from(state.navigation.querySelectorAll('a[href^="#"]'))
    : [];
  state.spySections = state.navLinks
    .map((link) => {
      const section = document.querySelector(link.getAttribute('href'));
      return section ? { link, section } : null;
    })
    .filter(Boolean);

  state.languageSwitch = document.querySelector('.language-switch');
  const shouldPreserveHash =
    state.languageSwitch && state.languageSwitch.dataset.preserveHash === 'true';
  state.alternatePage = shouldPreserveHash ? new URL(state.languageSwitch.href) : null;
  if (shouldPreserveHash) {
    updateLanguageLink();
  }

  if (state.menuButton && state.navigation) {
    state.menuButton.addEventListener('click', () => {
      const isOpen = state.menuButton.getAttribute('aria-expanded') === 'true';
      setMenu(!isOpen);
    });
    updateNavigation();
  }

  // Re-apply persisted theme before revealing toggle button
  try {
    const savedTheme = localStorage.getItem('selected-theme');
    if (savedTheme === 'dark' || savedTheme === 'light') root().dataset.theme = savedTheme;
  } catch {
    // Ignore storage errors.
  }

  state.themeButton = document.querySelector('.theme-toggle');
  if (state.themeButton) {
    state.themeButton.classList.add('is-initializing');
    state.themeButton.hidden = false;
    updateThemeButton();
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        state.themeButton?.classList.remove('is-initializing');
      });
    });

    state.themeButton.addEventListener('click', () => {
      const nextTheme = isDark() ? 'light' : 'dark';

      if (prefersReducedMotion.matches) {
        applyTheme(nextTheme);
        return;
      }

      if (typeof document.startViewTransition === 'function') {
        const rect = state.themeButton.getBoundingClientRect();
        const x = rect.left + rect.width / 2;
        const y = rect.top + rect.height / 2;
        const endRadius = Math.hypot(
          Math.max(x, window.innerWidth - x),
          Math.max(y, window.innerHeight - y)
        );

        root().classList.add('is-theme-switching');
        const transition = document.startViewTransition(() => {
          applyTheme(nextTheme);
        });

        transition.finished.finally(() => {
          root().classList.remove('is-theme-switching');
        });

        transition.ready
          .then(() => {
            document.documentElement.animate(
              {
                clipPath: [
                  `circle(0px at ${x}px ${y}px)`,
                  `circle(${endRadius}px at ${x}px ${y}px)`,
                ],
              },
              {
                duration: 540,
                easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
                pseudoElement: '::view-transition-new(root)',
              }
            );
          })
          .catch(() => {
            root().classList.remove('is-theme-switching');
          });
        return;
      }

      root().classList.add('theme-transitioning');
      applyTheme(nextTheme);
      clearTimeout(state.themeTransitionTimer);
      state.themeTransitionTimer = setTimeout(() => {
        root().classList.remove('theme-transitioning');
      }, 500);
    });
  }

  if (window.__pendingLangScroll) {
    restoreLanguageScroll(true);
  } else {
    updateScrollUI();
  }
  setupRevealAnimations();

  document.querySelectorAll('.tech-grid article').forEach((card) => {
    card.addEventListener('pointermove', (event) => {
      const rect = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${event.clientX - rect.left}px`);
      card.style.setProperty('--my', `${event.clientY - rect.top}px`);
    });
  });

  const form = document.querySelector('#contact-form');
  if (form) {
    const sendButton = form.querySelector('button[type="submit"]');
    const status = form.querySelector('.form-status');
    const messages = form.dataset;

    form.hidden = false;
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (sendButton.disabled) return;

      sendButton.disabled = true;
      status.textContent = messages.sending;
      form.elements.namedItem('contact_number').value = Math.floor(10000 + Math.random() * 90000);

      try {
        const client = await loadEmailClient();
        await client.sendForm(
          'service_hhxzn99',
          'template_neujd7j',
          form,
          'user_QuPTGsbBPFfe1R88S47jJ'
        );
        form.reset();
        status.textContent = messages.sent;
      } catch {
        status.textContent = messages.failed;
      } finally {
        sendButton.disabled = false;
      }
    });
  }
}

bindGlobalListenersOnce();
document.addEventListener('astro:page-load', initPage);
