# 点击链接开新标签页（Edge 扩展）

点网页里任意链接，都在**新标签页**打开，并**自动切换过去**。原页面留在后台不动。

唯一例外是**翻页、筛选**这类"还停留在同一个页面"的跳转——它们在当前标签页内完成，否则翻个评论区就堆出十几个标签页。

就这一个功能，**零权限**，没有任何设置界面。

## 安装 / 更新

1. 打开 Edge，地址栏输入 `edge://extensions/` 回车；
2. 打开左下角的 **开发人员模式**；
3. 首次：点 **加载解压缩的扩展**，选择本文件夹 `edge-open-link-newtab`；
   已装过旧版：点本扩展的**重新加载**；
4. 装好后，**已经打开的网页需要刷新一次**才会生效。

## 行为

**接管（新标签页 + 立即切换）**

- 普通左键点击链接、`target="_blank"` 的链接、图片/文字里的嵌套链接
- Shadow DOM、iframe 内部的链接
- 评论、搜索结果、翻页等动态生成的链接
- 键盘 `Tab` 聚焦到链接后按 `Enter`

**保留原生行为**

| 操作 / 类型 | 原因 |
| --- | --- |
| **翻页类链接**（见下节） | 还停留在同一个页面，原地跳转才顺 |
| **`t.me` / `telegram.org` 链接**（见下节） | 拦截会掐断唤起桌面客户端的流程 |
| **Gemini 网页版（`gemini.google.com`）整站** | 会话切换、侧栏、引用跳转交给站点自己处理，不改新标签页 |
| **Muse 网页版（`muse.ai`）整站** | 任务进度、对话切换、结果链接交给站点自己处理，不改新标签页 |
| **OpenBT（`openbt.cc`）整站** | 站内跳转交给站点自己处理，不改新标签页 |
| **番茄小说（`fanqienovel.com`）整站** | 书架、章节切换、目录跳转交给站点自己处理，不改新标签页 |
| `Ctrl` / `⌘` / `Shift` + 点击、中键点击 | 系统习惯：后台或新窗口打开 |
| `href="#"`、同页锚点 | 页面内滚动，不该跳新页 |
| `javascript:`、`mailto:`、`tel:` | 非网页地址 |
| 带 `download` 的链接 | 保持下载 |
| 拖拽链接后松手 | 你是在移动链接，不是点击 |

## 翻页不堆标签页

论坛评论区那种「1 2 3 4 5 ◄ ►」，翻两页就堆出十个标签页很烦。所以这类链接**判定为原地跳转**，命中任一条即放行：

| # | 判定规则 | 典型例子 |
| --- | --- | --- |
| 1 | `rel="next"` / `rel="prev"` | 标准分页标记，跨站也认 |
| 2 | **同源 + 同路径**，只有查询串变 | `?page=2`、`?sort=new` 筛选排序 |
| 3 | 元素在分页容器里 | `.pagination`、`.pager`、`[class*="paging"]`、`[aria-label*="页"]` |
| 4 | 锚文本是「下一页 / 上一页 / Next / » ‹ →」 | 明确的翻页字样 |
| 5 | 文本是纯页码，且路径只在页码段不同 | `/post-123-1` → `/post-123-2`、`/page/2` |

跨站链接一律开新标签页（`rel=next` 除外）。点击文章标题、其他用户的主题这类真正换页面的链接，仍然开新标签页。

**想让翻页也开新标签页**：删掉 `content.js` 里 `onClick` 中的这两行即可

```js
if (staysInCurrentTab(hit.link, hit.url)) return;
```

（`onKeyDown` 里还有一处，一并删掉。）

## Telegram 链接为什么单独放行

`t.me` 页面加载后会自己尝试用 `tg://` 深链唤起桌面客户端。这个动作依赖"刚发生的用户点击"这层身份；我们拦下点击、改成新建标签页之后，新标签页里没有这份身份，唤起被浏览器挡掉，于是只能停在网页上，出现「VIEW IN CHANNEL / OPEN IN WEB」这类选择框。

所以 `t.me`、`telegram.me`、`telegram.dog`、`telegram.org` 一律交还给浏览器原生处理——点了就和没装扩展时一样，该唤起客户端就唤起。

注意这带来的两个后果：

- 这些域名的链接**在当前标签页打开**，不是新标签页；
- 如果频道本身被 Telegram 限制（页面上会写 *This channel can't be displayed…*），网页就是显示不出来的，这不是扩展能改的——要么让它唤起客户端打开，要么复制链接丢进客户端。

**想加别的站点**：改 `content.js` 里的 `PASSTHROUGH_HOSTS` 数组即可，子域名自动生效。

## 哪些站点整站放行（Gemini / Muse / OpenBT / 番茄小说）

| 站点 | 域名 | 为什么放行 |
| --- | --- | --- |
| Gemini 网页版 | `gemini.google.com` | 会话列表、侧栏、引用来源这类跳转都由它自己的前端逻辑接管，强制开新标签页会打断对话 |
| Muse 网页版（Meta 的个人 AI 代理） | `muse.ai` | 任务进度、对话切换、结果里的链接同样由站点自己处理，强开新标签页会打断操作 |
| OpenBT | `openbt.cc` | 站内跳转由站点自己处理，强开新标签页会打断操作 |
| 番茄小说 | `fanqienovel.com` | 书架、章节切换、目录跳转由站点自己处理，强开新标签页会打断阅读 |

两者都按**当前页面域名**整站放行，在这些网站里点任何东西都和没装扩展时一样；从别的站点指向它们的链接仍按原规则开新标签页。

两处同时生效，改的时候要一起改：

- `manifest.json` → `content_scripts[0].exclude_matches`：脚本不注入这些页面（主规则）；
- `content.js` → `EXCLUDED_PAGE_HOSTS`：运行期兜底，子域名自动生效。

**想再加一个整站例外的站点**：把域名加进 `EXCLUDED_PAGE_HOSTS`，并在 `exclude_matches` 里补上 `https://域名/*`（要覆盖子域名再加 `https://*.域名/*`）即可。
**想让某个站点恢复接管**：从 `exclude_matches` 和 `EXCLUDED_PAGE_HOSTS` 里删掉对应域名即可。

## 原理

```
点击 → content.js 在 window 捕获阶段拦下 click
     → preventDefault() + stopImmediatePropagation()
     → 通知 background.js
     → chrome.tabs.create({ active: true }) 新建并切换
```

- 必须拦 `click` 的捕获阶段，`mousedown` 无效：链接跳转是 `click` 的默认行为。
- 用 `composedPath()` 找链接：在 window 上监听时 `e.target` 会被重定向到 Shadow DOM 宿主。
- 用后台建标签页而不是 `window.open`，不受弹窗拦截影响；后台不可用时自动回退。

## 文件

| 文件 | 作用 |
| --- | --- |
| `manifest.json` | MV3 清单，无 `permissions` 字段 |
| `content.js` | 注入每个页面，拦截链接点击 |
| `background.js` | 新建并激活标签页 |
| `icons/` | 16/32/48/128 图标 |
| `make_icons.py` | 图标生成脚本 |

## 已知边界

- **收藏夹管理页（`edge://favorites`）、书签栏、侧边栏不生效。** 这些是浏览器 UI 或内部页面，扩展无法注入也无法拦截，属于浏览器硬限制（旧版本曾用后台"事后搬运"勉强覆盖收藏夹页，会有一瞬闪烁，已按要求移除）。
- **翻页判定是启发式的。** 极少数站点如果用了很特殊的翻页结构（页码不是数字、路径也不按页码变化、又不在 `pagination` 容器里），可能仍会开新标签页。这时右键那个页码链接「复制链接地址」看一眼格式，把示例发我，我按真实结构补一条精确规则。
- **SPA 站点**：靠站点自身 JS 做页内路由的 `<a>`，会改为新标签页打开整页。
- **`<div onclick="location.href=...">` 这类"假链接"** 不是 `<a>`，无法接管。
- **关闭的 Shadow DOM**（closed mode）无法穿透。
- 页面自身的点击埋点可能因 `stopImmediatePropagation()` 收不到这次点击。
- 临时停用：在 `edge://extensions/` 里关掉开关即可。

## 想调整

- **只在后台打开、不切换**：`background.js` 里 `active: true` 改为 `false`。
- **让原标签页也跳转**：删掉 `content.js` 里 onClick 内的 `e.preventDefault()`。
- **只要 http(s)**：把 `content.js` 里 `ALLOWED_URL` 改为 `/^https?:/i`。
- **翻页也开新标签页**：删掉 `onClick` / `onKeyDown` 里 `if (staysInCurrentTab(...)) return;` 两处。
- **只认同路径翻页、不认页码文字**：删掉 `staysInCurrentTab` 里第 ③④ 条判断。
- **换图标配色**：改 `make_icons.py` 顶部 `C1` / `C2`，重跑 `python make_icons.py`。

## 多台电脑同步（git）

扩展是"加载解压缩的扩展"，不属于商店扩展，**Edge 账号同步不会带上它**。用 git 仓库当分发源，每台电脑各自加载即可。

**首次（每台电脑做一次）**

```bash
git clone <仓库地址> C:/EdgeExt/edge-open-link-newtab
```

1. Edge 打开 `edge://extensions/`，开启左下角 **开发人员模式**；
2. 点 **加载解压缩的扩展**，选择 `C:/EdgeExt/edge-open-link-newtab`（含 `manifest.json` 的那一层）；
3. 刷新任意已打开的网页，内容脚本才会注入。

**之后更新**

```bash
git -C C:/EdgeExt/edge-open-link-newtab pull
```

然后在 `edge://extensions/` 点本扩展卡片上的 **重新加载**，再刷新已打开的网页；不需要重启浏览器。

**注意**

- 各台电脑尽量用**同一个绝对路径**（如 `C:/EdgeExt/edge-open-link-newtab`）：解压扩展的 ID 由文件夹绝对路径算出，路径相同 ID 才相同，扩展的本地状态才能互通；
- 目录必须是本地真实文件，不要放在云盘"按需下载"的占位路径上，否则 Edge 会报清单文件缺失；
- 只在一台电脑上修改并推送，其他电脑只 `pull`，避免冲突；
- 启动时若弹出"停用开发人员模式扩展"提示，点取消或关闭，**不要点停用**。
