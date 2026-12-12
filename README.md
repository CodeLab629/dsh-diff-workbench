# dsh-diff-workbench

代码改动工作台 —— 在 DeepSeek Harness Web 的右侧栏里，按**轮次**回看每一轮对话改过的代码，点开任意文件即可看到 git 风格的红绿 `+ / −` 差异。

## 安装

需要 DSH 的 Web 侧 profile（本插件是纯客户端插件，没有 host 侧服务）。已在 `0.2.2-rc.5` 上验证，本机 Web GUI 使用的是 `desktop` profile。

```sh
# 从 npm（0.1.0 起可用）
dsh plugin --profile desktop add dsh-diff-workbench

# 或直接从 GitHub 源码安装
dsh plugin --profile desktop add github:CodeLab629/dsh-diff-workbench
```

把 `desktop` 换成你正在使用的 profile 即可。装好后刷新页面。卸载：`dsh plugin --profile desktop remove dsh-diff-workbench`。

## 打开方式

右侧栏处于引导页（空侧栏）时，会有一张 **改动工作台** 卡片；点击即打开本插件的页面页签。它与 `dsh-context`、`dsh-session-diff` 等随包插件走同一条路：注册一个页面型 tab kind（`diff-workbench`）以及 body / title 两个 keyed 槽位，不接管任何既有入口。

## 三层浏览

1. **轮次历史** —— 每条用户消息开启一轮；只列出该轮真正改过代码的轮次，最新的在最上面。卡片显示会话真实的轮次号（与输入框下方的轮数同源，不是当前节点窗口里的第几条）、时间、`+新增 / −删除` 统计、提示词摘要与涉及的文件（最多 3 个 chip）。超过一轮时，顶部还有一张"全部改动"的合并卡。
2. **文件列表** —— 该轮改过的文件，带语言徽标（C++ / C / Python / qmake / QML / CMake…）、目录、`+ / −` 统计。
3. **差异页** —— 双列行号（旧 / 新）+ `+ / −` mark + 语法着色，红绿行底色；工具栏有语言徽标、文件名、统计、`只看改动 / 整个文件` 切换、`重新读取`，以及"上一处 / 下一处"分页按钮（显示 `k/n`，滚动定位到每一段连续改动）。

面包屑 `工作台 › 第 N 轮 › 文件名` 可逐级点击回退。

## 差异是怎么算出来的

工具执行完成后，`tool-result` 节点的 `meta.diffs` 里带着 `{path, oldText, newText}` 的三行上下文片段（新建文件时 `oldText` 为 `null`）。本插件：

- 把每个 hunk 打上所属轮次的标记（`kind === "user"` 开新轮，`steering` 归入当前轮）；
- 读取文件当前内容，然后**从新到旧**把后续轮次的 `newText` 换回 `oldText`（`reverseApply`），得到目标轮结束时的文本；再对目标轮的 hunk 做一次，得到该轮开始前的文本；
- 对"轮前 / 轮后"两个版本跑有界的 Myers 行级 diff，输出带旧新行号的行模型。

所以看到的不是工具片段本身，而是"这一轮开始前 → 这一轮结束后"的真实整文件差异，行号也与该轮结束时的文件状态一致。若文件之后被大幅改动导致 hunk 无法重新定位，会降级为可定位部分并在页面上提示。

纯客户端实现：没有 host 侧服务、不调用 git、不写任何文件。

## 全量历史

聊天页只保留滚动到的那一段节点（长会话刚打开时只有最近几轮，其余要靠"加载更早"翻页）。工作台读的是同一份节点，所以打开工作台时会替你把历史翻全：反复调用会话绑定上的 `loadOlder()`，直到 `hasMore` 为假、连续两页没有新增（防止死循环）或到达 200 页上限为止，期间页头显示"正在加载更早的会话记录…"。轮次编号取自会话真实的 `turn` 号（用户消息节点本身不带 `turn`，取其后第一条 `assistant` 节点的 `turn`；正在生成、尚无 assistant 节点的一轮按相邻轮次插值），因此即使历史还没翻完，最近几轮也不会再从 1 开始重排。

## 结构

```
src/00-head.js       __ModuleLoader__ 包装（react + h 等基础件）
src/10-util.js       命名空间/常量/文案/CSS/路径工具
src/20-tokenizer.js  轻量逐行着色（C/C++、Python 等）
src/30-diff.js       Myers + reverseApply + 按轮建模 + 折叠 + 改动分段
src/40-reader.js     remote.workspaceFiles.read 分页读整文件
src/50-store.js      legacy.nodes → 轮次/hunk 时间线 → 汇总（外部 store）
src/60-ui-rounds.js  轮次列表与文件列表
src/70-ui-diff.js    差异页 + 三级视图外壳 + 页签标题
src/80-apply.js      注册 tab 类型 / 槽位 / 文案
src/99-tail.js       module.exports
```

构建：`node scripts/build.mjs`（拼接 + 语法校验 → `lib/client.js`）；逻辑自测：`node .probe/test-logic.mjs`。CI 会重建并检查 `lib/client.js` 是否与源码同步。

## 已知边界

- 只识别 `write` / `edit` 类工具在 `meta.diffs` 中留下的改动；子代理（subCall）里的改动也会被递归收集。
- 单文件超过 20000 行时只读前 20000 行；差异页最多渲染 8000 行。
- 行级粒子度：整行新增 / 删除，不做行内字符级高亮。

## English

**dsh-diff-workbench** adds a *Change workbench* tab to the DSH Web right sidebar. Every conversation round that touched files becomes a history entry; opening a file shows the real whole-file, git-style `+ / −` diff for that round (old/new line numbers, red/green backgrounds, syntax colouring for C/C++/Qt and Python, changes-only or whole-file view, per-change paging).

Diffs are reconstructed client-side: the plugin reads the file's current content through `remote.workspaceFiles.read`, walks the round's `meta.diffs` hunks backwards with `reverseApply` to get the before/after text, then runs a bounded Myers line diff. No host service, no git, no writes, no network. Requires the Web profile; tested on DSH `0.2.2-rc.5`.
