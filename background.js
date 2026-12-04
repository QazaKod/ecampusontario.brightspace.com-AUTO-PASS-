const DEFAULT_ENABLED = false;

async function syncActionBadge(enabled) {
  try {
    await chrome.action.setBadgeText({ text: enabled ? 'ON' : 'OFF' });
    await chrome.action.setBadgeBackgroundColor({ color: enabled ? '#16a34a' : '#dc2626' });
    await chrome.action.setTitle({
      title: `SWILL SCORM Auto: ${enabled ? 'ВКЛ (нажми чтобы выключить)' : 'ВЫКЛ (нажми чтобы включить)'}`
    });
  } catch {}
}

chrome.runtime.onInstalled.addListener(async () => {
  const { swillEnabled } = await chrome.storage.local.get({ swillEnabled: DEFAULT_ENABLED });
  await chrome.storage.local.set({ swillEnabled });
  await syncActionBadge(swillEnabled);
});

chrome.runtime.onStartup.addListener(async () => {
  const { swillEnabled } = await chrome.storage.local.get({ swillEnabled: DEFAULT_ENABLED });
  await syncActionBadge(swillEnabled);
});

chrome.action.onClicked.addListener(async () => {
  const { swillEnabled } = await chrome.storage.local.get({ swillEnabled: DEFAULT_ENABLED });
  const next = !swillEnabled;
  await chrome.storage.local.set({ swillEnabled: next });
  await syncActionBadge(next);
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.swillEnabled) {
    syncActionBadge(!!changes.swillEnabled.newValue);
  }
});
