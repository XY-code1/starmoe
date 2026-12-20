# 贡献指南（CONTRIBUTING）

感谢你愿意改进星次元 · AI 电商智能体驾驶舱！本文说明如何本地开发、如何提交代码以及提交规范。

## 一、开发环境

- Node.js **22.5+**（需内置 `node:sqlite`）
- FFmpeg（本地视频渲染；可选）
- 推荐 VS Code + ESLint（项目未强制代码风格，但请保持与现有代码一致）

```bash
git clone <仓库地址>
cd star-moe
npm install
npm --prefix web install
cp .env.example .env 2>/dev/null || true   # 如有环境变量模板
npm run dev:server
npm run dev:web
```

## 二、开发流程

1. 在 Gitee 上 Fork 本仓库，或从主仓库创建 feature 分支。
2. 在本地完成修改，并为新功能补充或更新测试。
3. 提交前务必运行测试：

   ```bash
   npm run build        # 前端构建无错误
   npm run test:api     # 后端 API 冒烟测试
   npm run test:e2e     # 前端端到端测试
   ```

4. 确认通过后推送到你的分支，提交 Pull Request，并说明：
   - 改动动机与解决的问题
   - 实现方式
   - 测试方法与你本地的验证结果
   - 相关的 Issue 编号（如有）

## 三、提交信息规范

采用语义化提交（Conventional Commits）格式：

```
<type>(<scope>): <简短描述>

[可选正文]
[可选脚注]
```

常用 `type`：

| 类型 | 用途 |
| --- | --- |
| `feat` | 新增功能 |
| `fix` | 修复缺陷 |
| `docs` | 文档变更 |
| `style` | 样式/格式（不改变逻辑） |
| `refactor` | 重构（不改变行为） |
| `test` | 测试相关 |
| `chore` | 构建/依赖/杂项 |

示例：
- `feat(agent): 新增批量任务派发工具`
- `fix(analytics): 修复渠道占比四舍五入误差`
- `docs: 补充 FAQ 与本地部署说明`

## 四、代码约定

- 后端为 Node.js ESM（`.mjs`），前端为 TypeScript + React 18。
- 新增业务工具请同步更新 `server/agent.mjs` 的工具定义与 `README` 的工具数量说明。
- 新增页面请在 `web/src/App.tsx` 路由与侧边栏导航中登记。
- 不要在代码中硬编码密钥、令牌或个人路径；密钥一律通过「团队与设置」在运行期配置。
- 运行时数据写入 `data/`，该目录已被 `.gitignore` 忽略，请勿提交数据库或上传素材。

## 五、问题反馈

使用 Gitee Issue 反馈问题，并尽量提供：

- 操作系统与 Node.js 版本
- 复现步骤
- 期望行为 vs 实际行为
- 相关日志或截图

## 六、行为准则

请友善交流、尊重不同的观点。提交的内容需符合 MIT 许可证，确保你有权贡献相应代码。
