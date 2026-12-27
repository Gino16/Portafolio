#!/usr/bin/env node
/**
 * Automated browser verification for Gino Ascencio's bilingual portfolio.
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

const outArgIndex = process.argv.indexOf('--out');
const outDir = outArgIndex !== -1 && process.argv[outArgIndex + 1]
  ? path.resolve(process.argv[outArgIndex + 1])
  : '/tmp/portafolio-verify';

fs.mkdirSync(outDir, { recursive: true });

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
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
  throw new Error('Could not find Chrome/Chromium binary. Set CHROME_BIN to its path.');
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
      const safePath = path.normalize(reqPath).replace(/^(\.\.[/\\])+/, '');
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

const chromeBin = findChrome();
const debugPort = await getFreePort();
const { server, port } = await startStaticServer(projectDir);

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

  // 1. Spanish page initial load (Light theme)
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/index.html` });
  await sleep(1200);

  const esInit = await cdp.eval(`(() => {
    const btn = document.querySelector('.theme-toggle');
    const h1 = document.querySelector('h1');
    return {
      hidden: btn.hidden,
      checked: btn.getAttribute('aria-checked'),
      label: btn.getAttribute('aria-label'),
      h1Opacity: getComputedStyle(h1).opacity,
      h1HasReveal: h1.hasAttribute('data-reveal')
    };
  })()`);

  assert(esInit.hidden === false, 'Theme switch is visible on ES page');
  assert(esInit.checked === 'false', 'Theme switch starts in light mode (aria-checked="false")');
  assert(esInit.label === 'Cambiar a modo oscuro', `ES theme label matches ("${esInit.label}")`);
  assert(esInit.h1Opacity === '1' && !esInit.h1HasReveal, 'Hero entrance reveals cleanly and removes data-reveal');
  await cdp.screenshot('es-light-hero.png');

  // 2. Toggle to Dark theme
  await cdp.eval(`document.querySelector('.theme-toggle').click()`);
  await sleep(750);

  const esDark = await cdp.eval(`(() => {
    const btn = document.querySelector('.theme-toggle');
    const thumb = document.querySelector('.theme-thumb');
    const matrix = new DOMMatrixReadOnly(getComputedStyle(thumb).transform);
    return {
      dataTheme: document.documentElement.dataset.theme,
      checked: btn.getAttribute('aria-checked'),
      label: btn.getAttribute('aria-label'),
      thumbX: Math.round(matrix.m41),
      saved: localStorage.getItem('selected-theme')
    };
  })()`);

  assert(esDark.dataTheme === 'dark' && esDark.saved === 'dark', 'Dark theme applied and persisted in localStorage');
  assert(esDark.checked === 'true' && esDark.label === 'Cambiar a modo claro', 'Theme switch updates aria-checked and ES light-mode label');
  assert(esDark.thumbX > 20, `Theme switch thumb slid to dark position (translateX=${esDark.thumbX}px)`);
  await cdp.screenshot('es-dark-hero.png');

  // 3. Smooth scroll to #skills & verify scrollspy, progress, reveal cleanup & spotlight
  await cdp.eval(`document.querySelector('#primary-nav a[href="#skills"]').click()`);
  await sleep(1900);

  const skillsState = await cdp.eval(`(() => {
    const link = document.querySelector('#primary-nav a[href="#skills"]');
    const progressMatrix = new DOMMatrixReadOnly(getComputedStyle(document.querySelector('.scroll-progress')).transform);
    const card = document.querySelector('.tech-grid article');
    const rect = card.getBoundingClientRect();
    card.dispatchEvent(new PointerEvent('pointermove', {
      clientX: rect.left + 72,
      clientY: rect.top + 48,
      bubbles: true
    }));
    return {
      scrollY: Math.round(window.scrollY),
      hash: window.location.hash,
      activeNav: link.classList.contains('is-active'),
      ariaCurrent: link.getAttribute('aria-current'),
      headerScrolled: document.querySelector('.site-header').classList.contains('is-scrolled'),
      progressScaleX: Number(progressMatrix.a.toFixed(2)),
      cardOpacity: getComputedStyle(card).opacity,
      cardHasReveal: card.hasAttribute('data-reveal'),
      mx: card.style.getPropertyValue('--mx'),
      my: card.style.getPropertyValue('--my')
    };
  })()`);

  assert(skillsState.scrollY > 500 && skillsState.hash === '#skills', `Smooth scroll reached #skills (scrollY=${skillsState.scrollY})`);
  assert(skillsState.activeNav && skillsState.ariaCurrent === 'location', 'Scrollspy highlights #skills nav link with aria-current="location"');
  assert(skillsState.headerScrolled && skillsState.progressScaleX > 0.3, `Header elevated and scroll progress active (scaleX=${skillsState.progressScaleX})`);
  assert(skillsState.cardOpacity === '1' && !skillsState.cardHasReveal, 'Tech card reveal finished and cleaned up data-reveal');
  assert(skillsState.mx === '72px' && skillsState.my === '48px', 'Tech card pointer spotlight tracks cursor (--mx/--my)');
  await cdp.screenshot('es-dark-skills.png');

  // 4. Smooth scroll to #contact
  await cdp.eval(`document.querySelector('#primary-nav a[href="#contact"]').click()`);
  await sleep(1300);

  const contactState = await cdp.eval(`(() => {
    const link = document.querySelector('#primary-nav a[href="#contact"]');
    return {
      hash: window.location.hash,
      activeNav: link.classList.contains('is-active')
    };
  })()`);

  assert(contactState.hash === '#contact' && contactState.activeNav, 'Smooth scroll reached #contact and updated scrollspy');
  await cdp.screenshot('es-dark-contact.png');

  // 5. Switch back to light and verify EN page parity
  await cdp.eval(`document.querySelector('.theme-toggle').click()`);
  await sleep(650);
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/en/index.html` });
  await sleep(1100);

  const enState = await cdp.eval(`(() => {
    const btn = document.querySelector('.theme-toggle');
    return {
      lang: document.documentElement.lang,
      dataTheme: document.documentElement.dataset.theme,
      checked: btn.getAttribute('aria-checked'),
      label: btn.getAttribute('aria-label')
    };
  })()`);

  assert(enState.lang === 'en' && enState.dataTheme === 'light' && enState.checked === 'false', 'EN page preserves saved light theme');
  assert(enState.label === 'Switch to dark mode', `EN theme label localized ("${enState.label}")`);

  // 6. Mobile viewport check (375x812): single-row header, no horizontal overflow, smooth drawer
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 375, height: 812, deviceScaleFactor: 2, mobile: true
  });
  await sleep(450);
  await cdp.eval(`document.querySelector('.menu-toggle').click()`);
  await sleep(400);

  const mobileState = await cdp.eval(`(() => {
    const brand = document.querySelector('.brand').getBoundingClientRect();
    const menuBtn = document.querySelector('.menu-toggle');
    const menuRect = menuBtn.getBoundingClientRect();
    const langRect = document.querySelector('.language-switch').getBoundingClientRect();
    const themeRect = document.querySelector('.theme-toggle').getBoundingClientRect();
    const nav = document.querySelector('#primary-nav');
    const tops = [brand.top, menuRect.top, langRect.top, themeRect.top];
    const maxRowDiff = Math.max(...tops) - Math.min(...tops);
    return {
      menuVisible: !menuBtn.hidden,
      expanded: menuBtn.getAttribute('aria-expanded'),
      isOpen: nav.classList.contains('is-open'),
      navOpacity: getComputedStyle(nav).opacity,
      overflowX: document.documentElement.scrollWidth > window.innerWidth,
      maxRowDiff: Math.round(maxRowDiff)
    };
  })()`);

  assert(!mobileState.overflowX, 'Mobile viewport (375px) has zero horizontal overflow');
  assert(mobileState.maxRowDiff <= 12, `Mobile header items stay on a single row (vertical diff=${mobileState.maxRowDiff}px)`);
  assert(mobileState.menuVisible && mobileState.expanded === 'true' && mobileState.isOpen && mobileState.navOpacity === '1', 'Mobile drawer opens smoothly');
  await cdp.screenshot('en-light-mobile-menu.png');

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
