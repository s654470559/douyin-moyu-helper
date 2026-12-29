(function (root) {
    const DEFAULT_CONFIG = Object.freeze({
        enabled: false,
        bossMode: false,
        theme: 'vscode',
        opacity: 0.3,
        grayscale: true,
        size: 'md',
        customWidth: null,
        customHeight: null,
        hoverReveal: true,
        blurBoss: true,
    });

    const SIZES = Object.freeze({
        sm: Object.freeze({ w: 220, h: 320 }),
        md: Object.freeze({ w: 280, h: 420 }),
        lg: Object.freeze({ w: 360, h: 520 }),
    });

    const THEMES = Object.freeze({
        vscode: Object.freeze({
            label: 'VS Code 工作台',
            title: 'token-refresh.ts — auth-service — Visual Studio Code',
            favicon:
                'data:image/svg+xml,' +
                encodeURIComponent(
                    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1f2536"/><stop offset="100%" stop-color="#090b12"/></linearGradient><linearGradient id="a" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#818cf8"/></linearGradient></defs><rect x="1.5" y="1.5" width="29" height="29" rx="7" fill="url(#g)" stroke="#ffffff26"/><path d="M9 10.5L15.5 16L9 21.5" fill="none" stroke="url(#a)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><rect x="17" y="19.5" width="6.5" height="2.4" rx="1.2" fill="#cbd5e1"/></svg>'
                ),
        }),
        doc: Object.freeze({
            label: '技术需求文档',
            title: 'Q4 权限中心重构技术方案 (RFC-108)',
            favicon:
                'data:image/svg+xml,' +
                encodeURIComponent(
                    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#2f3437"/><path d="M9 10h14M9 16h14M9 22h9" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>'
                ),
        }),
    });

    function clampOpacity(val) {
        const n = Number(val);
        if (!Number.isFinite(n)) return DEFAULT_CONFIG.opacity;
        return Math.round(Math.min(1, Math.max(0.1, n)) * 100) / 100;
    }

    function clampBox(w, h, maxW = 720, maxH = 760) {
        const nw = Number(w);
        const nh = Number(h);
        return {
            w: Math.round(Math.min(Math.max(160, maxW), Math.max(160, Number.isFinite(nw) ? nw : SIZES.md.w))),
            h: Math.round(Math.min(Math.max(180, maxH), Math.max(180, Number.isFinite(nh) ? nh : SIZES.md.h))),
        };
    }

    function normalizeConfig(raw) {
        const src = raw && typeof raw === 'object' ? raw : {};
        const hasCustom = Number.isFinite(Number(src.customWidth)) && Number.isFinite(Number(src.customHeight)) && Number(src.customWidth) > 0 && Number(src.customHeight) > 0;
        const custom = hasCustom ? clampBox(src.customWidth, src.customHeight) : null;
        return {
            enabled: typeof src.enabled === 'boolean' ? src.enabled : DEFAULT_CONFIG.enabled,
            bossMode: typeof src.bossMode === 'boolean' ? src.bossMode : DEFAULT_CONFIG.bossMode,
            theme: Object.prototype.hasOwnProperty.call(THEMES, src.theme) ? src.theme : DEFAULT_CONFIG.theme,
            opacity: clampOpacity(src.opacity),
            grayscale: typeof src.grayscale === 'boolean' ? src.grayscale : DEFAULT_CONFIG.grayscale,
            size: Object.prototype.hasOwnProperty.call(SIZES, src.size) ? src.size : DEFAULT_CONFIG.size,
            customWidth: custom ? custom.w : null,
            customHeight: custom ? custom.h : null,
            hoverReveal: typeof src.hoverReveal === 'boolean' ? src.hoverReveal : DEFAULT_CONFIG.hoverReveal,
            blurBoss: typeof src.blurBoss === 'boolean' ? src.blurBoss : DEFAULT_CONFIG.blurBoss,
        };
    }

    function resolveShortcut(e, state) {
        const key = String(e.key || '');
        const code = String(e.code || '');
        const lower = key.toLowerCase();
        const tag = String(e.targetTag || '').toUpperCase();
        const editing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(e.isContentEditable);

        // Boss key & mode toggle always work, even when focus is inside an input.
        if (key === 'Escape') return 'toggle-boss';
        if (e.ctrlKey && !e.shiftKey && !e.altKey && !e.metaKey && (code === 'Backslash' || key === '\\')) {
            return 'toggle-enabled';
        }

        if (editing || !state.enabled || state.bossMode || e.ctrlKey || e.metaKey || e.altKey) {
            return null;
        }

        if (key === 'ArrowDown') return 'next-video';
        if (key === 'ArrowUp') return 'prev-video';
        if (key === ' ') return 'toggle-play';
        if (lower === 'm') return 'toggle-mute';
        if (key === '[') return 'opacity-down';
        if (key === ']') return 'opacity-up';
        if (lower === 'g') return 'toggle-grayscale';
        return null;
    }

    function isJingxuanUrl(urlStr) {
        try {
            const u = new URL(String(urlStr || ''));
            if (!u.hostname.endsWith('douyin.com')) return false;
            const p = u.pathname.replace(/\/+$/, '') || '/';
            if (p === '/jingxuan' || p.startsWith('/jingxuan/')) return true;
            if (p === '/' && u.searchParams.get('recommend') !== '1') return true;
            return false;
        } catch (_) {
            return false;
        }
    }

    function fitContain(srcW, srcH, boxW, boxH) {
        if (!(srcW > 0 && srcH > 0 && boxW > 0 && boxH > 0)) {
            return { dx: 0, dy: 0, dw: 0, dh: 0 };
        }
        const scale = Math.min(boxW / srcW, boxH / srcH);
        const dw = Math.round(srcW * scale);
        const dh = Math.round(srcH * scale);
        return {
            dx: Math.floor((boxW - dw) / 2),
            dy: Math.floor((boxH - dh) / 2),
            dw,
            dh,
        };
    }

    const api = {
        STORAGE_KEY: 'moyu_config_v1',
        DEFAULT_CONFIG,
        SIZES,
        THEMES,
        clampOpacity,
        clampBox,
        normalizeConfig,
        resolveShortcut,
        isJingxuanUrl,
        fitContain,
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    } else {
        root.MoyuConfig = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : window);
