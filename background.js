'use strict';

/**
 * 后台服务：收到内容脚本请求后，新建一个标签页并立即激活它。
 * 只有这一个职责，也不需要任何权限。
 */

const WEB_URL = /^(?:https?|ftp|file):/i;

async function openAndActivate(url, openerTabId) {
  const tab = await chrome.tabs.create({
    url,
    active: true,
    openerTabId
  });

  // 双保险：显式激活 + 把窗口提到前台
  try {
    await chrome.tabs.update(tab.id, { active: true });
    if (tab.windowId != null) {
      await chrome.windows.update(tab.windowId, { focused: true });
    }
  } catch (err) {
    /* 窗口提权失败不影响已创建的标签页 */
  }

  return tab;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || msg.type !== 'OPEN_IN_NEW_TAB') return false;

  const url = typeof msg.url === 'string' ? msg.url : '';
  if (!WEB_URL.test(url)) {
    sendResponse({ ok: false, error: 'UNSUPPORTED_PROTOCOL' });
    return false;
  }

  const sourceTab = sender.tab;
  const openerTabId = sourceTab && sourceTab.id != null ? sourceTab.id : undefined;

  openAndActivate(url, openerTabId).then(
    (tab) => sendResponse({ ok: true, tabId: tab.id }),
    (err) => sendResponse({ ok: false, error: String((err && err.message) || err) })
  );

  return true; // 异步 sendResponse
});
