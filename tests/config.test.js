const assert = require('node:assert/strict');
const test = require('node:test');
const {
  DEFAULT_CONFIG,
  clampOpacity,
  clampBox,
  normalizeConfig,
  resolveShortcut,
  isJingxuanUrl,
  fitContain,
} = require('../shared/config.js');

test('clampOpacity enforces [0.1, 1.0] and handles invalid input', () => {
  assert.equal(clampOpacity(0.01), 0.1);
  assert.equal(clampOpacity(1.5), 1);
  assert.equal(clampOpacity(0.456), 0.46);
  assert.equal(clampOpacity('bad'), DEFAULT_CONFIG.opacity);
});

test('normalizeConfig falls back on invalid theme/size', () => {
  const cfg = normalizeConfig({ theme: 'excel', size: 'xxl', opacity: 0.25, enabled: true });
  assert.equal(cfg.theme, 'vscode');
  assert.equal(cfg.size, 'md');
  assert.equal(cfg.opacity, 0.25);
  assert.equal(cfg.enabled, true);
});

test('resolveShortcut prioritizes boss key and mode toggle even in inputs', () => {
  const state = { enabled: false, bossMode: false };
  assert.equal(resolveShortcut({ key: 'Escape', targetTag: 'INPUT' }, state), 'toggle-boss');
  assert.equal(
    resolveShortcut({ key: 'B', code: 'KeyB', ctrlKey: true, shiftKey: true, targetTag: 'TEXTAREA' }, state),
    null
  );
  assert.equal(
    resolveShortcut({ key: '\\', code: 'Backslash', ctrlKey: true, targetTag: 'INPUT' }, state),
    'toggle-enabled'
  );
  assert.equal(resolveShortcut({ key: 's', altKey: true }, state), null);
});

test('resolveShortcut enables single-key playback controls only when active and not in bossMode', () => {
  const active = { enabled: true, bossMode: false };
  assert.equal(resolveShortcut({ key: 'ArrowDown' }, active), 'next-video');
  assert.equal(resolveShortcut({ key: 'ArrowUp' }, active), 'prev-video');
  assert.equal(resolveShortcut({ key: 'j' }, active), null);
  assert.equal(resolveShortcut({ key: 'k' }, active), null);
  assert.equal(resolveShortcut({ key: ' ' }, active), 'toggle-play');
  assert.equal(resolveShortcut({ key: 'm' }, active), 'toggle-mute');
  assert.equal(resolveShortcut({ key: '[' }, active), 'opacity-down');
  assert.equal(resolveShortcut({ key: ']' }, active), 'opacity-up');
  assert.equal(resolveShortcut({ key: 'g' }, active), 'toggle-grayscale');

  assert.equal(resolveShortcut({ key: 'ArrowDown' }, { enabled: true, bossMode: true }), null);
  assert.equal(resolveShortcut({ key: 'ArrowDown', targetTag: 'INPUT' }, active), null);
});

test('isJingxuanUrl detects 精选 and default root, excludes recommend=1', () => {
  assert.equal(isJingxuanUrl('https://www.douyin.com/jingxuan'), true);
  assert.equal(isJingxuanUrl('https://www.douyin.com/jingxuan/hot'), true);
  assert.equal(isJingxuanUrl('https://www.douyin.com/'), true);
  assert.equal(isJingxuanUrl('https://www.douyin.com/?recommend=1'), false);
  assert.equal(isJingxuanUrl('https://www.douyin.com/video/12345'), false);
});

test('fitContain scales vertical and horizontal videos inside fixed box without distortion', () => {
  // 16:9 landscape inside 280x420 -> fits width 280, height 158, vertically centered
  assert.deepEqual(fitContain(1920, 1080, 280, 420), { dx: 0, dy: 131, dw: 280, dh: 158 });
  // 9:16 portrait inside 280x420 -> fits height 420, width 236, horizontally centered
  assert.deepEqual(fitContain(1080, 1920, 280, 420), { dx: 22, dy: 0, dw: 236, dh: 420 });
  // Invalid dimensions
  assert.deepEqual(fitContain(0, 100, 280, 420), { dx: 0, dy: 0, dw: 0, dh: 0 });
});

test('clampBox enforces min/max bounds for custom resize', () => {
  assert.deepEqual(clampBox(80, 90, 600, 600), { w: 160, h: 180 });
  assert.deepEqual(clampBox(999, 999, 500, 480), { w: 500, h: 480 });
  assert.deepEqual(clampBox(340, 460, 600, 600), { w: 340, h: 460 });
});
