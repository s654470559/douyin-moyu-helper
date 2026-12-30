(function () {
  const cfgApi = globalThis.MoyuConfig;
  if (!cfgApi) return;

  const {
    STORAGE_KEY,
    SIZES,
    THEMES,
    clampOpacity,
    clampBox,
    normalizeConfig,
    resolveShortcut,
    isJingxuanUrl,
    fitContain,
  } = cfgApi;

  const BOOT_VEIL_ID = 'moyu-boot-veil';

  function loadStoredConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return normalizeConfig(raw ? JSON.parse(raw) : null);
    } catch (_) {
      return normalizeConfig();
    }
  }

  function persistConfig(next) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch (_) {}
  }

  function showBootVeil() {
    if (document.getElementById(BOOT_VEIL_ID)) return;
    const style = document.createElement('style');
    style.id = BOOT_VEIL_ID;
    style.textContent =
      'html::before{content:"";position:fixed;inset:0;z-index:2147483647;background:#ffffff;pointer-events:none;}';
    (document.documentElement || document.head)?.appendChild(style);
  }

  function removeBootVeil() {
    document.getElementById(BOOT_VEIL_ID)?.remove();
  }

  let config = loadStoredConfig();
  // At document_start, synchronously cover page with solid white veil if disguise is active.
  if (config.enabled || config.bossMode) {
    showBootVeil();
  }

  const CODE_FILES = {
    'token-refresh.ts': [
      "import { SessionStore, TokenPair } from './session-store';",
      "import { ExponentialBackoff } from './retry-policy';",
      '',
      'export interface RefreshOptions {',
      '  leewaySeconds?: number;',
      '  maxRetries?: number;',
      '  abortSignal?: AbortSignal;',
      '}',
      '',
      'const DEFAULT_LEEWAY = 120;',
      '',
      'export class TokenRefreshCoordinator {',
      '  private inflight: Promise<TokenPair> | null = null;',
      '  private readonly backoff = new ExponentialBackoff({ baseMs: 250, maxMs: 4000 });',
      '',
      '  constructor(private readonly store: SessionStore) {}',
      '',
      '  async ensureValidToken(opts: RefreshOptions = {}): Promise<TokenPair> {',
      '    const current = this.store.read();',
      '    const leeway = opts.leewaySeconds ?? DEFAULT_LEEWAY;',
      '    if (current && current.expiresAt - Date.now() / 1000 > leeway) {',
      '      return current;',
      '    }',
      '    if (!this.inflight) {',
      '      this.inflight = this.refreshWithRetry(opts.maxRetries ?? 3, opts.abortSignal)',
      '        .finally(() => {',
      '          this.inflight = null;',
      '        });',
      '    }',
      '    return this.inflight;',
      '  }',
      '',
      '  private async refreshWithRetry(limit: number, signal?: AbortSignal): Promise<TokenPair> {',
      '    let attempt = 0;',
      '    while (true) {',
      '      try {',
      '        const next = await this.store.exchangeRefreshToken({ signal });',
      '        this.store.write(next);',
      '        return next;',
      '      } catch (err) {',
      '        attempt += 1;',
      '        if (attempt >= limit || signal?.aborted) throw err;',
      '        await this.backoff.wait(attempt, signal);',
      '      }',
      '    }',
      '  }',
      '}',
    ],
    'retry-policy.ts': [
      'export interface BackoffConfig {',
      '  baseMs: number;',
      '  maxMs: number;',
      '  jitterRatio?: number;',
      '}',
      '',
      'export class ExponentialBackoff {',
      '  private readonly jitter: number;',
      '',
      '  constructor(private readonly config: BackoffConfig) {',
      '    this.jitter = config.jitterRatio ?? 0.2;',
      '  }',
      '',
      '  computeDelay(attempt: number): number {',
      '    const raw = Math.min(this.config.maxMs, this.config.baseMs * 2 ** Math.max(0, attempt - 1));',
      '    const spread = raw * this.jitter;',
      '    return Math.round(raw + (Math.random() * 2 - 1) * spread);',
      '  }',
      '',
      '  wait(attempt: number, signal?: AbortSignal): Promise<void> {',
      '    const ms = this.computeDelay(attempt);',
      '    return new Promise((resolve, reject) => {',
      '      const timer = setTimeout(resolve, ms);',
      '      signal?.addEventListener(',
      "        'abort',",
      '        () => {',
      '          clearTimeout(timer);',
      '          reject(signal.reason);',
      '        },',
      '        { once: true }',
      '      );',
      '    });',
      '  }',
      '}',
    ],
    'session-store.ts': [
      'export interface TokenPair {',
      '  accessToken: string;',
      '  refreshToken: string;',
      '  expiresAt: number;',
      '  scope: readonly string[];',
      '}',
      '',
      'export interface SessionStore {',
      '  read(): TokenPair | null;',
      '  write(pair: TokenPair): void;',
      '  clear(): void;',
      '  exchangeRefreshToken(init?: { signal?: AbortSignal }): Promise<TokenPair>;',
      '}',
    ],
  };

  let activeFile = 'token-refresh.ts';
  let host = null;
  let shadow = null;
  let rafId = 0;
  let lastDrawTs = 0;
  let lastVideo = null;
  let originalTitle = null;
  let originalFavicons = null;
  let titleObserver = null;
  let wheelLockUntil = 0;
  let dragState = null;
  let resizeState = null;
  let dispatchingSynthetic = false;
  let switchedToRecommend = false;

  function saveConfig(patch) {
    config = normalizeConfig({ ...config, ...patch });
    persistConfig(config);
    render();
  }

  function escapeHtml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function highlightTs(line) {
    const escaped = escapeHtml(line);
    if (!escaped) return '&nbsp;';
    // Single-pass tokenizer prevents later rules from mutating inserted <span class="..."> tags.
    const tokenRe =
      /('[^']*')|\b(import|from|export|interface|const|let|class|private|readonly|async|await|return|if|try|catch|throw|while|true|new|null|void)\b|\b(Promise|TokenPair|SessionStore|RefreshOptions|AbortSignal|ExponentialBackoff|BackoffConfig|number|string|boolean)\b|\b(\d+(?:\.\d+)?)\b/g;
    return escaped.replace(tokenRe, (m, str, kw, type, num) => {
      if (str) return `<span class="tok-str">${str}</span>`;
      if (kw) return `<span class="tok-kw">${kw}</span>`;
      if (type) return `<span class="tok-type">${type}</span>`;
      if (num) return `<span class="tok-num">${num}</span>`;
      return m;
    });
  }

  function hasRecommendFeed() {
    return Boolean(
      document.querySelector('[data-e2e="feed-active-video"], #slidelist, [data-e2e="feed-video"]')
    );
  }

  function ensureRecommendFeed() {
    if (switchedToRecommend) return;
    if (!isJingxuanUrl(location.href)) return;
    // Already in recommend vertical feed on root URL.
    if (location.pathname === '/' && hasRecommendFeed()) return;

    switchedToRecommend = true;
    const navLink =
      document.querySelector('a[href*="recommend=1"]') ||
      Array.from(document.querySelectorAll('a, [role="tab"], [data-e2e*="nav"]')).find(
        (el) => el.textContent?.trim() === '推荐'
      );
    if (navLink) {
      navLink.click();
      return;
    }
    location.replace('https://www.douyin.com/?recommend=1');
  }

  function getRecommendVideos() {
    // Never pull videos from 精选 (/jingxuan) pages.
    if (location.pathname.startsWith('/jingxuan')) return [];

    // Prefer videos inside Douyin's Recommend vertical feed containers.
    const activeFeedVideos = Array.from(
      document.querySelectorAll(
        '[data-e2e="feed-active-video"] video, #slidelist video, [data-e2e="feed-video"] video, .swiper-slide-active video'
      )
    );
    if (activeFeedVideos.length > 0) return activeFeedVideos;

    // Fallback: exclude obvious 精选 / discover card containers.
    return Array.from(document.querySelectorAll('video')).filter(
      (v) => !v.closest('[data-e2e*="jingxuan"], [class*="jingxuan"], [data-e2e*="discover"]')
    );
  }

  function getActiveVideo() {
    const videos = getRecommendVideos();
    const playing = videos.find((v) => !v.paused && v.readyState >= 2 && v.videoWidth > 0);
    if (playing) {
      lastVideo = playing;
      return playing;
    }
    const centerY = window.innerHeight / 2;
    let best = null;
    let bestDist = Infinity;
    for (const v of videos) {
      if (v.videoWidth === 0) continue;
      const rect = v.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      if (rect.bottom < 0 || rect.top > window.innerHeight) continue;
      const dist = Math.abs(rect.top + rect.height / 2 - centerY);
      if (dist < bestDist) {
        bestDist = dist;
        best = v;
      }
    }
    if (best) {
      lastVideo = best;
      return best;
    }
    if (lastVideo && lastVideo.isConnected && lastVideo.videoWidth > 0 && videos.includes(lastVideo)) {
      return lastVideo;
    }
    return null;
  }

  function pauseAndMuteAll() {
    for (const v of document.querySelectorAll('video')) {
      try {
        v.muted = true;
        if (!v.paused) v.pause();
      } catch (_) {}
    }
  }

  function togglePlay() {
    const v = getActiveVideo();
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
    } else {
      v.pause();
    }
    updateStatusBadge();
  }

  function toggleMute() {
    const videos = Array.from(document.querySelectorAll('video'));
    const v = getActiveVideo();
    const nextMuted = v ? !v.muted : true;
    for (const item of videos) {
      item.muted = nextMuted;
    }
    updateStatusBadge();
  }

  function findSwitchButton(direction) {
    const selectors =
      direction === 'next'
        ? [
            '.xgplayer-playswitch-next',
            '[data-e2e="video-switch-next-arrow"]',
            '[data-e2e="video-switch-next"]',
          ]
        : [
            '.xgplayer-playswitch-prev',
            '[data-e2e="video-switch-prev-arrow"]',
            '[data-e2e="video-switch-prev"]',
          ];
    const centerY = window.innerHeight / 2;
    let best = null;
    let bestDist = Infinity;
    for (const sel of selectors) {
      for (const el of document.querySelectorAll(sel)) {
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        const style = getComputedStyle(el);
        if (style.visibility === 'hidden' || style.display === 'none' || style.pointerEvents === 'none') {
          continue;
        }
        const dist = Math.abs(rect.top + rect.height / 2 - centerY);
        if (dist < bestDist) {
          bestDist = dist;
          best = el;
        }
      }
      if (best) return best;
    }
    return null;
  }

  function switchVideo(direction) {
    lastVideo = null;
    const btn = findSwitchButton(direction);
    if (btn) {
      btn.click();
      return;
    }
    // Fallback when switch arrow buttons are absent: dispatch wheel on active player + keydown.
    const active = getActiveVideo();
    const wheelTarget = active?.parentElement || document.body || document;
    wheelTarget.dispatchEvent(
      new WheelEvent('wheel', {
        deltaY: direction === 'next' ? 120 : -120,
        deltaMode: 0,
        bubbles: true,
        cancelable: true,
      })
    );
    const key = direction === 'next' ? 'ArrowDown' : 'ArrowUp';
    const keyCode = direction === 'next' ? 40 : 38;
    const ev = new KeyboardEvent('keydown', {
      key,
      code: key,
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(ev, 'keyCode', { value: keyCode });
    Object.defineProperty(ev, 'which', { value: keyCode });
    dispatchingSynthetic = true;
    try {
      (document.body || document).dispatchEvent(ev);
    } finally {
      dispatchingSynthetic = false;
    }
  }

  function applyPageSpoof() {
    const theme = THEMES[config.theme] || THEMES.vscode;
    if (originalTitle === null) {
      originalTitle = document.title;
    }
    if (originalFavicons === null) {
      const links = Array.from(document.querySelectorAll('link[rel*="icon"]'));
      originalFavicons = links.map((l) => ({ rel: l.rel, href: l.href }));
      links.forEach((l) => l.remove());
    }
    if (document.title !== theme.title) {
      document.title = theme.title;
    }
    let spoofIcon = document.querySelector('link[data-moyu-icon="1"]');
    if (!spoofIcon) {
      spoofIcon = document.createElement('link');
      spoofIcon.rel = 'icon';
      spoofIcon.dataset.moyuIcon = '1';
      (document.head || document.documentElement)?.appendChild(spoofIcon);
    }
    if (spoofIcon.href !== theme.favicon) {
      spoofIcon.href = theme.favicon;
    }
    if (!titleObserver) {
      const titleEl = document.querySelector('title');
      if (titleEl) {
        titleObserver = new MutationObserver(() => {
          if (config.enabled || config.bossMode) {
            const target = (THEMES[config.theme] || THEMES.vscode).title;
            if (document.title !== target) document.title = target;
          }
        });
        titleObserver.observe(titleEl, { childList: true, characterData: true, subtree: true });
      }
    }
  }

  function restorePageSpoof() {
    if (titleObserver) {
      titleObserver.disconnect();
      titleObserver = null;
    }
    if (originalTitle !== null) {
      document.title = originalTitle;
      originalTitle = null;
    }
    document.querySelectorAll('link[data-moyu-icon="1"]').forEach((l) => l.remove());
    if (originalFavicons !== null) {
      for (const item of originalFavicons) {
        const link = document.createElement('link');
        link.rel = item.rel;
        link.href = item.href;
        document.head.appendChild(link);
      }
      originalFavicons = null;
    }
  }

  function ensureShell() {
    if (host) return;
    host = document.createElement('div');
    host.id = 'moyu-ide-host';
    host.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:none;';
    shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        .shell {
          width: 100vw; height: 100vh; display: flex; flex-direction: column;
          font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif;
          user-select: none; overflow: hidden;
        }
        /* VS Code Theme */
        .theme-vscode { background: #1e1e1e; color: #cccccc; }
        .vsc-titlebar {
          height: 30px; background: #323233; display: flex; align-items: center;
          justify-content: center; font-size: 12px; color: #b8b8b8; border-bottom: 1px solid #252526;
        }
        .vsc-body { flex: 1; display: flex; min-height: 0; }
        .vsc-activity {
          width: 44px; background: #333333; display: flex; flex-direction: column;
          align-items: center; padding-top: 10px; gap: 16px; color: #858585; font-size: 16px;
        }
        .vsc-activity .active { color: #ffffff; border-left: 2px solid #fff; width: 100%; text-align: center; }
        .vsc-sidebar {
          width: 220px; background: #252526; border-right: 1px solid #1e1e1e;
          padding: 10px 0; font-size: 12px;
        }
        .vsc-sidebar-hdr { padding: 0 14px 8px; font-size: 11px; letter-spacing: .5px; color: #bbbbbb; }
        .vsc-file {
          padding: 5px 18px; cursor: pointer; color: #cccccc; display: flex; align-items: center; gap: 6px;
        }
        .vsc-file:hover { background: #2a2d2e; }
        .vsc-file.active { background: #37373d; color: #fff; }
        .vsc-main { flex: 1; display: flex; flex-direction: column; min-width: 0; }
        .vsc-tabs {
          height: 34px; background: #252526; display: flex; border-bottom: 1px solid #1e1e1e;
        }
        .vsc-tab {
          padding: 0 14px; display: flex; align-items: center; font-size: 12px;
          background: #2d2d2d; color: #969696; border-right: 1px solid #1e1e1e; cursor: pointer;
        }
        .vsc-tab.active { background: #1e1e1e; color: #ffffff; border-top: 1px solid #007acc; }
        .vsc-editor {
          flex: 1; overflow: auto; padding: 0 0 14px;
          font-family: "SF Mono", Menlo, Monaco, Consolas, monospace; font-size: 13px; line-height: 1.6;
        }
        .vsc-pinned-keys {
          position: sticky; top: 0; z-index: 2; background: #1e1e1e;
          padding: 10px 16px 8px; border-bottom: 1px solid #2b2b2b; color: #6a9955;
        }
        .vsc-pinned-keys .code-line { padding: 0; }
        .vsc-pinned-keys .code-line:hover { background: transparent; }
        .vsc-pinned-keys .code { color: #6a9955; }
        .code-line { display: flex; padding: 0 16px; }
        .code-line:hover { background: #282828; }
        .ln { width: 42px; text-align: right; padding-right: 16px; color: #6e7681; flex-shrink: 0; }
        .code { white-space: pre; color: #d4d4d4; }
        .tok-kw { color: #569cd6; }
        .tok-type { color: #4ec9b0; }
        .tok-str { color: #ce9178; }
        .tok-num { color: #b5cea8; }
        .vsc-terminal {
          height: 155px; background: #1e1e1e; border-top: 1px solid #3c3c3c;
          padding: 8px 14px; font-family: "SF Mono", Menlo, monospace; font-size: 12px; color: #cccccc;
        }
        .vsc-term-tabs { display: flex; gap: 16px; font-size: 11px; color: #888; margin-bottom: 8px; }
        .vsc-term-tabs .active { color: #fff; border-bottom: 1px solid #007acc; padding-bottom: 3px; }
        .term-pass { color: #4ec9b0; }
        .term-dim { color: #808080; }
        .vsc-status {
          height: 22px; background: #007acc; color: #fff; font-size: 11px;
          display: flex; align-items: center; justify-content: space-between; padding: 0 10px;
        }
        .vsc-status-grp { display: flex; gap: 12px; align-items: center; }

        /* Doc Theme */
        .theme-doc { background: #f7f8fa; color: #1f2329; }
        .doc-topbar {
          height: 46px; background: #ffffff; border-bottom: 1px solid #e5e6eb;
          display: flex; align-items: center; justify-content: space-between; padding: 0 20px; font-size: 13px;
        }
        .doc-body { flex: 1; display: flex; min-height: 0; }
        .doc-nav {
          width: 220px; background: #ffffff; border-right: 1px solid #e5e6eb;
          padding: 16px; font-size: 13px; color: #4e5969; line-height: 2.1;
        }
        .doc-nav-item.active { color: #165dff; font-weight: 500; }
        .doc-content { flex: 1; overflow: auto; padding: 36px 56px; max-width: 860px; }
        .doc-content h1 { font-size: 24px; margin-bottom: 12px; }
        .doc-meta { font-size: 12px; color: #86909c; margin-bottom: 24px; }
        .doc-content h2 { font-size: 16px; margin: 22px 0 10px; color: #1d2129; }
        .doc-content p, .doc-content li { font-size: 14px; line-height: 1.8; color: #4e5969; }
        .doc-content ul { padding-left: 20px; }
        .doc-table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 13px; }
        .doc-table th, .doc-table td { border: 1px solid #e5e6eb; padding: 8px 12px; text-align: left; }
        .doc-table th { background: #f2f3f5; font-weight: 500; }

        /* Stealth Video Window: fixed size, pinned above status bar, user-resizable */
        .pip-box {
          position: fixed; right: 16px; bottom: 22px; z-index: 10; border-radius: 6px 6px 0 0; overflow: hidden;
          background: #141414; border: 1px solid rgba(255,255,255,0.12); border-bottom: none;
          box-shadow: 0 -4px 20px rgba(0,0,0,0.35);
          transition: opacity 0.18s ease, filter 0.18s ease;
          display: flex; flex-direction: column;
        }
        .pip-box.hidden { display: none !important; }
        .pip-resize-nw {
          position: absolute; left: 0; top: 0; width: 14px; height: 14px; z-index: 5; cursor: nwse-resize;
        }
        .pip-resize-nw::after {
          content: ""; position: absolute; left: 3px; top: 3px; width: 6px; height: 6px;
          border-left: 2px solid rgba(255,255,255,0.45); border-top: 2px solid rgba(255,255,255,0.45);
          border-radius: 1px 0 0 0; opacity: 0.55;
        }
        .pip-box:hover .pip-resize-nw::after { opacity: 1; }
        .pip-resize-n {
          position: absolute; left: 14px; right: 0; top: 0; height: 5px; z-index: 4; cursor: ns-resize;
        }
        .pip-resize-w {
          position: absolute; left: 0; top: 14px; bottom: 0; width: 5px; z-index: 4; cursor: ew-resize;
        }
        .pip-header {
          height: 22px; background: #252526; color: #8a8a8a; font-size: 10px;
          display: flex; align-items: center; justify-content: space-between;
          padding: 0 8px 0 16px; cursor: ew-resize; font-family: "SF Mono", Menlo, monospace;
        }
        .pip-canvas-wrap { position: relative; background: #000; cursor: pointer; line-height: 0; }
        canvas { display: block; }
        .pip-controls {
          position: absolute; left: 0; right: 0; bottom: 0; padding: 6px 8px;
          background: linear-gradient(transparent, rgba(0,0,0,0.75));
          display: flex; justify-content: space-between; align-items: center;
          opacity: 0; transition: opacity 0.15s ease;
        }
        .pip-box:hover .pip-controls { opacity: 1; }
        .pip-btn {
          background: rgba(255,255,255,0.14); border: none; color: #fff;
          font-size: 11px; padding: 2px 7px; border-radius: 4px; cursor: pointer;
        }
        .pip-btn:hover { background: rgba(255,255,255,0.28); }
      </style>
      <div id="moyu-shell" class="shell"></div>
      <div id="moyu-pip" class="pip-box hidden">
        <div class="pip-resize-nw" data-resize="nw" title="拖拽缩放窗口"></div>
        <div class="pip-resize-n" data-resize="n" title="拖拽调整高度"></div>
        <div class="pip-resize-w" data-resize="w" title="拖拽调整宽度"></div>
        <div id="moyu-pip-hdr" class="pip-header">
          <span id="moyu-pip-title">PREVIEW · localhost:5173</span>
          <span id="moyu-pip-meta">38% · MUTE</span>
        </div>
        <div id="moyu-pip-wrap" class="pip-canvas-wrap">
          <canvas id="moyu-canvas" width="270" height="480"></canvas>
          <div class="pip-controls">
            <div>
              <button class="pip-btn" data-act="prev" title="上一个 (↑)">↑</button>
              <button class="pip-btn" data-act="play" title="播放/暂停 (Space)">⏯</button>
              <button class="pip-btn" data-act="next" title="下一个 (↓)">↓</button>
            </div>
            <div>
              <button class="pip-btn" data-act="mute" title="静音 (M)">🔇</button>
              <button class="pip-btn" data-act="boss" title="老板键 (Esc)">隐藏</button>
            </div>
          </div>
        </div>
      </div>
    `;
    document.documentElement.appendChild(host);
    bindShellEvents();
  }

  function renderThemeBody() {
    const shell = shadow.getElementById('moyu-shell');
    if (config.theme === 'doc') {
      shell.className = 'shell theme-doc';
      shell.innerHTML = `
        <div class="doc-topbar">
          <div><strong>架构空间</strong> / 权限中心 / RFC-108</div>
          <div style="color:#86909c;font-size:12px;">已保存 · 2 分钟前</div>
        </div>
        <div class="doc-body">
          <div class="doc-nav">
            <div class="doc-nav-item active">1. 背景与目标</div>
            <div class="doc-nav-item">2. Token 刷新并发控制</div>
            <div class="doc-nav-item">3. 灰度发布与回滚</div>
            <div class="doc-nav-item">4. 监控与告警指标</div>
          </div>
          <div class="doc-content">
            <h1>Q4 权限中心重构技术方案 (RFC-108)</h1>
            <div class="doc-meta">负责人：基础架构组 · 状态：评审中 · 更新时间：今天 10:42</div>
            <h2>1. 背景与目标</h2>
            <p>当前网关在弱网重试与多标签页并发请求场景下，容易触发同一用户的重复刷新调用，造成上游认证服务毛刺。本方案引入单飞（Single-Flight）协调器与指数退避策略，将冗余刷新请求降低 90% 以上。</p>
            <h2>2. 关键改造点</h2>
            <ul>
              <li>客户端统一收口至 <code>TokenRefreshCoordinator</code>，过期前 120s 提前静默续期。</li>
              <li>同一周期内并发请求共享同一个刷新 Promise，避免重复换票。</li>
              <li>引入带 20% 抖动的指数退避（250ms ~ 4000ms），支持 <code>AbortSignal</code> 取消。</li>
            </ul>
            <h2>3. 里程碑排期</h2>
            <table class="doc-table">
              <thead><tr><th>阶段</th><th>范围</th><th>验收标准</th><th>状态</th></tr></thead>
              <tbody>
                <tr><td>M1</td><td>核心 SDK 改造与单测</td><td>并发续期单测覆盖率 ≥ 95%</td><td>进行中</td></tr>
                <tr><td>M2</td><td>灰度 5% 流量验证</td><td>401 误报率 &lt; 0.01%</td><td>待开始</td></tr>
                <tr><td>M3</td><td>全量发布与旧逻辑下线</td><td>P99 延迟下降 15%</td><td>待开始</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      `;
      return;
    }

    const lines = CODE_FILES[activeFile] || CODE_FILES['token-refresh.ts'];
    const filesHtml = Object.keys(CODE_FILES)
      .map(
        (name) =>
          `<div class="vsc-file ${name === activeFile ? 'active' : ''}" data-file="${name}">TS ${name}</div>`
      )
      .join('');
    const tabsHtml = Object.keys(CODE_FILES)
      .map(
        (name) =>
          `<div class="vsc-tab ${name === activeFile ? 'active' : ''}" data-file="${name}">${name}</div>`
      )
      .join('');
    const codeHtml = lines
      .map(
        (line, idx) =>
          `<div class="code-line"><span class="ln">${idx + 1}</span><span class="code">${highlightTs(line)}</span></div>`
      )
      .join('');

    shell.className = 'shell theme-vscode';
    shell.innerHTML = `
      <div class="vsc-titlebar">${activeFile} — auth-service — Visual Studio Code</div>
      <div class="vsc-body">
        <div class="vsc-activity">
          <div class="active">❐</div>
          <div>⌕</div>
          <div>⎇</div>
          <div>▷</div>
        </div>
        <div class="vsc-sidebar">
          <div class="vsc-sidebar-hdr">EXPLORER · AUTH-SERVICE</div>
          ${filesHtml}
        </div>
        <div class="vsc-main">
          <div class="vsc-tabs">${tabsHtml}</div>
          <div class="vsc-editor">
            <div class="vsc-pinned-keys">
              <div class="code-line"><span class="ln">*</span><span class="code">// @keybindings  Ctrl+\\ 开关伪装 · Esc 老板键</span></div>
              <div class="code-line"><span class="ln">*</span><span class="code">// @controls     ↑ 上一个 · ↓ 下一个 · Space 暂停 · M 静音 · [ ] 透明度 · G 灰度</span></div>
            </div>
            ${codeHtml}
          </div>
          <div class="vsc-terminal">
            <div class="vsc-term-tabs">
              <span>PROBLEMS</span><span>OUTPUT</span><span class="active">TERMINAL</span>
            </div>
            <div><span class="term-pass">PASS</span> tests/token-refresh.spec.ts (0.42s)</div>
            <div><span class="term-pass">PASS</span> tests/retry-policy.spec.ts (0.18s)</div>
            <div class="term-dim">Test Suites: 2 passed, 2 total · Watching for file changes...</div>
          </div>
        </div>
      </div>
      <div class="vsc-status">
        <div class="vsc-status-grp"><span>⎇ feat/token-singleflight</span><span>⊗ 0  ⚠ 0</span></div>
        <div class="vsc-status-grp"><span>Ln 24, Col 19</span><span>UTF-8</span><span>TypeScript 5.6</span></div>
      </div>
    `;
  }

  function updateStatusBadge() {
    if (!shadow) return;
    const meta = shadow.getElementById('moyu-pip-meta');
    const muteBtn = shadow.querySelector('[data-act="mute"]');
    const v = getActiveVideo();
    const muted = v ? v.muted : false;
    const paused = v ? v.paused : false;
    if (meta) {
      meta.textContent = `${Math.round(config.opacity * 100)}%${paused ? ' · PAUSE' : ''}${muted ? ' · MUTE' : ''}`;
    }
    if (muteBtn) {
      muteBtn.textContent = muted ? '🔇' : '🔊';
    }
  }

  function getBottomOffset() {
    // Sit cleanly above the 22px VS Code blue status bar; flush to bottom in Doc theme.
    return config.theme === 'vscode' ? 22 : 0;
  }

  function getBoxSize() {
    const preset = SIZES[config.size] || SIZES.md;
    const baseW = config.customWidth || preset.w;
    const baseH = config.customHeight || preset.h;
    const maxW = Math.max(160, window.innerWidth - 32);
    const maxH = Math.max(180, window.innerHeight - getBottomOffset() - 48);
    return clampBox(baseW, baseH, maxW, maxH);
  }

  function getCanvasMetrics() {
    const { w, h } = getBoxSize();
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    return { w, h, pw: Math.round(w * dpr), ph: Math.round(h * dpr) };
  }

  function applyPipStyle() {
    if (!shadow) return;
    const pip = shadow.getElementById('moyu-pip');
    const canvas = shadow.getElementById('moyu-canvas');
    const title = shadow.getElementById('moyu-pip-title');
    const { w, h, pw, ph } = getCanvasMetrics();
    const showPip = config.enabled && !config.bossMode;

    pip.classList.toggle('hidden', !showPip);
    pip.style.bottom = `${getBottomOffset()}px`;
    pip.style.width = `${w}px`;
    if (canvas) {
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
    }
    pip.style.opacity = String(config.opacity);
    pip.style.filter = config.grayscale ? 'grayscale(100%) contrast(0.86)' : 'none';
    title.textContent = config.theme === 'doc' ? '架构图预览 · RFC-108' : 'PREVIEW · localhost:5173';
    updateStatusBadge();
  }

  function startCanvasLoop() {
    if (rafId) return;
    const draw = (ts) => {
      if (!config.enabled || config.bossMode) {
        rafId = 0;
        return;
      }
      // ~30fps throttle keeps CPU/fan quiet while staying smooth for short video.
      if (ts - lastDrawTs >= 33) {
        lastDrawTs = ts;
        const canvas = shadow?.getElementById('moyu-canvas');
        const v = getActiveVideo();
        if (canvas && v && v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0) {
          const { pw, ph } = getCanvasMetrics();
          if (canvas.width !== pw || canvas.height !== ph) {
            canvas.width = pw;
            canvas.height = ph;
          }
          const ctx = canvas.getContext('2d');
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.fillStyle = '#000';
          ctx.fillRect(0, 0, pw, ph);
          const { dx, dy, dw, dh } = fitContain(v.videoWidth, v.videoHeight, pw, ph);
          try {
            ctx.drawImage(v, dx, dy, dw, dh);
          } catch (_) {
            // shortcut: cross-origin protected stream cannot be mirrored onto canvas; upgrade to CSS windowing if Douyin enables EME DRM.
          }
        }
      }
      rafId = requestAnimationFrame(draw);
    };
    rafId = requestAnimationFrame(draw);
  }

  function stopCanvasLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function render() {
    const active = config.enabled || config.bossMode;
    if (!active) {
      stopCanvasLoop();
      if (host) host.style.display = 'none';
      removeBootVeil();
      restorePageSpoof();
      return;
    }
    if (document.readyState === 'loading') {
      showBootVeil();
      return;
    }
    ensureShell();
    host.style.display = 'block';
    removeBootVeil();
    applyPageSpoof();
    renderThemeBody();
    applyPipStyle();
    if (config.enabled && !config.bossMode) {
      ensureRecommendFeed();
      startCanvasLoop();
    } else {
      stopCanvasLoop();
    }
  }

  function bindShellEvents() {
    const shell = shadow.getElementById('moyu-shell');
    shell.addEventListener('click', (e) => {
      const target = e.target.closest('[data-file]');
      if (target && CODE_FILES[target.dataset.file]) {
        activeFile = target.dataset.file;
        renderThemeBody();
      }
    });

    const pip = shadow.getElementById('moyu-pip');
    const hdr = shadow.getElementById('moyu-pip-hdr');
    const wrap = shadow.getElementById('moyu-pip-wrap');

    wrap.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn) {
        togglePlay();
        return;
      }
      e.stopPropagation();
      const act = btn.dataset.act;
      if (act === 'prev') switchVideo('prev');
      else if (act === 'next') switchVideo('next');
      else if (act === 'play') togglePlay();
      else if (act === 'mute') toggleMute();
      else if (act === 'boss') triggerBossToggle();
    });

    wrap.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const now = Date.now();
        if (now < wheelLockUntil) return;
        wheelLockUntil = now + 260;
        switchVideo(e.deltaY > 0 ? 'next' : 'prev');
      },
      { passive: false }
    );

    hdr.addEventListener('mousedown', (e) => {
      const rect = pip.getBoundingClientRect();
      dragState = { dx: e.clientX - rect.left };
      pip.style.right = 'auto';
      pip.style.bottom = `${getBottomOffset()}px`;
      pip.style.left = `${rect.left}px`;
    });

    pip.querySelectorAll('[data-resize]').forEach((handle) => {
      handle.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const rect = pip.getBoundingClientRect();
        const box = getBoxSize();
        // Anchor right edge so dragging left edge expands/shrinks cleanly without shifting right side.
        pip.style.left = 'auto';
        pip.style.right = `${Math.max(0, Math.round(window.innerWidth - rect.right))}px`;
        pip.style.bottom = `${getBottomOffset()}px`;
        resizeState = {
          mode: handle.dataset.resize,
          startX: e.clientX,
          startY: e.clientY,
          startW: box.w,
          startH: box.h,
        };
      });
    });

    window.addEventListener('mousemove', (e) => {
      if (resizeState) {
        const dx = resizeState.startX - e.clientX;
        const dy = resizeState.startY - e.clientY;
        const nextW = resizeState.mode === 'n' ? resizeState.startW : resizeState.startW + dx;
        const nextH = resizeState.mode === 'w' ? resizeState.startH : resizeState.startH + dy;
        const maxW = Math.max(160, window.innerWidth - 32);
        const maxH = Math.max(180, window.innerHeight - getBottomOffset() - 48);
        const clamped = clampBox(nextW, nextH, maxW, maxH);
        config = normalizeConfig({ ...config, customWidth: clamped.w, customHeight: clamped.h });
        applyPipStyle();
        return;
      }
      if (!dragState) return;
      const maxX = Math.max(0, window.innerWidth - pip.offsetWidth);
      pip.style.left = `${Math.min(maxX, Math.max(0, e.clientX - dragState.dx))}px`;
    });

    window.addEventListener('mouseup', () => {
      if (resizeState) {
        resizeState = null;
        saveConfig({ customWidth: config.customWidth, customHeight: config.customHeight });
      }
      dragState = null;
    });

    window.addEventListener('resize', () => {
      if (config.enabled && !config.bossMode) applyPipStyle();
    });
  }

  function triggerBossToggle() {
    if (!config.bossMode) {
      pauseAndMuteAll();
      saveConfig({ bossMode: true });
    } else {
      saveConfig({ bossMode: false });
    }
  }

  window.addEventListener(
    'keydown',
    (e) => {
      if (dispatchingSynthetic) return;
      const action = resolveShortcut(
        {
          key: e.key,
          code: e.code,
          altKey: e.altKey,
          ctrlKey: e.ctrlKey,
          metaKey: e.metaKey,
          shiftKey: e.shiftKey,
          targetTag: e.target?.tagName,
          isContentEditable: e.target?.isContentEditable,
        },
        config
      );
      if (!action) return;

      if (action === 'toggle-boss') {
        e.preventDefault();
        e.stopPropagation();
        triggerBossToggle();
      } else if (action === 'toggle-enabled') {
        e.preventDefault();
        e.stopPropagation();
        saveConfig({ enabled: !config.enabled, bossMode: false });
      } else if (action === 'next-video') {
        e.preventDefault();
        e.stopPropagation();
        switchVideo('next');
      } else if (action === 'prev-video') {
        e.preventDefault();
        e.stopPropagation();
        switchVideo('prev');
      } else if (action === 'toggle-play') {
        e.preventDefault();
        e.stopPropagation();
        togglePlay();
      } else if (action === 'toggle-mute') {
        e.preventDefault();
        toggleMute();
      } else if (action === 'opacity-down') {
        e.preventDefault();
        saveConfig({ opacity: clampOpacity(config.opacity - 0.1) });
      } else if (action === 'opacity-up') {
        e.preventDefault();
        saveConfig({ opacity: clampOpacity(config.opacity + 0.1) });
      } else if (action === 'toggle-grayscale') {
        e.preventDefault();
        saveConfig({ grayscale: !config.grayscale });
      }
    },
    true
  );

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => render(), { once: true });
  } else {
    render();
  }

  window.addEventListener('storage', (e) => {
    if (e.key !== STORAGE_KEY) return;
    const next = loadStoredConfig();
    if (next.bossMode && !config.bossMode) pauseAndMuteAll();
    config = next;
    render();
  });

  if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'moyu:get-config') {
        sendResponse({ config });
      } else if (msg.type === 'moyu:set-config') {
        const next = normalizeConfig({ ...config, ...(msg.patch || {}) });
        if (next.bossMode && !config.bossMode) pauseAndMuteAll();
        config = next;
        persistConfig(config);
        render();
        sendResponse({ config });
      }
    });
  }
})();
