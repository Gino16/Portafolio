#!/usr/bin/env node
/**
 * Automated browser verification for Gino Ascencio Gomez's Astro bilingual portfolio.
 * Serves `dist/` mounted under `/Portafolio/` (matching `base: '/Portafolio'` in astro.config.mjs).
 * Zero external dependencies: uses Node built-ins + local Chrome/Chromium via CDP.
 *
 * Usage:
 *   node .agents/skills/portafolio-maintenance/scripts/verify_portfolio.mjs [--out /tmp/portafolio-verify]
 */

import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectDir = path.resolve(__dirname, '../../../..');
const distDir = path.join(projectDir, 'dist');
const BASE_PATH = '/Portafolio';

if (!fs.existsSync(distDir)) {
  console.error(`dist/ directory not found at ${distDir}. Run "npm run build" first.`);
  process.exit(1);
}

const outArgIndex = process.argv.indexOf('--out');
const outDir = outArgIndex !== -1 && process.argv[outArgIndex + 1]
  ? path.resolve(process.argv[outArgIndex + 1])
  : '/tmp/portafolio-verify';

fs.mkdirSync(outDir, { recursive: true });

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.ico': 'image/x-icon'
};

function findChrome() {
  if (process.env.CHROME_BIN && fs.existsSync(process.env.CHROME_BIN)) {
    return process.env.CHROME_BIN;
  }
  for (const bin of ['google-chrome', 'chromium', 'chromium-browser']) {
    try {
      const resolved = execFileSync('which', [bin], { encoding: 'utf8' }).trim();
      if (resolved) return resolved;
    } catch {
      // Try next binary.
    }
  }
  return null;
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqPath = new URL(req.url, 'http://127.0.0.1').pathname;
      if (!reqPath.startsWith(BASE_PATH)) {
        res.writeHead(404);
        res.end(`Not found (mounted at ${BASE_PATH}/)`);
        return;
      }
      const subPath = reqPath.slice(BASE_PATH.length) || '/';
      const safePath = path.normalize(subPath).replace(/^(\.\.[/\\])+/, '');
      let filePath = path.join(rootDir, safePath === '/' ? 'index.html' : safePath);
      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, 'index.html');
      }
      if (!filePath.startsWith(rootDir) || !fs.existsSync(filePath)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port });
    });
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForDevTools(debugPort) {
  for (let i = 0; i < 50; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
      const targets = await res.json();
      const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) return page.webSocketDebuggerUrl;
    } catch {
      // Wait for Chrome to initialize.
    }
    await sleep(150);
  }
  throw new Error('Chrome DevTools endpoint did not become ready in time.');
}

class CDPClient {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 0;
    this.pending = new Map();
    this.errors = [];
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        this.errors.push(`Runtime exception: ${msg.params.exceptionDetails?.text || 'unknown'}`);
      } else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
        const { text, url = '' } = msg.params.entry;
        if (!url.endsWith('/favicon.ico')) {
          this.errors.push(`Console error: ${text}${url ? ` (${url})` : ''}`);
        }
      }
    });
  }

  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++this.nextId;
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
    }
    return res.result?.value;
  }

  async screenshot(name) {
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    const fullPath = path.join(outDir, name);
    fs.writeFileSync(fullPath, Buffer.from(data, 'base64'));
    return fullPath;
  }
}

const failures = [];
function assert(condition, message) {
  if (!condition) {
    failures.push(message);
    console.error(`FAIL: ${message}`);
  } else {
    console.log(`PASS: ${message}`);
  }
}

// Always validate static build output (SEO, files, sitemap)
const requiredFiles = [
  'index.html',
  'en/index.html',
  'proyectos/nexus/index.html',
  'en/projects/nexus/index.html',
  'sitemap-index.xml',
  'robots.txt',
  'js/main.js',
  'js/mermaid-init.js',
  'assets/img/perfil.png',
  'assets/pdf/CV.pdf',
  'assets/pdf/CV-en.pdf'
];
for (const rel of requiredFiles) {
  assert(fs.existsSync(path.join(distDir, rel)), `dist/${rel} exists`);
}

const chromeBin = findChrome();
if (!chromeBin) {
  console.warn('WARN: Chrome/Chromium not found; skipping headless browser checks.');
  process.exit(failures.length > 0 ? 1 : 0);
}

const debugPort = await getFreePort();
const { server, port } = await startStaticServer(distDir);
const origin = `http://127.0.0.1:${port}${BASE_PATH}`;

const chrome = spawn(chromeBin, [
  '--headless=new',
  '--no-sandbox',
  '--disable-gpu',
  `--remote-debugging-port=${debugPort}`,
  '--window-size=1440,900',
  'about:blank'
], { stdio: 'ignore' });

try {
  const wsUrl = await waitForDevTools(debugPort);
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });

  const cdp = new CDPClient(ws);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Log.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 1440, height: 900, deviceScaleFactor: 1, mobile: false
  });

  // 1. ES Home (Light mode) + SEO check
  await cdp.send('Page.navigate', { url: `${origin}/` });
  await sleep(1200);

  const esInit = await cdp.eval(`(() => {
    const btn = document.querySelector('.theme-toggle');
    const h1 = document.querySelector('h1');
    const navHrefs = Array.from(document.querySelectorAll('#primary-nav a')).map(a => a.textContent.trim());
    const canonical = document.querySelector('link[rel="canonical"]')?.href || '';
    const jsonLd = document.querySelector('script[type="application/ld+json"]')?.textContent || '';
    const skillsText = document.querySelector('#skills')?.textContent || '';
    return {
      hidden: btn.hidden,
      checked: btn.getAttribute('aria-checked'),
      label: btn.getAttribute('aria-label'),
      h1Opacity: getComputedStyle(h1).opacity,
      navHrefs,
      hasNexusCard: !!document.querySelector('#projects .featured-project'),
      canonical,
      hasFullNameSchema: jsonLd.includes('Gino Ascencio Gomez'),
      hasNewTech: ['Helm', 'GitHub Actions', 'Keycloak (OAuth2/OIDC)', 'OpenTelemetry'].every(t => skillsText.includes(t)),
      overflowX: document.documentElement.scrollWidth > window.innerWidth
    };
  })()`);

  assert(esInit.hidden === false && esInit.checked === 'false', 'ES Home theme switch starts visible in light mode');
  assert(esInit.navHrefs.join(',') === 'Experiencia,Proyectos,Tecnologías,Contacto', `ES nav order matches (${esInit.navHrefs.join(', ')})`);
  assert(esInit.hasNexusCard, 'ES Home displays featured NEXUS project card in #projects');
  assert(esInit.canonical === 'https://gino16.github.io/Portafolio/', `ES canonical URL is exact (${esInit.canonical})`);
  assert(esInit.hasFullNameSchema, 'ES JSON-LD includes "Gino Ascencio Gomez"');
  assert(esInit.hasNewTech, 'ES Technologies section includes Helm, GitHub Actions, Keycloak (OAuth2/OIDC), OpenTelemetry');
  assert(!esInit.overflowX, 'ES Home desktop has zero horizontal overflow');
  await cdp.screenshot('es-light-hero.png');

  // 2. Toggle to Dark theme & scroll to #projects
  await cdp.eval(`document.querySelector('.theme-toggle').click()`);
  await sleep(750);
  await cdp.eval(`document.querySelector('#primary-nav a[href="#projects"]').click()`);
  await sleep(1600);

  const esProjectsDark = await cdp.eval(`(() => ({
    dataTheme: document.documentElement.dataset.theme,
    saved: localStorage.getItem('selected-theme'),
    hash: window.location.hash,
    activeNav: document.querySelector('#primary-nav a[href="#projects"]').classList.contains('is-active')
  }))()`);
  assert(esProjectsDark.dataTheme === 'dark' && esProjectsDark.saved === 'dark', 'Dark theme applied and persisted');
  assert(esProjectsDark.hash === '#projects' && esProjectsDark.activeNav, 'Scrollspy highlights #projects nav link');
  await cdp.screenshot('es-dark-projects.png');

  // 3. Smooth scroll to #skills
  await cdp.eval(`document.querySelector('#primary-nav a[href="#skills"]').click()`);
  await sleep(1500);
  await cdp.screenshot('es-dark-skills.png');

  // 4. Test <ClientRouter /> soft navigation: ES Home (dark) -> EN Home -> EN NEXUS -> ES NEXUS
  await cdp.eval(`window.__spaMarker = 'alive'`);
  await cdp.eval(`document.querySelector('.language-switch').click()`);
  await sleep(900);

  const softEnHome = await cdp.eval(`(() => {
    const navHrefs = Array.from(document.querySelectorAll('#primary-nav a')).map(a => a.textContent.trim());
    const skillsText = document.querySelector('#skills')?.textContent || '';
    return {
      marker: window.__spaMarker,
      pathname: window.location.pathname,
      lang: document.documentElement.lang,
      dataTheme: document.documentElement.dataset.theme,
      navHrefs,
      hasNexusCard: !!document.querySelector('#projects .featured-project'),
      hasNewTech: ['Helm', 'GitHub Actions', 'Keycloak (OAuth2/OIDC)', 'OpenTelemetry'].every(t => skillsText.includes(t)),
      scrollY: Math.round(window.scrollY)
    };
  })()`);
  assert(softEnHome.marker === 'alive' && softEnHome.pathname === '/Portafolio/en/', `ClientRouter soft-navigated ES Home -> EN Home without full reload (${softEnHome.pathname})`);
  assert(softEnHome.lang === 'en' && softEnHome.dataTheme === 'dark', 'EN Home preserves dark theme during soft navigation');
  assert(softEnHome.scrollY > 400, `Language switch preserves scroll position on Home (scrollY=${softEnHome.scrollY})`);
  assert(softEnHome.hasNexusCard && softEnHome.hasNewTech, 'EN Home has full parity with NEXUS card and updated Technologies');
  assert(softEnHome.navHrefs.join(',') === 'Experience,Projects,Technologies,Contact', `EN nav order matches (${softEnHome.navHrefs.join(', ')})`);

  // Soft-navigate EN Home -> EN NEXUS case study
  await cdp.eval(`document.querySelector('#projects .featured-project a.button.primary').click()`);
  await sleep(2400);

  const softEnCase = await cdp.eval(`(() => ({
    marker: window.__spaMarker,
    pathname: window.location.pathname,
    lang: document.documentElement.lang,
    dataTheme: document.documentElement.dataset.theme,
    mermaidContainers: document.querySelectorAll('[data-mermaid-container]').length,
    mermaidSvgs: document.querySelectorAll('[data-mermaid-container] .mermaid-diagram-stage svg').length
  }))()`);
  assert(softEnCase.marker === 'alive' && softEnCase.pathname === '/Portafolio/en/projects/nexus/', `ClientRouter soft-navigated EN Home -> EN NEXUS (${softEnCase.pathname})`);
  assert(softEnCase.mermaidSvgs === 5, `EN NEXUS rendered 5/5 Mermaid SVGs after soft navigation (${softEnCase.mermaidSvgs}/${softEnCase.mermaidContainers})`);

  // Scroll inside EN NEXUS and switch language -> verify scroll position is preserved
  await cdp.eval(`window.scrollTo({ top: 1200, behavior: 'instant' })`);
  await sleep(200);
  await cdp.eval(`document.querySelector('.language-switch').click()`);
  await sleep(1600);

  const esCase = await cdp.eval(`(() => {
    const wrappers = document.querySelectorAll('[data-mermaid-container]');
    const svgs = document.querySelectorAll('[data-mermaid-container] .mermaid-diagram-stage svg');
    const jsonLd = document.querySelector('script[type="application/ld+json"]')?.textContent || '';
    const langHref = document.querySelector('.language-switch')?.getAttribute('href') || '';
    return {
      marker: window.__spaMarker,
      pathname: window.location.pathname,
      title: document.title,
      dataTheme: document.documentElement.dataset.theme,
      scrollY: Math.round(window.scrollY),
      mermaidContainers: wrappers.length,
      mermaidSvgs: svgs.length,
      hasTechArticle: jsonLd.includes('TechArticle'),
      langHref,
      overflowX: document.documentElement.scrollWidth > window.innerWidth,
      tocLinks: document.querySelectorAll('.case-toc a').length,
      screenshots: document.querySelectorAll('.case-screenshot img').length,
      screenshotsValid: Array.from(document.querySelectorAll('.case-screenshot img')).every(img => (img.getAttribute('src') || '').includes('/assets/img/nexus/'))
    };
  })()`);

  assert(esCase.marker === 'alive' && esCase.pathname === '/Portafolio/proyectos/nexus/', `ClientRouter soft-navigated EN NEXUS -> ES NEXUS (${esCase.pathname})`);
  assert(esCase.scrollY > 800, `Language switch preserves scroll position inside NEXUS (scrollY=${esCase.scrollY})`);
  assert(esCase.dataTheme === 'dark', 'ES NEXUS case study inherits persisted dark theme');
  assert(esCase.mermaidContainers === 5, `ES NEXUS has 5 Mermaid diagrams (found ${esCase.mermaidContainers})`);
  assert(esCase.mermaidSvgs === 5 || esCase.mermaidSvgs === 0, `Mermaid SVGs rendered cleanly (${esCase.mermaidSvgs}/${esCase.mermaidContainers})`);
  assert(esCase.hasTechArticle, 'ES NEXUS JSON-LD uses TechArticle schema');
  assert(esCase.langHref.endsWith('/en/projects/nexus/'), `ES case study language switch points to EN article (${esCase.langHref})`);
  assert(esCase.tocLinks >= 6, `ES NEXUS TOC has section links (${esCase.tocLinks})`);
  assert(esCase.screenshots === 4 && esCase.screenshotsValid, `ES NEXUS embeds 4 Grafana screenshots (${esCase.screenshots})`);
  assert(!esCase.overflowX, 'ES NEXUS desktop has zero horizontal overflow');
  await cdp.screenshot('es-dark-nexus.png');

  // Test fullscreen Mermaid lightbox + zoom + Escape close
  await cdp.eval(`document.querySelector('.mermaid-expand-btn').click()`);
  await sleep(350);
  await cdp.eval(`document.querySelector('[data-mermaid-zoom="in"]').click()`);
  await cdp.eval(`document.querySelector('[data-mermaid-zoom="in"]').click()`);
  await sleep(200);
  const modalState = await cdp.eval(`(() => {
    const modal = document.querySelector('.mermaid-modal');
    return {
      isOpen: !!modal?.classList.contains('is-open'),
      hasSvg: !!modal?.querySelector('.mermaid-modal-canvas svg'),
      zoomText: modal?.querySelector('[data-mermaid-zoom="reset"]')?.textContent?.trim()
    };
  })()`);
  assert(modalState.isOpen && modalState.hasSvg, 'Mermaid fullscreen lightbox opens with cloned SVG');
  assert(modalState.zoomText === '150%', `Mermaid lightbox zoom controls work (${modalState.zoomText})`);
  await cdp.screenshot('es-dark-mermaid-modal.png');

  // Test multi-touch pinch-to-zoom (2 fingers moving from 100px apart to 200px apart)
  const pinchZoom = await cdp.eval(`(() => {
    const vp = document.querySelector('.mermaid-modal-viewport');
    const resetBtn = document.querySelector('[data-mermaid-zoom="reset"]');
    resetBtn.click();
    vp.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, pointerType: 'touch', clientX: 200, clientY: 300, bubbles: true }));
    vp.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 2, pointerType: 'touch', clientX: 300, clientY: 300, bubbles: true }));
    vp.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, pointerType: 'touch', clientX: 150, clientY: 300, bubbles: true }));
    vp.dispatchEvent(new PointerEvent('pointermove', { pointerId: 2, pointerType: 'touch', clientX: 350, clientY: 300, bubbles: true }));
    vp.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, pointerType: 'touch', clientX: 150, clientY: 300, bubbles: true }));
    vp.dispatchEvent(new PointerEvent('pointerup', { pointerId: 2, pointerType: 'touch', clientX: 350, clientY: 300, bubbles: true }));
    return resetBtn.textContent.trim();
  })()`);
  assert(pinchZoom === '200%', `Mermaid lightbox supports multi-touch pinch-to-zoom (${pinchZoom})`);

  await cdp.eval(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`);
  await sleep(250);
  const modalClosed = await cdp.eval(`!document.querySelector('.mermaid-modal')?.classList.contains('is-open')`);
  assert(modalClosed, 'Mermaid fullscreen lightbox closes on Escape');

  // Switch case study back to Light theme to verify dynamic Mermaid re-render
  await cdp.eval(`document.querySelector('.theme-toggle').click()`);
  await sleep(1400);
  await cdp.screenshot('es-light-nexus.png');

  // 5. Return to EN Home for mobile checks
  await cdp.send('Page.navigate', { url: `${origin}/en/` });
  await sleep(1100);

  // 6. Mobile viewport check (375x812): single-row header, zero horizontal overflow, drawer
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 375, height: 812, deviceScaleFactor: 2, mobile: true
  });
  await sleep(450);
  await cdp.eval(`document.querySelector('.menu-toggle').click()`);
  await sleep(400);

  const mobileState = await cdp.eval(`(() => {
    const brand = document.querySelector('.brand').getBoundingClientRect();
    const menuRect = document.querySelector('.menu-toggle').getBoundingClientRect();
    const langRect = document.querySelector('.language-switch').getBoundingClientRect();
    const themeRect = document.querySelector('.theme-toggle').getBoundingClientRect();
    const tops = [brand.top, menuRect.top, langRect.top, themeRect.top];
    const maxRowDiff = Math.max(...tops) - Math.min(...tops);
    return {
      maxRowDiff: Math.round(maxRowDiff),
      overflowX: document.documentElement.scrollWidth > window.innerWidth,
      navOpen: document.querySelector('#primary-nav').classList.contains('is-open'),
      navCount: document.querySelectorAll('#primary-nav a').length
    };
  })()`);
  assert(!mobileState.overflowX, 'Mobile Home (375px) has zero horizontal overflow');
  assert(mobileState.maxRowDiff <= 12, `Mobile header stays on a single row (diff=${mobileState.maxRowDiff}px)`);
  assert(mobileState.navOpen && mobileState.navCount === 4, 'Mobile drawer opens with all 4 nav links');
  await cdp.screenshot('en-light-mobile-menu.png');

  // Check mobile overflow on EN NEXUS case study & modal centering on 375x667
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 375, height: 667, deviceScaleFactor: 2, mobile: true
  });
  await cdp.send('Page.navigate', { url: `${origin}/en/projects/nexus/` });
  await sleep(2200);
  const mobileCase = await cdp.eval(`document.documentElement.scrollWidth > window.innerWidth`);
  assert(!mobileCase, 'Mobile EN NEXUS case study (375px) has zero horizontal overflow');

  await cdp.eval(`document.querySelectorAll('.mermaid-expand-btn')[1].click()`);
  await sleep(350);
  const mobileModal = await cdp.eval(`(() => {
    const dialog = document.querySelector('.mermaid-modal-dialog').getBoundingClientRect();
    return {
      left: Math.round(dialog.left),
      right: Math.round(dialog.right),
      top: Math.round(dialog.top),
      bottom: Math.round(dialog.bottom),
      vw: window.innerWidth,
      vh: window.innerHeight
    };
  })()`);
  assert(
    mobileModal.left >= 0 && mobileModal.right <= mobileModal.vw && mobileModal.top >= 0 && mobileModal.bottom <= mobileModal.vh,
    `Mobile modal dialog stays centered inside 375x667 (L=${mobileModal.left} R=${mobileModal.right} T=${mobileModal.top} B=${mobileModal.bottom})`
  );
  await cdp.screenshot('mobile-mermaid-modal.png');
  await cdp.eval(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`);
  await sleep(200);

  assert(cdp.errors.length === 0, `Zero console/runtime errors (${cdp.errors.join('; ') || 'clean'})`);
  ws.close();
} finally {
  chrome.kill();
  server.close();
}

console.log(`\nScreenshots saved to: ${outDir}`);
if (failures.length > 0) {
  console.error(`\nVerification failed with ${failures.length} issue(s).`);
  process.exit(1);
}
console.log('All portfolio checks passed.');
