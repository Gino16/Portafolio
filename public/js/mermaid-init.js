/**
 * Inicializador cliente de Mermaid compatible con Astro <ClientRouter />.
 * Cachea la importación de Mermaid, re-dibuja diagramas al alternar modo claro/oscuro
 * y provee vista de pantalla completa (lightbox) con zoom y desplazamiento (pan).
 */
let mermaidPromise = null;
let currentSources = [];
let renderSeq = 0;

const modalState = {
  el: null,
  viewport: null,
  canvas: null,
  zoomLabel: null,
  media: null,
  baseWidth: 0,
  scale: 1,
  panX: 0,
  panY: 0,
  isDragging: false,
  pointers: new Map(),
  pinchStartDist: 0,
  pinchStartScale: 1,
  pinchStartMidX: 0,
  pinchStartMidY: 0,
  dragStartX: 0,
  dragStartY: 0,
  panStartX: 0,
  panStartY: 0,
  lastTrigger: null,
};

function getUiLabels() {
  const host = document.querySelector('[data-mermaid-i18n]');
  if (host && host.dataset.mermaidI18n) {
    try {
      return JSON.parse(host.dataset.mermaidI18n);
    } catch {
      // Fall back to default labels if JSON parsing fails.
    }
  }
  return {
    expand: 'Expand',
    expandAria: 'Open diagram in fullscreen',
    zoomOut: 'Zoom out',
    zoomIn: 'Zoom in',
    reset: 'Reset zoom',
    close: 'Close',
    hint: 'Drag to pan · Scroll to zoom · Esc to close',
  };
}

function isDarkMode() {
  const explicit = document.documentElement.dataset.theme;
  if (explicit) return explicit === 'dark';
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function getThemeConfig(dark) {
  return {
    startOnLoad: false,
    securityLevel: 'loose',
    theme: 'base',
    fontFamily: '"Inter", "Segoe UI", system-ui, sans-serif',
    themeVariables: dark
      ? {
          background: '#192821',
          primaryColor: '#213a30',
          primaryTextColor: '#eef6ef',
          primaryBorderColor: '#a5e0c0',
          secondaryColor: '#121d19',
          secondaryTextColor: '#eef6ef',
          secondaryBorderColor: '#4d6f5e',
          tertiaryColor: '#1c3128',
          tertiaryTextColor: '#eef6ef',
          tertiaryBorderColor: '#384c42',
          lineColor: '#a5e0c0',
          textColor: '#eef6ef',
          mainBkg: '#213a30',
          nodeBorder: '#a5e0c0',
          clusterBkg: '#14221c',
          clusterBorder: '#4d6f5e',
          titleColor: '#eef6ef',
          edgeLabelBackground: '#192821',
          actorBkg: '#213a30',
          actorBorder: '#a5e0c0',
          actorTextColor: '#eef6ef',
          actorLineColor: '#4d6f5e',
          signalColor: '#a5e0c0',
          signalTextColor: '#eef6ef',
          labelBoxBkgColor: '#14221c',
          labelBoxBorderColor: '#4d6f5e',
          labelTextColor: '#eef6ef',
          loopTextColor: '#eef6ef',
          noteBkgColor: '#264236',
          noteBorderColor: '#a5e0c0',
          noteTextColor: '#eef6ef',
        }
      : {
          background: '#fffefa',
          primaryColor: '#eef5f0',
          primaryTextColor: '#17221e',
          primaryBorderColor: '#21684e',
          secondaryColor: '#f8f7f3',
          secondaryTextColor: '#17221e',
          secondaryBorderColor: '#b3cbbc',
          tertiaryColor: '#f2f6f2',
          tertiaryTextColor: '#17221e',
          tertiaryBorderColor: '#d8ded6',
          lineColor: '#21684e',
          textColor: '#17221e',
          mainBkg: '#eef5f0',
          nodeBorder: '#21684e',
          clusterBkg: '#f8f7f3',
          clusterBorder: '#b3cbbc',
          titleColor: '#17221e',
          edgeLabelBackground: '#fffefa',
          actorBkg: '#eef5f0',
          actorBorder: '#21684e',
          actorTextColor: '#17221e',
          actorLineColor: '#b3cbbc',
          signalColor: '#21684e',
          signalTextColor: '#17221e',
          labelBoxBkgColor: '#f8f7f3',
          labelBoxBorderColor: '#b3cbbc',
          labelTextColor: '#17221e',
          loopTextColor: '#17221e',
          noteBkgColor: '#e4efe7',
          noteBorderColor: '#21684e',
          noteTextColor: '#17221e',
        },
  };
}

function clampScale(next) {
  return Math.min(3.5, Math.max(0.5, Math.round(next * 100) / 100));
}

function applyModalTransform() {
  if (!modalState.canvas || !modalState.zoomLabel) return;
  if (modalState.media && modalState.baseWidth > 0) {
    modalState.media.style.width = `${Math.round(modalState.baseWidth * modalState.scale)}px`;
  }
  modalState.canvas.style.transform = `translate(calc(-50% + ${modalState.panX}px), calc(-50% + ${modalState.panY}px))`;
  modalState.zoomLabel.textContent = `${Math.round(modalState.scale * 100)}%`;
}

function resetModalView() {
  modalState.scale = 1;
  modalState.panX = 0;
  modalState.panY = 0;
  applyModalTransform();
}

function closeModal() {
  if (!modalState.el || !modalState.el.classList.contains('is-open')) return;
  modalState.el.classList.remove('is-open');
  modalState.el.setAttribute('aria-hidden', 'true');
  document.documentElement.style.overflow = '';
  document.body.style.overflow = '';
  modalState.isDragging = false;
  modalState.pointers.clear();
  modalState.pinchStartDist = 0;
  modalState.viewport?.classList.remove('is-dragging');
  if (modalState.lastTrigger && typeof modalState.lastTrigger.focus === 'function') {
    modalState.lastTrigger.focus({ preventScroll: true });
  }
  modalState.lastTrigger = null;
}

function ensureModal() {
  const labels = getUiLabels();
  if (modalState.el && document.body.contains(modalState.el)) {
    modalState.el.setAttribute('aria-label', labels.expandAria);
    const hint = modalState.el.querySelector('.mermaid-modal-hint');
    if (hint) hint.textContent = labels.hint;
    modalState.el
      .querySelector('[data-mermaid-zoom="out"]')
      ?.setAttribute('aria-label', labels.zoomOut);
    modalState.el
      .querySelector('[data-mermaid-zoom="reset"]')
      ?.setAttribute('aria-label', labels.reset);
    modalState.el
      .querySelector('[data-mermaid-zoom="in"]')
      ?.setAttribute('aria-label', labels.zoomIn);
    modalState.el.querySelector('[data-mermaid-close]')?.setAttribute('aria-label', labels.close);
    return modalState.el;
  }

  const modal = document.createElement('div');
  modal.className = 'mermaid-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-hidden', 'true');
  modal.setAttribute('aria-label', labels.expandAria);
  modal.innerHTML = `
    <div class="mermaid-modal-dialog">
      <div class="mermaid-modal-bar">
        <span class="mermaid-modal-hint">${labels.hint}</span>
        <div class="mermaid-modal-controls">
          <button type="button" class="mermaid-modal-btn" data-mermaid-zoom="out" aria-label="${labels.zoomOut}">−</button>
          <button type="button" class="mermaid-modal-btn" data-mermaid-zoom="reset" aria-label="${labels.reset}">100%</button>
          <button type="button" class="mermaid-modal-btn" data-mermaid-zoom="in" aria-label="${labels.zoomIn}">+</button>
          <button type="button" class="mermaid-modal-btn" data-mermaid-close aria-label="${labels.close}">×</button>
        </div>
      </div>
      <div class="mermaid-modal-viewport">
        <div class="mermaid-modal-canvas"></div>
      </div>
    </div>
  `;

  const viewport = modal.querySelector('.mermaid-modal-viewport');
  const canvas = modal.querySelector('.mermaid-modal-canvas');
  const zoomLabel = modal.querySelector('[data-mermaid-zoom="reset"]');

  modal.addEventListener('click', (event) => {
    if (event.target === modal) closeModal();
  });

  modal.querySelector('[data-mermaid-close]').addEventListener('click', closeModal);
  modal.querySelector('[data-mermaid-zoom="in"]').addEventListener('click', () => {
    modalState.scale = clampScale(modalState.scale + 0.25);
    applyModalTransform();
  });
  modal.querySelector('[data-mermaid-zoom="out"]').addEventListener('click', () => {
    modalState.scale = clampScale(modalState.scale - 0.25);
    applyModalTransform();
  });
  zoomLabel.addEventListener('click', resetModalView);

  viewport.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      const delta = event.deltaY < 0 ? 0.15 : -0.15;
      modalState.scale = clampScale(modalState.scale + delta);
      applyModalTransform();
    },
    { passive: false }
  );

  const capturePointer = (id) => {
    try {
      viewport.setPointerCapture(id);
    } catch {
      // Ignore synthetic or non-capturable pointers.
    }
  };

  viewport.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    modalState.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    capturePointer(event.pointerId);

    if (modalState.pointers.size === 1) {
      modalState.isDragging = true;
      modalState.pinchStartDist = 0;
      modalState.dragStartX = event.clientX;
      modalState.dragStartY = event.clientY;
      modalState.panStartX = modalState.panX;
      modalState.panStartY = modalState.panY;
      viewport.classList.add('is-dragging');
    } else if (modalState.pointers.size === 2) {
      const [p1, p2] = Array.from(modalState.pointers.values());
      modalState.pinchStartDist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      modalState.pinchStartScale = modalState.scale;
      modalState.pinchStartMidX = (p1.x + p2.x) / 2;
      modalState.pinchStartMidY = (p1.y + p2.y) / 2;
      modalState.panStartX = modalState.panX;
      modalState.panStartY = modalState.panY;
    }
  });

  viewport.addEventListener('pointermove', (event) => {
    if (!modalState.pointers.has(event.pointerId)) return;
    modalState.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (modalState.pointers.size === 2 && modalState.pinchStartDist > 0) {
      const [p1, p2] = Array.from(modalState.pointers.values());
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const midX = (p1.x + p2.x) / 2;
      const midY = (p1.y + p2.y) / 2;
      modalState.scale = clampScale(
        modalState.pinchStartScale * (dist / modalState.pinchStartDist)
      );
      modalState.panX = modalState.panStartX + (midX - modalState.pinchStartMidX);
      modalState.panY = modalState.panStartY + (midY - modalState.pinchStartMidY);
      applyModalTransform();
    } else if (modalState.pointers.size === 1 && modalState.isDragging) {
      modalState.panX = modalState.panStartX + (event.clientX - modalState.dragStartX);
      modalState.panY = modalState.panStartY + (event.clientY - modalState.dragStartY);
      applyModalTransform();
    }
  });

  const stopDrag = (event) => {
    if (!modalState.pointers.has(event.pointerId)) return;
    modalState.pointers.delete(event.pointerId);
    if (event.pointerId !== undefined && viewport.hasPointerCapture?.(event.pointerId)) {
      viewport.releasePointerCapture(event.pointerId);
    }

    if (modalState.pointers.size === 1) {
      const [remaining] = Array.from(modalState.pointers.values());
      modalState.pinchStartDist = 0;
      modalState.isDragging = true;
      modalState.dragStartX = remaining.x;
      modalState.dragStartY = remaining.y;
      modalState.panStartX = modalState.panX;
      modalState.panStartY = modalState.panY;
    } else if (modalState.pointers.size === 0) {
      modalState.isDragging = false;
      modalState.pinchStartDist = 0;
      viewport.classList.remove('is-dragging');
    }
  };
  viewport.addEventListener('pointerup', stopDrag);
  viewport.addEventListener('pointercancel', stopDrag);

  document.body.appendChild(modal);
  modalState.el = modal;
  modalState.viewport = viewport;
  modalState.canvas = canvas;
  modalState.zoomLabel = zoomLabel;
  return modal;
}

function showInModal(mediaEl, aspectRatio, triggerEl) {
  const modal = ensureModal();
  modalState.canvas.innerHTML = '';
  modalState.canvas.appendChild(mediaEl);
  modalState.media = mediaEl;
  modalState.lastTrigger = triggerEl || null;
  document.documentElement.style.overflow = 'hidden';
  document.body.style.overflow = 'hidden';
  modal.classList.add('is-open');
  modal.setAttribute('aria-hidden', 'false');

  const vpRect = modalState.viewport.getBoundingClientRect();
  const availW = Math.max(200, (vpRect.width || window.innerWidth * 0.9) - 24);
  const availH = Math.max(180, (vpRect.height || window.innerHeight * 0.75) - 24);
  const safeRatio = aspectRatio > 0 ? aspectRatio : 1.6;
  const fitByWidth = availW;
  const fitByHeight = availH * safeRatio;
  modalState.baseWidth = Math.max(180, Math.floor(Math.min(fitByWidth, fitByHeight)));

  resetModalView();
  modal.querySelector('[data-mermaid-close]').focus({ preventScroll: true });
}

function openModal(svgElement, triggerEl) {
  const rect = svgElement.getBoundingClientRect();
  const viewBoxAttr = svgElement.getAttribute('viewBox');
  let aspectRatio = rect.height > 0 ? rect.width / rect.height : 1.6;
  if (viewBoxAttr) {
    const parts = viewBoxAttr
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
      aspectRatio = parts[2] / parts[3];
    }
  }

  const cloned = svgElement.cloneNode(true);
  if (!cloned.getAttribute('viewBox') && rect.width > 0 && rect.height > 0) {
    cloned.setAttribute('viewBox', `0 0 ${rect.width} ${rect.height}`);
  }
  cloned.removeAttribute('style');
  cloned.removeAttribute('width');
  cloned.removeAttribute('height');

  showInModal(cloned, aspectRatio, triggerEl);
}

function openImageModal(imgElement, triggerEl) {
  const rect = imgElement.getBoundingClientRect();
  const natW = imgElement.naturalWidth || rect.width || 1600;
  const natH = imgElement.naturalHeight || rect.height || 900;
  const aspectRatio = natH > 0 ? natW / natH : 1.6;

  const fullImg = document.createElement('img');
  fullImg.src = imgElement.currentSrc || imgElement.src;
  fullImg.alt = imgElement.alt || '';
  fullImg.draggable = false;

  showInModal(fullImg, aspectRatio, triggerEl);
}

function bindScreenshotLightboxes() {
  const labels = getUiLabels();
  document.querySelectorAll('.case-screenshot img').forEach((img) => {
    if (img.dataset.lightboxBound === 'true') return;
    img.dataset.lightboxBound = 'true';
    img.setAttribute('tabindex', '0');
    img.setAttribute('role', 'button');
    img.setAttribute('aria-label', `${labels.expandAria}: ${img.alt || ''}`.trim());

    img.addEventListener('click', () => openImageModal(img, img));
    img.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        openImageModal(img, img);
      }
    });
  });
}

function loadMermaid() {
  if (!mermaidPromise) {
    mermaidPromise = import('https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs')
      .then((mod) => mod.default)
      .catch((err) => {
        mermaidPromise = null;
        throw err;
      });
  }
  return mermaidPromise;
}

function attachDiagramMarkup(wrapper, svg) {
  const labels = getUiLabels();
  wrapper.innerHTML = `
    <button type="button" class="mermaid-expand-btn" aria-label="${labels.expandAria}">
      <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>
      </svg>
      <span>${labels.expand}</span>
    </button>
    <div class="mermaid-diagram-stage" role="button" tabindex="0" aria-label="${labels.expandAria}">${svg}</div>
  `;

  const expandBtn = wrapper.querySelector('.mermaid-expand-btn');
  const stage = wrapper.querySelector('.mermaid-diagram-stage');
  const svgEl = stage.querySelector('svg');
  if (!svgEl) return;

  expandBtn.addEventListener('click', () => openModal(svgEl, expandBtn));
  stage.addEventListener('click', () => openModal(svgEl, stage));
  stage.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openModal(svgEl, stage);
    }
  });
}

async function renderCurrentSources() {
  if (currentSources.length === 0) return;

  const seq = ++renderSeq;
  try {
    const mermaid = await loadMermaid();
    if (seq !== renderSeq) return;

    mermaid.initialize(getThemeConfig(isDarkMode()));

    for (const item of currentSources) {
      if (!document.contains(item.wrapper)) continue;
      try {
        const { svg } = await mermaid.render(`${item.id}-${seq}`, item.source);
        if (seq !== renderSeq) return;
        attachDiagramMarkup(item.wrapper, svg);
      } catch (err) {
        console.warn(`Mermaid could not render ${item.id}:`, err);
      }
    }
  } catch {
    // Fallback silencioso si no hay acceso a CDN: el código Mermaid legible permanece en <pre>.
  }
}

function initMermaidPage() {
  bindScreenshotLightboxes();
  const wrappers = Array.from(document.querySelectorAll('[data-mermaid-container]'));
  if (wrappers.length === 0) {
    currentSources = [];
    return;
  }

  currentSources = wrappers
    .map((wrapper, index) => {
      let source = wrapper.dataset.mermaidSource;
      if (!source) {
        const pre = wrapper.querySelector('pre.mermaid');
        source = pre ? pre.textContent.trim() : '';
        if (source) wrapper.dataset.mermaidSource = source;
      }
      return { wrapper, source, id: `mermaid-diagram-${index}` };
    })
    .filter((item) => item.source.length > 0);

  renderCurrentSources();
}

if (!window.__mermaidGlobalInit) {
  window.__mermaidGlobalInit = true;
  window.addEventListener('themechange', renderCurrentSources);
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (!document.documentElement.dataset.theme) renderCurrentSources();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeModal();
  });
  document.addEventListener('astro:before-swap', closeModal);
  document.addEventListener('astro:page-load', initMermaidPage);
}

initMermaidPage();
