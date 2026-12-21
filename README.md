# 星次元 · AI 电商智能体驾驶舱（STARMOE）

> 开源的 AI 电商运营自动化工作台：把一个能自主调用 20 个业务工具的大模型智能体「小星」，与运营策划、内容创作、视频剪辑、商品管理、素材管理、数据分析、智能客服、任务协同整合进同一个 Web 驾驶舱，并支持手机扫码遥控。开箱即用、可离线运行、可接入 DeepSeek 等 OpenAI 兼容大模型。

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![Node.js 22.5+](https://img.shields.io/badge/Node.js-22.5%2B-green.svg)](https://nodejs.org/)
[![React 18](https://img.shields.io/badge/React-18-blue.svg)](https://react.dev/)

---

## 运行界面

以下为 STARMOE 实际运行截图。点击图片可查看大图。

| 驾驶舱 | 智能体中心 |
| :---: | :---: |
| [![驾驶舱](docs/screenshots/dashboard.png)](docs/screenshots/dashboard.png) | [![智能体中心](docs/screenshots/agent-center.png)](docs/screenshots/agent-center.png) |
| 查看销售、订单、运营指标和近期任务。 | 向「小星」提出运营目标，查看可调用工具和执行记录。 |

| 运营策划 | 内容中心 |
| :---: | :---: |
| [![运营策划](docs/screenshots/campaigns.png)](docs/screenshots/campaigns.png) | [![内容中心](docs/screenshots/content.png)](docs/screenshots/content.png) |
| 策划营销活动、拆解任务并跟踪进度。 | 生成、管理文案与短视频脚本，并安排发布。 |

| 视频工坊 | 商品中心 |
| :---: | :---: |
| [![视频工坊](docs/screenshots/video.png)](docs/screenshots/video.png) | [![商品中心](docs/screenshots/products.png)](docs/screenshots/products.png) |
| 制作短视频分镜、预览并管理渲染任务。 | 维护商品信息、库存和上下架状态。 |

| 素材中心 | 数据分析 |
| :---: | :---: |
| [![素材中心](docs/screenshots/assets.png)](docs/screenshots/assets.png) | [![数据分析](docs/screenshots/analytics.png)](docs/screenshots/analytics.png) |
| 集中管理图片、视频和其他运营素材。 | 查看销售趋势、渠道表现与经营指标。 |

| 智能客服 | 任务中心 |
| :---: | :---: |
| [![智能客服](docs/screenshots/service.png)](docs/screenshots/service.png) | [![任务中心](docs/screenshots/tasks.png)](docs/screenshots/tasks.png) |
| 处理客户消息、查看会话并辅助回复。 | 分配运营任务，按状态跟踪待办与进度。 |

| 团队与设置 | 手机遥控 |
| :---: | :---: |
| [![团队与设置](docs/screenshots/settings.png)](docs/screenshots/settings.png) | [![手机遥控](docs/screenshots/mobile.png)](docs/screenshots/mobile.png) |
| 管理团队成员、店铺资料及系统配置。 | 手机扫码配对后，可查看商品、处理任务并调用小星。 |

## 一、项目简介

**星次元 · AI 电商智能体驾驶舱**（STARMOE）是一套面向电商团队的企业级 Web 应用。它把电商日常经营涉及的**运营策划、内容创作、短视频生产、商品上下架、素材管理、经营数据分析、智能客服与团队协作**统一到一个驾驶舱界面中，并由一个具备工具调用（Function Calling）能力的 AI 智能体统一驱动。

它解决的核心问题是：电商运营的动作分散在多个工具和表格里，重复劳动多、数据不连通。星次元把这些动作抽象成 **20 个可被大模型调用的业务工具**，让「一句话下达目标」成为可能——例如对小星说「为双十一策划一场活动并拆解任务」，它会自动生成方案、写入内容日历、派发任务；说「把滞销商品做一轮种草」，它会自动选品、写文案、生成分镜。

系统内置**本地智能引擎**（规则规划器 + 模板生成），无需任何密钥、离线即可完整体验所有 AI 功能；同时支持接入 **DeepSeek、通义千问、Kimi、智谱、硅基流动、OpenAI** 等任意 OpenAI 兼容大模型，由模型自主规划并调用工具完成多步任务，请求失败时自动降级回本地引擎。

> 关键词：AI 电商、电商智能体、电商运营自动化、AI 客服、AI 内容创作、AI 视频工坊、经营数据分析、Function Calling、大模型应用、电商驾驶舱、开源电商系统。

---

## 二、功能与使用场景

左侧「驾驶舱导航」分为 5 组共 11 个页面：

| 分组 | 页面 | 能力 |
| --- | --- | --- |
| 总览 | **驾驶舱** | 今日经营 KPI、销售走势、AI 经营洞察、进行中活动作战室、待办任务、AI 团队、热销商品、内容排期、素材概览 |
| AI 中枢 | **智能体中心** | 与小星对话下达目标，自主拆解步骤并调用 20 个工具执行；查看可用工具与历史运行记录 |
| 增长运营 | **运营策划** | 节日日历（15 个节日倒计时）、一句话生成完整活动方案（主题/目标/人群/主推货品/三阶段/渠道打法/内容日历/任务拆解/预算/KPI/风险），保存并一键派发任务 |
| | **内容中心** | AI 创作台（种草笔记、短视频脚本、直播话术、朋友圈、公众号、商品标题等 × 多渠道 × 多语气）、内容库管理、排期日历、发布状态流转 |
| | **视频工坊** | AI 策划分镜 → 自动匹配素材库图片/BGM → 剪辑台（时间线、运镜、主题色、时长）→ 本地 FFmpeg / 即梦 AI / Vidu 云端渲染，成片预览与下载 |
| | **商品中心** | 商品 CRUD、搜索筛选、批量上下架/删除、低库存预警、AI 选品策划并一键创建草稿 |
| | **素材中心** | 拖拽/点击批量上传图片、视频、音频、PDF、文档，标签与重命名、在线预览、下载，自动进入视频工坊与内容中心素材池 |
| 客户与数据 | **数据分析** | GMV/订单/客单价/退款率等 KPI、销售趋势、渠道占比、转化漏斗、品类结构、热销 TOP、客户之声（情绪/意图/高频问题/知识库命中）、AI 经营洞察并可一键生成任务、导出 CSV 报告、导入外部 CSV |
| | **智能客服** | 客服工作台（会话列表、消息气泡、知识库命中建议、AI 回复、转人工/交回 AI/结束、模拟客户消息触发自动接待）、知识库 CRUD 与启用开关 |
| | **任务中心** | 看板拖拽 + 列表双视图、按模块/负责人/优先级筛选、新建/编辑/删除、状态流转、AI 自动排期（扫描低库存、未排期内容、活动、客户问题自动派发） |
| 系统 | **团队与设置** | AI 引擎配置与连接测试、视频渲染引擎配置与检查、店铺信息、团队成员管理、审计日志 |

### 典型使用场景

- **电商运营 / 店长**：每天早上在驾驶舱看经营 KPI 与 AI 洞察；用一句话让小星生成节日活动方案并自动派发任务给团队。
- **内容运营**：批量生成小红书 / 抖音 / 公众号文案，编排发布日历，跟踪内容状态。
- **短视频团队**：AI 策划分镜后自动套用素材库图片与 BGM，用本地 FFmpeg 或云端引擎批量出片。
- **客服主管**：在客服工作台查看知识库命中建议，AI 自动接待常见问题，复杂会话一键转人工。
- **数据分析师**：查看渠道占比、转化漏斗、客户之声，导出 CSV 报告，或用自然语言让 AI 给出经营建议。

### 手机扫码遥控

1. 点击顶栏「手机遥控」或侧边栏底部按钮，生成二维码（30 分钟有效，每次操作自动续期）。
2. 手机与电脑连接同一 Wi-Fi，扫码（或打开弹窗中的链接 `http://<局域网IP>:11217/m?token=...`）进入手机端。
3. 手机端 5 个标签页：**遥控**（KPI、切换桌面端页面、快捷操作、生成内容、启动渲染）、**小星**（手机端直接给 AI 下指令）、**商品**（上下架）、**任务**（新建与状态流转）、**客服**（AI 回复 / 手动回复）。
4. 手机操作通过 WebSocket 实时同步到电脑端：自动跳转页面、刷新数据、弹出提示。

---

## 三、安装与运行

### 环境要求

- **Node.js 22.5+**（需内置 `node:sqlite`，启动脚本会检查版本）
- **FFmpeg**（本地视频渲染用；缺少时视频工坊仍可策划分镜，但无法合成 MP4，云端引擎不受影响）
- 可选：任意 OpenAI 兼容大模型的 API Key（不配置也能用本地引擎）

### 一键启动

| 方式 | 操作 |
| --- | --- |
| Windows | 双击根目录的 **`启动星次元驾驶舱.lnk`**（双击后自动启动服务并打开浏览器；命令行窗口最小化）。可用 `node scripts/make-icon.mjs`、`node scripts/make-shortcut.mjs` 重建图标与快捷方式 |
| 命令行 | `npm start`（等价于 `node scripts/start.mjs`） |
| macOS / Linux | `bash start.sh` |

启动脚本会自动完成：检查 Node 版本 → 首次运行自动安装前后端依赖 → 缺少构建产物时自动构建前端 → 启动服务并自动打开浏览器。

- 本机访问：`http://localhost:11217`
- 局域网 / 手机访问：`http://<电脑局域网IP>:11217`（启动日志会打印实际地址，如 `http://192.168.1.10:11217`）
- 首次启动自动初始化演示数据（商品、素材、内容、活动、任务、客服会话、30 天订单与视频成片）
- 常用参数：`node scripts/start.mjs --port 9000 --no-open`；`node scripts/setup.mjs` 仅做环境准备与构建
- 数据目录：默认 `./data`（SQLite 数据库、上传素材、渲染成片），可用环境变量 `DATA_DIR` 指定

### 从源码开发

```bash
git clone <仓库地址>
cd star-moe
npm install
npm --prefix web install
npm run dev:server     # 后端 :11217
npm run dev:web        # 前端 :5173（Vite 代理 /api /ws 到后端）
```

---

## 四、AI 引擎说明

系统内置**双引擎**，无需任何配置即可完整体验：

- **本地智能引擎（默认）**：规则规划器 + 模板生成，所有 AI 功能（活动策划、文案创作、分镜、选品、洞察、客服回复、智能体自主执行）均可在离线状态使用。
- **OpenAI 兼容大模型**：在「团队与设置 → AI 引擎」选择「接入大模型」，填写 Base URL、模型名与 API Key（内置 DeepSeek / 通义千问 / Kimi / 智谱 / 硅基流动 / OpenAI 预设），保存并启用后，小星会通过 Function Calling 自主调用 20 个业务工具完成多步任务；若大模型请求失败会自动降级到本地引擎。

### 视频云端渲染

「团队与设置 → 视频渲染」可配置：

- **本地引擎**：FFmpeg 逐帧合成，支持 9:16 / 16:9 / 1:1 / 4:3、6 种主题、4 种运镜。
- **即梦 AI（火山方舟）**：填写 API Key、Base URL（默认 `https://ark.cn-beijing.volces.com/api/v3`）与模型（默认 `doubao-seedance-1-0-pro-250528`）。
- **Vidu**：填写 API Key、Base URL（默认 `https://api.vidu.cn`）与模型（默认 `viduq1`）。

未配置密钥时选择云端引擎会给出明确提示，并可在渲染弹窗中一键切换本地引擎重试。

---

## 五、测试与验证

项目自带两套自动化测试，均使用独立数据目录（`data-test` / `data-e2e`），不会污染正式数据：

```bash
npm run test:api   # 后端 API 全量冒烟测试（84 项：REST 接口 + 本地渲染 + 智能体 + 手机遥控指令）
npm run test:e2e   # 前端端到端交互测试（Playwright：逐页点击、表单、上传、AI 生成、看板流转、设置、手机端遥控与 WebSocket 联动）
```

E2E 会自动寻找本机 Chromium / Chrome（Playwright 缓存目录或系统安装目录），也可用 `CHROME_PATH` 指定浏览器路径。

---

## 六、技术栈与目录结构

- 后端：Node.js 22 + Express 4 + `node:sqlite` + `ws` + `multer` + `sharp` + `pdfkit` + `qrcode` + FFmpeg
- 前端：React 18 + TypeScript + Vite 6 + React Router 6 + Recharts + lucide-react

```
├─ start.bat / start.sh            一键启动入口
├─ scripts/
│  ├─ start.mjs                    启动脚本（自检依赖、构建、拉起服务、打开浏览器）
│  ├─ setup.mjs                    环境准备脚本
│  ├─ smoke-test.mjs               API 冒烟测试（84 项）
│  ├─ e2e-test.mjs                 前端 E2E 测试（44 项）
│  ├─ make-icon.mjs                生成应用图标（ICO / PNG）
│  └─ make-shortcut.mjs            生成 Windows 桌面快捷方式
├─ server/
│  ├─ index.mjs                    REST API + 静态托管 + WebSocket（手机遥控）
│  ├─ db.mjs                       数据库结构与设置
│  ├─ seed.mjs                     演示数据
│  ├─ ai.mjs                       本地智能引擎 / 大模型适配 / 内容与策划生成
│  ├─ agent.mjs                    智能体工具集（20 个工具）与执行循环
│  ├─ analytics.mjs                经营分析与看板聚合
│  ├─ render.mjs                   本地 FFmpeg 渲染 + 即梦 / Vidu 云端适配
│  └─ art.mjs                      SVG 插画与视觉素材生成
├─ web/
│  ├─ src/pages/                   11 个业务页面 + 手机端 Mobile
│  ├─ src/components/              Layout、AgentChat、Mascot、通用 UI
│  ├─ src/styles.css               视觉设计系统（琥珀金 · 黑金科技风 + 响应式）
│  └─ vite.config.ts               开发代理配置
├─ data/                           运行时数据（自动生成，已忽略）
├─ LICENSE                         MIT 开源许可证
└─ CONTRIBUTING.md                 贡献指南
```

---

## 七、常见问题（FAQ）

**Q1：星次元是免费的吗？需要付费 API 吗？**
A：项目以 MIT 许可证开源，可免费使用与二次开发。默认使用内置本地引擎，不需要任何付费 API。只有当你主动选择接入大模型或云端视频渲染时，才需要相应的 API Key（费用由对应服务商收取）。

**Q2：没有大模型 API Key 能用吗？能离线运行吗？**
A：可以。系统默认使用本地智能引擎，活动策划、文案、分镜、选品、洞察、客服回复与智能体执行都能离线运行。接入大模型只是可选增强。

**Q3：为什么启动报错「需要 Node.js 22.5+」？**
A：系统使用了 Node.js 内置的实验性 `node:sqlite`，该能力从 Node 22.5 开始提供。请升级 Node 后重试。

**Q4：视频工坊无法合成 MP4 怎么办？**
A：请确认本机已安装 FFmpeg 并加入 PATH。未安装时仍可策划分镜，或改用即梦 / Vidu 云端引擎渲染。

**Q5：手机扫码连不上怎么办？**
A：确保手机与电脑连接同一 Wi-Fi，且电脑防火墙允许 11217 端口的入站连接。二维码 30 分钟有效，过期后重新生成即可。

**Q6：数据会上传到外部吗？**
A：默认不会。数据库与素材都保存在本地 `./data` 目录，本地引擎与本地渲染全程不出网。仅在你主动配置云端大模型 / 云端视频引擎时，相关请求才会发送到对应服务商。

**Q7：如何备份数据？**
A：复制整个 `./data` 目录即可（含 SQLite 数据库、上传素材与成片）。可用 `DATA_DIR` 环境变量把数据目录改到其它位置。

**Q8：如何参与开发或报告问题？**
A：见 [CONTRIBUTING.md](./CONTRIBUTING.md)，可通过 Gitee Issue 反馈问题或提交 Pull Request。

---

## 八、贡献

欢迎参与改进星次元。详细的开发流程、提交规范与测试要求见 [CONTRIBUTING.md](./CONTRIBUTING.md)。

---

## 九、许可证

本项目基于 [MIT License](./LICENSE) 开源，可自由使用、修改与分发，但需保留版权声明。

