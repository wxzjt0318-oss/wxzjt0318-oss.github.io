# 上游同步流程（每日定时任务）

本站基于主题 [LyraVoid/Shirone](https://github.com/LyraVoid/Shirone)，但**两个仓库没有共同的 git 历史**，不能直接 `git merge`。同步由 `scripts/upstream/sync.mjs` 逐个文件做三方合并：

- **基准**：上次同步到的上游提交（记录在 `scripts/upstream/state.json` 的 `lastSynced`）；
- **ours**：本仓库当前文件；
- **theirs**：上游 `main` 最新文件。

Claude Code 的定时任务每天执行一次本流程，也可以手动让 Claude Code「按 docs/upstream-sync.md 同步上游」。仓库所有者已授权这个流程在 CI 全绿后直接合并上线。

## 一、操作步骤

1. **检查更新**：在最新 `main` 上运行

   ```bash
   node scripts/upstream/sync.mjs
   ```

   输出「上游没有更新」就直接结束，什么都不用提交。

2. **合并**：在一个 `claude/` 或 `cursor/` 开头的分支上（会话指定了分支就用指定的，从最新 `main` 重新切出）运行

   ```bash
   node scripts/upstream/sync.mjs --apply
   ```

   它把上游改动合并进工作区，并把 `state.json` 的 `lastSynced` 更新为上游最新提交。退出码 2 表示有冲突，冲突文件里留有 `<<<<<<< 本仓库 / ======= / >>>>>>> 上游` 标记，按第二节解决。

3. **依赖**：`package.json` 有变化时运行 `pnpm install --no-frozen-lockfile` 重新生成 `pnpm-lock.yaml`（锁文件不做文本合并）；否则运行 `pnpm install --frozen-lockfile` 确认依赖可装。

4. **检查**（全部通过才继续）：

   ```bash
   pnpm exec biome ci ./src
   npx astro check                 # 0 errors
   pnpm type-check                 # tsc --noEmit --isolatedDeclarations，0 errors
   node --test --test-concurrency=1 "tests/**/*.test.mjs"
   pnpm check:manifest
   pnpm check:package-manifest
   pnpm exec svelte-check --threshold error
   pnpm build
   ```

   确认 `grep -rn "<<<<<<<" --include=* . --exclude-dir=node_modules --exclude-dir=.git` 没有残留冲突标记。

5. **提交并合并**：
   - 提交信息：`chore(sync): merge upstream Shirone up to <上游短 SHA>`，正文列出上游提交与本仓库的取舍；
   - 推送，按 `.github/pull_request_template.md` 开 PR 到 `main`，PR 里写清楚每个冲突怎么解决的；
   - CI 全绿后 squash 合并，确认「Deploy to GitHub Pages」成功。

6. **拿不准就停**：冲突涉及业务逻辑、又无法判断怎么合并时，不要猜。把已完成的部分推送到分支、开 PR（不合并），在 PR 里写明卡在哪个文件、两边各改了什么，然后结束。

## 二、冲突处理原则

本仓库在主题之上做了不少站点定制，合并时这些定制优先：

| 情况 | 处理 |
|------|------|
| 两边只是写法不同（Biome 规则、格式、等价改写） | 保留本仓库版本（已通过本仓库的 Biome 检查） |
| `.github/workflows/CI.yml` | 上游的 `ci.yml` 映射到这里。接受 action 版本升级等改动；**不要**加回上游的 Comment / Style regressions 浏览器测试任务和只为它们服务的 `changes` 任务——它们针对上游演示站的内容和配置，在本站必然失败（见文件里的注释）。同理，上游断言 `ci.yml` 里存在这些任务（`changes`、`style-tests`、`comment-tests`）的单元测试用例删掉不合入；测试同一批 `scripts/ci/*` 脚本本身的用例照常保留 |
| 站点配置（`src/config/*`，评论、导航、番剧、音乐等） | 保留本站的取值；上游新增的配置项照常合并进来 |
| 本站独有的功能（照片墙、游戏页、留言板、网易云音源、每日发文 / 改写脚本等） | 保留本站实现，只合入上游对其依赖的接口改动 |
| 上游的示例文章、示例配置 | 本仓库已删除的不要加回来；`state.json` 的 `keepOurs` 里的文件始终保留本站版本 |
| 上游删除了本仓库改过的文件 | 脚本会保留并标为冲突：确认本站是否还在用，没在用再删除 |
| 真正的逻辑冲突 | 读懂两边的意图后合并；拿不准按第一节第 6 步停下 |

需要长期保留本站版本的文件，加进 `state.json` 的 `keepOurs`；上游改了路径的文件，加进 `pathMap`。

## 三、同步记录

- 2026-10：同步到 v1.0.6（`90aad9b`），见 PR #62；
- 2026-10-24：同步到 `35976a5`（默认配色改为静态 CSS），见 PR #69；
- 2026-10-29：同步到 `dd1b782`（文章级许可证覆写、sharp 构建、CI 路径过滤），并引入本流程与 `scripts/upstream/sync.mjs`。
- 2026-11-02：同步到 `99e8950`（无 TOC 组件时的 swup 容器兜底、图标插件路径归一化），见 PR #88；
- 2026-11-03：同步到 `25fb1a8`（主题 2.0.0：Node.js 最低 26.13.0、Astro 7.4.4，图片图注、裸冒号、侧栏空容器修复）。本站所有工作流（含部署、番剧更新、改写、抓取资料）一并改用 Node 26.13.0。
- 2026-11-04：同步到 `6e14799`（无障碍与依赖安全加固、KaTeX 0.18.10 / Mermaid 12、Mermaid 兜底插件、日历复数文案）。`tests/ci-path-filter.test.mjs`、`tests/style-regression-specs.test.mjs` 中断言上游浏览器测试任务的两个用例按第二节删掉。
- 2026-11-04：同步到 `5c6a419`（控件无障碍标签多语言化、Mermaid `<br>` 标签）。i18n 冲突为两边各自在末尾追加键，两边都保留。
- 2026-11-09：同步到 `4e7306c`（npm 包模型修复、Windows 下包初始化测试、依赖小版本升级）。上游新增的 `shirones-pipeline-tests` 任务拉取第三方仓库 yCENzh/shirones 跑 npm 发布前流水线，只服务于主题发包，本站不发 npm 包，和浏览器测试任务一样不加回。
- 2026-11-15：同步到 `ab978f12`（友链与番剧页码分页、Bangumi 封面模式、加密动态、主题 alias 不进入 dev 预构建）。番剧页保留本站状态计数筛选与「最近更新优先」排序，并接入上游页码分页；Bangumi 保留 HTML 列表回退，同时合入封面策略；站点配置保留本站取值并合入新增项。i18n 两边各自追加的分页键都保留。本轮上游未改 CI。
- 2026-11-28：同步到 `2a91f325`（Markdown 表格放大预览、`shirones/scripts/` 插件脚本、图标改为虚拟模块、KaTeX 0.19.1 与依赖刷新、Mermaid 标题去掉锚点符号、无 pageKey 的顶栏链接不再高亮）。三方合并无冲突。上游未改 CI，浏览器测试任务与 `shirones-pipeline-tests` 不加回；流水线脚本 pin 与对应单测随上游更新。`pnpm-lock.yaml` 按变更后的 `package.json` 重新生成。
- 2026-11-30：同步到 `97d62800`（主题 2.0.5：未列出文章、文章规范链接、Meting 歌单文本缓存、Mermaid 改为发布自带浏览器构建、生产构建只打入本站词典、开发服务器才预构建依赖）。6 处冲突：Umami 保留本站开关与分享链接；文章 schema 保留 `author` / `sourceLink` / `licenseName`（同步进包模式 schema），去掉已被导航映射表取代的 `prev*` / `next*`；文章路由接入未列出文章的两条链，推荐仍用正式 alias 地址，有 alias 时仍只发布 alias；标签与分类改走列出版，草稿和资料稿过滤留在 `getRawSortedPosts`；字体子集按本站多个 Meting API 依次尝试，全部失败才用上次成功的缓存。未加回浏览器测试任务与 `shirones-pipeline-tests`。`package.json` 有变化，`pnpm-lock.yaml` 重新生成后无差异。见 PR #140。

- 2026-12-28：同步到 2.2.2（`15242f73`）：桌面搜索定位、封面交互、触控目标、歌词格式兼容、相邻文章导航、统一对话框与可选 Memos。保留本站番剧统计与彩色筛选、独立游戏页、原站点 Logo、仅 alias 发布、音源回退/字体文本收集、独有页面使用的静态 PageHeader 及原 CI/部署；不启用 Memos 外部接口、不改变源码安装方式、不加回演示站和发包 CI。包模式渠道、源码内部命名及相应单元测试随上游一致更新。依赖版本未变，锁文件原样保留。实测新滚动层启用后 Swup 空闲初始化会超时，改为直接初始化以保留站内导航与播放器状态。

- 2026-12-30：同步到 `c71431d2`（中文全角标点旁的 Markdown 加粗、斜体、删除线解析及依赖刷新）。保留本站 Markdown 插件链和所有自定义配置；新增 12 项 CJK 解析回归测试。锁文件重生成时 Astro 检查器的旧 `@astrojs/astro2tsx@0.1.3` 曾错误解析到 `@emnapi/runtime@2.0.0-beta.3`，导致 `setLastError is not a function`；将已验证兼容的 `@emnapi/runtime@1.11.3` 明确列为开发依赖，保持新版编译器自身的 2.x runtime 不变。

- 2027-01-02：同步到 `52c81f5f`（18 个上游提交：SEO robots/sitemap 与可选多语言架构、动态词典及切换壳）。本站仍为中文单语，`localization.enable: false`，保持所有现有根路径、站点配置、内容与数据；不导入上游演示站文章、动态、系列、相册内容、翻译覆盖与演示站 CI。新共用页面组件承接本站 Bangumi 统计/筛选、独立游戏页及缓存回退、照片墙、文章 alias 唯一地址及许可证覆盖；保留生产构建的草稿与资料稿标记双重闸门、原 Logo/音乐播放器与分类循环滚动。多语言数据覆盖测试独立启用测试配置，本站默认关停时明确验证忽略覆盖。依赖版本未改，原锁文件保留；不变更现有 CI/部署/产稿任务。

- 2027-01-03：同步到 2.3.0（`5d2317d5`，6 个上游提交：日语导航与页脚文案补全、刷新时入场动画不再重播、静态构建内复用已渲染订阅内容、按多语言内容对齐浏览器回归用例、清理 Astro/TypeScript/Biome 诊断）。唯一文本冲突是 `src/i18n/languages/ja.ts`：本站的 Live2D 五条文案与上游的 `home`/`about` 日语译法相邻，保留 Live2D 键并采用上游译法。上游删除了 `scripts/type-check.mjs`、改为直接跑 `tsc --noEmit --isolatedDeclarations`（`content.config.ts` 为每个集合写明输出类型，TS9013 例外随之消失），因此需把本站独有的 `author` / `sourceLink` / `licenseName` 三个字段补进 `PostData`，否则 `astro check` 报 `licenseName` 不存在。`CI.yml` 只随上游把类型检查步骤改成直接调用 `tsc`，不加回浏览器测试任务、`changes` 任务与 `shirones-pipeline-tests`。`package.json` 仅版本号变化，锁文件未变。
