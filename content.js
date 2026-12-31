/**
 * 内容脚本：点页面里的链接，在新标签页打开并跳转过去。
 *
 * 例外（保持本标签页内跳转）：翻页、筛选这类"还停留在同一个页面"的链接。
 * 否则翻评论区点两下就堆出十几个标签页。
 *
 * 关键点：
 * 1. 挂在 window 的捕获阶段，比页面自身的点击逻辑更早执行；
 * 2. 用事件委托，动态生成的链接同样生效；
 * 3. 用 composedPath() 穿透 Shadow DOM 查找 <a> / <area>；
 * 4. 保留浏览器原生习惯：Ctrl / Cmd / Shift / 中键点击不拦截。
 */
(() => {
  'use strict';

  if (window.__NEWTAB_LINKS_ACTIVE__) return;
  window.__NEWTAB_LINKS_ACTIVE__ = true;

  // 这些协议不接管，交给浏览器原生处理
  const BLOCKED_HREF = /^(javascript|mailto|tel|sms|blob|data|about):/i;
  // 允许在新标签页打开的绝对地址
  const ALLOWED_URL = /^(https?|ftp|file):/i;

  /**
   * 整站不接管的页面（按当前页面的域名判断）：页面内所有点击保持原生行为。
   *
   * - Gemini 网页版（gemini.google.com）：会话切换、侧栏、引用跳转都由站点自己处理；
   * - Muse 网页版（muse.ai，Meta 的个人 AI 代理）：任务进度、对话切换、结果里的链接同样交给站点自己处理；
   * - OpenBT（openbt.cc）：站内跳转由站点自己处理，强开新标签页会打断操作；
   * - 番茄小说（fanqienovel.com）：书架、章节切换、目录跳转由站点自己处理，强开新标签页会打断阅读。
   * 统一改成新标签页会打断操作，所以这里放行。
   * manifest.json 的 exclude_matches 已经让脚本不注入这些页面，
   * 这段运行期判断只是兜底（例如清单未更新或旧脚本残留时）。
   */
  const EXCLUDED_PAGE_HOSTS = ['gemini.google.com', 'muse.ai', 'openbt.cc', 'fanqienovel.com'];

  const pageHost = location.hostname.toLowerCase();
  if (EXCLUDED_PAGE_HOSTS.some((h) => pageHost === h || pageHost.endsWith('.' + h))) {
    return;
  }

  /**
   * 交给站点自己处理的域名。
   *
   * Telegram 的 t.me 页面会自己尝试唤起桌面客户端（tg:// 深链），
   * 我们把点击拦下来改成新建标签页，等于掐断了这次"用户手势"，
   * 唤不起来就只能停在网页上，于是出现「VIEW IN CHANNEL / OPEN IN WEB」的选择框。
   * 这类站点放行原生跳转，行为就和没装扩展时一致。
   */
  const PASSTHROUGH_HOSTS = ['t.me', 'telegram.me', 'telegram.dog', 'telegram.org'];

  // 明确标记为分页容器的元素（注意：不要用裸 nav，会误伤站内导航）
  const PAGER_SELECTOR = [
    '.pagination',
    '.pager',
    '.paging',
    '.pages',
    '.page-nav',
    '.pagenav',
    '.page-numbers',
    '[class*="pagination" i]',
    '[class*="pager" i]',
    '[class*="paging" i]',
    '[aria-label*="页"]',
    '[aria-label*="page" i]',
    'nav[aria-label*="page" i]'
  ].join(',');

  /**
   * 从事件里找出最近的 <a href> / <area href>。
   *
   * 优先用 composedPath()：在 window 上监听时 e.target 会被"重定向"到
   * Shadow DOM 的宿主元素，只有 composedPath 才能拿到影子树里的真实节点。
   */
  function findLink(e) {
    const isLink = (node) =>
      node &&
      node.nodeType === 1 &&
      (node.tagName === 'A' || node.tagName === 'AREA') &&
      node.hasAttribute('href');

    if (typeof e.composedPath === 'function') {
      const path = e.composedPath();
      for (let i = 0; i < path.length; i++) {
        if (isLink(path[i])) return path[i];
      }
      if (path.length) return null;
    }

    // 回退：沿 DOM 树（含 Shadow DOM 宿主）向上查找
    let el = e.target;
    let guard = 0;
    while (el && guard++ < 1000) {
      if (isLink(el)) return el;
      if (el.parentNode) {
        el = el.parentNode;
      } else if (el.host) {
        el = el.host;
      } else {
        el = null;
      }
    }
    return null;
  }

  /** 当前页面内的锚点跳转保留原生行为（页面内滚动） */
  function isSamePageHash(url) {
    try {
      const u = new URL(url);
      return (
        !!u.hash &&
        u.origin === location.origin &&
        u.pathname === location.pathname &&
        u.search === location.search
      );
    } catch (err) {
      return false;
    }
  }

  /** 把路径里"页码"那一段抹掉，用来比较是不是同一批内容的不同页 */
  function pathKey(pathname) {
    return pathname
      .replace(/\/+$/, '')
      .replace(/\/(?:page|p)\/\d+$/i, '')
      .replace(/-(\d{1,3})$/, '')
      .replace(/\/\d{1,3}$/, '');
  }

  function hasRel(link, value) {
    const rel = (link.getAttribute('rel') || '').toLowerCase();
    return rel.split(/\s+/).indexOf(value) !== -1;
  }

  function inPager(link) {
    if (typeof link.closest !== 'function') return false;
    try {
      return !!link.closest(PAGER_SELECTOR);
    } catch (err) {
      return false;
    }
  }

  /** 锚文本是页码（1 / 2 / 12），或明确的翻页字样 */
  function looksLikePageNumber(link) {
    const text = (link.textContent || '').trim();
    return /^\d{1,3}$/.test(text);
  }

  /** 明确的翻页字样：下一页 / 上一页 / Next / » */
  function looksLikePagerLabel(link) {
    const text = (link.textContent || '').trim();
    if (!text || text.length > 10) return false;
    return /^(?:下一页|上一页|下页|上页|前一页|后一页|next|next page|prev|previous|previous page|[»«›‹→←])$/i.test(
      text
    );
  }

  /**
   * 判断这次点击是不是"还在同一页面内翻页/筛选"。
   * 是的话放行原生导航，不开新标签页。
   */
  function staysInCurrentTab(link, url) {
    let target;
    try {
      target = new URL(url);
    } catch (err) {
      return false;
    }

    // rel=next / prev：标准的分页标记，跨站也认
    if (hasRel(link, 'next') || hasRel(link, 'prev')) return true;

    // 跨站链接一律开新标签页
    if (target.origin !== location.origin) return false;

    // ① 同一个路径，只是查询串变了：?page=2、筛选、排序都属于原地翻页
    if (target.pathname === location.pathname) return true;

    // ② 位于分页容器里的链接
    if (inPager(link)) return true;

    // ③ 文本明确写着"下一页 / 上一页 / Next / »"
    if (looksLikePagerLabel(link)) return true;

    // ④ 文本是页码，且路径只在页码那一段不同：/post-123-2、/page/2
    if (looksLikePageNumber(link) && pathKey(target.pathname) === pathKey(location.pathname)) {
      return true;
    }

    return false;
  }

  /** 解析这次交互命中的链接与地址；不该接管时返回 null */
  function analyze(e) {
    const link = findLink(e);
    if (!link) return null;

    // 下载链接保持下载行为
    if (link.hasAttribute('download')) return null;

    const rawHref = (link.getAttribute('href') || '').trim();
    if (!rawHref || rawHref === '#') return null;
    if (BLOCKED_HREF.test(rawHref)) return null;

    // link.href 是解析后的绝对地址；<area> 同样支持
    const url = link.href;
    if (!url || !ALLOWED_URL.test(url)) return null;
    if (isSamePageHash(url)) return null;

    return { link, url };
  }

  /** 是不是要原样交还给站点/浏览器的地址 */
  function isPassthrough(url) {
    let host;
    try {
      host = new URL(url).hostname.toLowerCase();
    } catch (err) {
      return false;
    }
    return PASSTHROUGH_HOSTS.some((h) => host === h || host.endsWith('.' + h));
  }

  function openInNewTab(url) {
    try {
      chrome.runtime.sendMessage({ type: 'OPEN_IN_NEW_TAB', url }, (resp) => {
        if (chrome.runtime.lastError || !resp || resp.ok !== true) {
          fallbackOpen(url);
        }
      });
    } catch (err) {
      fallbackOpen(url);
    }
  }

  /** 兜底：后台不可用时（例如扩展刚被重载）直接用 window.open */
  function fallbackOpen(url) {
    try {
      const win = window.open(url, '_blank', 'noopener');
      if (win) {
        try {
          win.focus();
        } catch (err) {
          /* 忽略 */
        }
      }
    } catch (err) {
      /* 彻底失败则放行原链接 */
      location.assign(url);
    }
  }

  // ---------- 点击拦截 ----------
  // 必须用 click 而不是 mousedown：链接跳转属于 click 的默认行为，
  // 只有在这里 preventDefault 才能真正阻止当前标签页跟着跳走。
  function onClick(e) {
    if (e.button !== 0) return; // 只处理左键
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; // 保留原生组合键行为
    if (e.defaultPrevented) return;

    const hit = analyze(e);
    if (!hit) return;

    // 需要站点自己唤起外部应用的地址，原样放行
    if (isPassthrough(hit.url)) return;

    // 翻页 / 筛选：让它在当前标签页内跳走
    if (staysInCurrentTab(hit.link, hit.url)) return;

    // 其他链接：阻止页面自身导航与事件继续传播，避免"原标签页也跳走"
    e.preventDefault();
    e.stopImmediatePropagation();

    openInNewTab(hit.url);
  }

  // 键盘回车激活焦点链接时也走同一逻辑
  function onKeyDown(e) {
    if (e.key !== 'Enter') return;
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;

    const hit = analyze(e);
    if (!hit) return;
    if (isPassthrough(hit.url)) return;
    if (staysInCurrentTab(hit.link, hit.url)) return;

    e.preventDefault();
    e.stopImmediatePropagation();

    openInNewTab(hit.url);
  }

  // 捕获阶段挂在 window 上：先于页面自身的任何处理逻辑执行
  window.addEventListener('click', onClick, true);
  window.addEventListener('keydown', onKeyDown, true);
})();
