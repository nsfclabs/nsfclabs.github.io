# `labs.nsfc.app` 转化与功能深度补强计划（6 项独立研发任务）

> **目标**：把 `https://labs.nsfc.app` 从静态展示页升级为高转化的「免登录 571 药查询工作台 + 一键安装 MCP 入口 + 高客单全量数据包直购页 + 零 Cookie 漏斗统计」，每项任务聚焦单一垂直能力，坚持 **Editorial UI Craft（暖纸+细线+深靛蓝克制美学）+ Taste Skill 2.6（1440px/390px 视觉必检）+ 自动化测试 + 真实生产部署验收**。
>
> **节奏**：每 2 小时精细交付 1 项任务（单次仅推进 1 项并完整验收上线，完成后自动勾选状态，全部 6 项交付完毕后自动停止定时任务）。

---

## 执行状态总览

- [x] **Task 1 — 571 药免登录前端即时查询台（Zero-Login Drug Lookup & Screener）**
  - **数据管线**：创建可复现脚本 `nsfclabs-site/scripts/build_drug_index.mjs`，直接调用本地 13 官库 `global-g3-pharma-patent-cliff-matrix` 生成精简静态索引 `data/g3-index.json`（覆盖全部 571 款匹配药物：品牌/通用名/药企/ATC/类型/US·CA·EU LOE 日期与跨国年差/医保年花费/IRA 周期与折扣/双悬崖与海外先行仿制药标签/综合套利分），并刻意将深层专利号清单、CSP 法条细节、Paragraph IV 挑战与全部 74 字段设为可预览但锁定的转化钩子。
  - **UI 与交互**：将 `/drugs` 升级为杂志感工作台（`/` 快捷键聚焦模糊搜索、热门药快查 chip、多维过滤与排序、分页与实时统计、点击任意药展开精致侧抽屉/内联详情卡：含三洲 LOE 对比可视化条、医保/IRA 摘要、锁定字段透明引导与 CTA）；首页 Hero 同步加入免登录快速查药入口直达 `/drugs?q=...`。
  - **验收标准**：数据与搜索/URL 还原自动化单测全绿；`look.mjs` 1440px / 390px 视觉验收 0 `FIX` 0 溢出；Vercel 生产部署后实测 `HTTP 200`。

- [x] **Task 2 — 1-Click MCP 客户端安装器（Cursor / VS Code / Claude Desktop）+ 动态药物 Prompt 沙盒**
  - **功能**：构建严格编码并经单测校验的官方深链生成器（`cursor://anysphere.cursor-deeplink/mcp/install?...`、`vscode:mcp/install?...`），覆盖首页配置区、`/drugs` 药物抽屉及所有重磅药详页；新增按当前选中药物动态生成的「一键复制 Claude / Cursor 查药 Prompt」及清晰 2 步免费 Apify 额度上手引导。
  - **UI 与验收**：统一暖纸/细线/靛蓝按钮层级，移动端不换行裁切；deeplink 编解码往返单测全绿；`look.mjs` 1440px / 390px 视觉验收后部署上线。

- [x] **Task 3 — 零 Cookie 第一方访问统计 + 全链路转化漏斗埋点**
  - **功能**：启用第一方、零 Cookie、免费额度的 **Vercel Web Analytics**（`/_vercel/insights/script.js`）并在 `site.js` 封装轻量化漏斗事件层（追踪搜索、药物预览、锁定字段点击、Cursor/VS Code/JSON/Glama/Apify 安装点击、数据包 CTA 点击、Prompt 复制），内置 `?debug_analytics=1` 本地校验；同步诚实更新 `/privacy` 隐私说明（零 Cookie、零 IP 存储、零跨站广告追踪）。
  - **验收标准**：单测校验全部埋点事件与降级容错（断网/拦截器不抛异常）；线上验证脚本 `HTTP 200`、控制台 0 报错。

- [ ] **Task 4 — 571 药全量 CSV/Excel 直购产品化（`/dataset` 专页 + 免费 12 药真实样本 CSV 下载）**
  - **功能**：编写可复现打包脚本产出可直接上架 Payhip 的全量数据包 ZIP（571 药 74 字段 UTF-8 BOM Excel 友好 CSV + 75 款 IRA 双悬崖子表 + 海外先出仿制药美国仍垄断子表 + `DATA_DICTIONARY.md` + `MANIFEST.json`）；发布免登录免费下载的 12 药真实样本 CSV（`/data/g3-sample-12-blockbusters.csv`）；打造高信任度 `/dataset` 产品专页（真实列预览表、数据口径与更新频率、免费样本下载 vs \$49 全量包直购转化桥接，并在 `/drugs` 锁定区与首页打通入口）。
  - **验收标准**：CSV 格式/编码/零公式注入/与 JSON 一致性单测全绿；`look.mjs` 1440px / 390px 视觉验收后部署上线。

- [ ] **Task 5 — 独立 SEO 详页扩至 Top 25 重磅药 + 交互式三洲 LOE SVG 时间轴可视化**
  - **功能**：将药物详页生成器纳入 `nsfclabs-site/scripts/` 版本管理；为每页新增零依赖高清纯 SVG 三洲 LOE × IRA 时间轴对比图、同治疗领域/同药企内链推荐网格、以及直通该药的 1-Click MCP 安装与专属 Prompt 卡片；按 Medicare 花费与搜索热度从 12 个重磅药扩展至 **25 个独立 JSON-LD SEO 页**，同步更新 `sitemap.xml` 并推送 IndexNow。
  - **验收标准**：25 页 HTML + JSON-LD + 内链完整性单测全绿；`look.mjs` 抽检 1440px / 390px 视觉验收后部署上线并实测 `HTTP 200`。

- [ ] **Task 6 — `@nsfclabs/pharma-mcp` 分发收口 + 社交 OpenGraph 大图 + 全站终审 QA**
  - **功能**：为首页、`/drugs`、`/dataset` 生成并挂载高清 `1200×630` OpenGraph / Twitter 社交卡片图（发到 Reddit/X/HN 自动呈现杂志级预览图）；核验 `npx -y github:nsfclabs/pharma-mcp` 零错实跑（若本地已登录 npm 则同步发布 `@nsfclabs/pharma-mcp`）并同步刷新 GitHub README 徽章与直链；全站跑完死链检查（0 个 404）、键盘无障碍回归、320px/390px/1440px 最终视觉终审并输出完整交付总结。

---

## 研发交付日志

### 2026-12-30 · Task 1 已完成并上线生产（571 药免登录前端即时查询台）
- **数据底座**：新建 `scripts/build_drug_index.mjs`，从 13 官库 `global-g3-pharma-patent-cliff-matrix` 实时构建 `data/g3-index.json`（571 药、\$231.5B 2024 CMS 医保花费、75 款 IRA 双悬崖、37 款 IRA 谈判药、23 款海外已有仿制药美国仍垄断、186 款生物药、12 款免费全量详页；261.2 KB 静态 JSON），并将完整 74 字段原始快照独立保存在站外 `../data/g3_full_snapshot.json`（1.81 MB），严格隔离深层专利/CSP/竞争者/MFP 明细不泄露至前端索引。
- **核心功能与 UI**：新建 `drugs/screener.js` 并升级 `drugs/index.html`、`index.html` 与 `styles.css`，落地免登录模糊搜索（支持品牌、EU/CA 异名如 `Vyndaqel → Vyndamax`、活性成分、赞助商、ATC 码、多词组合与 `/` 快捷键）、实时汇总计数与筛选排序、25 条/页分页、可分享 URL 状态（`?q=&filter=&sort=&drug=`）、以及暖纸细线风格右侧详情预览抽屉（三洲 US/CA/EU LOE 时间轴 + IRA 年份刻度 + 透明锁定字段转化卡 + 一键复制该药专属 Claude/Cursor Prompt）；首页 `#pharma-mcp` 同步新增免登录快查入口。
- **自动化测试与视觉验收**：`node --test scripts/test_drug_index.mjs` **6/6 PASS**；`look.mjs` 覆盖 `/`, `/drugs/`, `/drugs/?drug=xarelto` 全部 5 视口（1440/1024/768/390/320px）**0 `FIX`**，并逐帧目检修复了 4 处细节（空搜索框隐藏 `×`、1440px 表格 9 列全显零裁切、390px 抽屉 2×2 KPI 让时间轴直出首屏、去除 EMA 冗余括号与剂型大小写统一）。

### 2026-12-30 · Task 2 已完成并上线生产（1-Click MCP 客户端安装器 + 动态查药 Prompt 沙盒）
- **协议级共享模块**：新建 `mcp-install.js`（UMD，浏览器与 Node 双端可测），按官方协议严格实现 Cursor Base64 深链（`cursor://anysphere.cursor-deeplink/mcp/install?name=...&config=...`）、VS Code URL 编码 JSON 深链（`vscode:mcp/install?{name,type:"http",url}`）、三模式配置生成（`OAuth` / `Bearer` / `Claude Desktop npx`）以及按药动态切换的 3 档 Prompt 沙盒（Full 74-field dossier / US vs CA/EU gap / Medicare IRA risk）。
- **全站三处入口打通**：
  1. 首页 `index.html` + `config.js`：Hero MCP 配置卡新增 `OAuth | Bearer | Claude npx` 切换、动态绑定当前 Tab 的 `Install in Cursor` / `Install in VS Code` 一键按钮及 2 步免费 Apify 额度提示；5 条服务端点行全部挂载直连 Cursor 安装按钮。
  2. `/drugs` 查询台与右侧预览抽屉（`drugs/index.html`、`drugs/screener.js`）：任意点开 571 款药的抽屉均自带该药专属 1-Click 安装与 3 档 Prompt 沙盒，底部 CTA 同步升级。
  3. 12 个重磅药详页：编写幂等脚本 `scripts/sync_dossier_installers.mjs` 批量同步 `/mcp-install.js` 与对应药物专属 `data-mcp-sandbox`。
- **自动化测试与视觉验收**：`node --test scripts/test_drug_index.mjs scripts/test_mcp_install.mjs` **12/12 PASS**（含全部 6 组服务端点 Cursor/VS Code 往返解码断言与 12 详页全检）；`look.mjs` 覆盖 `/`, `/drugs/`, `/drugs/?drug=xarelto`, `/drugs/ozempic/` 全部 5 视口 **0 `FIX`**，目检抓出并修复了 `.drug-cta-band` 样式层叠覆盖 `.drug-cta-sandbox` 导致的标题缩进问题及 320px 标题折行。

### 2026-12-31 · Task 3 已完成并上线生产（零 Cookie 第一方访问统计 + 全链路转化漏斗埋点）
- **第一方零 Cookie 埋点层**：新建 `analytics.js`（UMD，零 Cookie、零 `localStorage`/`sessionStorage`、零 IP 存储、不回传原始 URL/搜索词/药名，尊重 GPC 与 DNT 且 `/privacy` 路由静默），全站 17 个 HTML 入口页（含 `/`、`/drugs`、12 篇重磅药详页、`/sprint-debrief`、`/privacy`）统一挂载并从 `site.js` 剥离旧版重复内联计数；完整埋点覆盖 `visit`、`drug_search`（防抖搜索/快捷 chip/筛选/首页快查）、`drug_preview`（抽屉预览）、`locked_cta`（锁定 74 字段卡内转化点击）、`install_cursor`、`install_vscode`、`copy_config`、`copy_prompt`、`glama`、`apify`、`dataset_cta`、`github`、`outbound`，并支持 AI 搜索引擎来源识别（`chatgpt`、`perplexity`、`claude`、`glama`、`duckduckgo`、`bing`、`google` 等）与内置 `?debug_analytics=1` 暖纸胶囊调试浮层（默认折叠不遮挡交互，自动切入 `test` 模式不污染正式计数）。
- **Cloudflare D1 漏斗后端同步升级 + Vercel Analytics 桥接**：扩展 `conversion/worker.mjs` 与 `conversion/panel.js` 白名单（新增 `drugs`/`dossier`/`dataset` 页面类别、5 个 AI 搜索来源与 9 个 `labs.nsfc.app` 专属隔离事件）并经 `wrangler deploy` 上线；预置无 404 报错的 `window.va` Vercel Web Analytics 桥接（待你在浏览器登录 Vercel Dashboard 点击 Enable 后一步开启即可，不引入未开启时的 404 控制台报错）。
- **隐私政策诚实更新与验收**：更新 `/privacy`（新增第 4 节 Website Analytics & Funnel Counts 含 4 项零追踪事实卡、字段说明与 `?debug_analytics=1` 检验方法）；`node --test scripts/test_drug_index.mjs scripts/test_mcp_install.mjs scripts/test_analytics.mjs` **20/20 PASS**（含 65 条真实 `analytics.js → worker.mjs` 契约回放 `HTTP 204` + 断网/拦截器零异常容错），`conversion` 全部 4 套回归测试全绿；`look.mjs` 覆盖 `/privacy/`、`/drugs/?debug_analytics=1`、`/` 全部 5 视口 **0 `FIX`**。
