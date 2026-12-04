(() => {
  'use strict';
  if (/^about:blank$/i.test(location.href) || /\/(blank|AICCComm|indexAPI|intermediate)\.html/i.test(location.pathname)) {
    return;
  }

  let currentEnabled = false;

  function sendState(enabled) {
    currentEnabled = !!enabled;
    window.postMessage({ __swill: true, type: 'SET_ENABLED', enabled: currentEnabled }, '*');
  }

  chrome.storage.local.get({ swillEnabled: false }, res => {
    if (chrome.runtime.lastError) return;
    sendState(res.swillEnabled);
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.swillEnabled) {
      sendState(changes.swillEnabled.newValue);
    }
  });

  window.addEventListener('message', e => {
    if (e.source !== window || !e.data || e.data.__swill !== true) return;
    if (e.data.type === 'READY') {
      sendState(currentEnabled);
    } else if (e.data.type === 'REQUEST_SET') {
      const next = !!e.data.enabled;
      chrome.storage.local.set({ swillEnabled: next }, () => {
        sendState(next);
      });
    } else if (e.data.type === 'REQUEST_TOGGLE') {
      chrome.storage.local.get({ swillEnabled: false }, res => {
        if (chrome.runtime.lastError) return;
        const next = !res.swillEnabled;
        chrome.storage.local.set({ swillEnabled: next });
      });
    }
  });
})();
