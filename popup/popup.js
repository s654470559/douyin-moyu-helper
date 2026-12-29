(function () {
  const { STORAGE_KEY, normalizeConfig, clampOpacity } = globalThis.MoyuConfig;

  const btnEnabled = document.getElementById('btn-enabled');
  const btnBoss = document.getElementById('btn-boss');
  const opacityRange = document.getElementById('opacity-range');
  const opacityVal = document.getElementById('opacity-val');
  const chkGrayscale = document.getElementById('chk-grayscale');

  function readLocal() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return normalizeConfig(raw ? JSON.parse(raw) : null);
    } catch (_) {
      return normalizeConfig();
    }
  }

  function writeLocal(next) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch (_) {}
  }

  let config = readLocal();

  function sendToActiveTab(message, onReply) {
    if (typeof chrome === 'undefined' || !chrome.tabs?.query) return;
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tabId = tabs?.[0]?.id;
      if (!tabId) return;
      chrome.tabs.sendMessage(tabId, message, (res) => {
        if (chrome.runtime?.lastError || !res?.config) return;
        onReply?.(res.config);
      });
    });
  }

  function save(patch) {
    config = normalizeConfig({ ...config, ...patch });
    writeLocal(config);
    syncUI();
    sendToActiveTab({ type: 'moyu:set-config', patch }, (remoteCfg) => {
      config = normalizeConfig(remoteCfg);
      writeLocal(config);
      syncUI();
    });
  }

  function syncUI() {
    btnEnabled.textContent = config.enabled ? '退出隐身 (Ctrl+\\)' : '开启隐身 (Ctrl+\\)';
    btnEnabled.className = config.enabled ? 'primary' : '';
    btnBoss.textContent = config.bossMode ? '恢复视频 (Esc)' : '老板键 (Esc)';
    btnBoss.className = config.bossMode ? 'danger' : '';

    document.querySelectorAll('#theme-seg button').forEach((b) => {
      b.classList.toggle('active', b.dataset.theme === config.theme);
    });
    document.querySelectorAll('#size-seg button').forEach((b) => {
      b.classList.toggle('active', b.dataset.size === config.size);
    });

    const pct = Math.round(config.opacity * 100);
    opacityRange.value = String(pct);
    opacityVal.textContent = `${pct}%`;
    chkGrayscale.checked = config.grayscale;
  }

  btnEnabled.addEventListener('click', () => save({ enabled: !config.enabled, bossMode: false }));
  btnBoss.addEventListener('click', () => save({ bossMode: !config.bossMode }));

  document.getElementById('theme-seg').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-theme]');
    if (btn) save({ theme: btn.dataset.theme });
  });

  document.getElementById('size-seg').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-size]');
    if (btn) save({ size: btn.dataset.size, customWidth: null, customHeight: null });
  });

  opacityRange.addEventListener('input', () => {
    save({ opacity: clampOpacity(Number(opacityRange.value) / 100) });
  });

  chkGrayscale.addEventListener('change', () => save({ grayscale: chkGrayscale.checked }));

  syncUI();
  sendToActiveTab({ type: 'moyu:get-config' }, (remoteCfg) => {
    config = normalizeConfig(remoteCfg);
    writeLocal(config);
    syncUI();
  });
})();
