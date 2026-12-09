# 路线图

> 状态：草案，会随开发进展调整

| 阶段 | 目标 |
|---|---|
| **M0 骨架** | pnpm workspace、Core 与 Plugin Host、邮箱密码登录（含邮箱验证、通过邮件找回密码，发信抽象为 `Mailer` 接口）、组织/成员模型（owner、细粒度权限、权限组）、按组织安装和加载插件（`manifest.json`、依赖、激活）、REST + WebSocket 通道、Shell 的多列工作区和组织切换、`plugin-api` 类型包、迁移工具（control 库和插件共用）；`keeyl-admin create-superuser` 命令和最小的管理后台（含 TOTP）；Docker Compose 单机部署（开发环境同样用 Compose），`DockerOrchestrator` + gVisor |
| **M1 参考插件** | `chat-hub` 与 `calendar-hub`；内置本地聊天、本地日历两个数据源；跑通"多个插件互相协作"的完整流程 |
| **M2 真实接入** | 第一批真实数据源插件（例如 Google 日历、Slack、Lark），验证 `ctx.http.route`、`ctx.secrets` 等工具是否好用 |
| **M3 开发者体验** | CLI（create / dev / build / pack，`keeyl dev` 可用 `ProcessOrchestrator` 免装 Docker）、热重载、插件开发文档和模板 |
| **M3.5 多端客户端** | Tauri 2 原型验证（权限配置、手机端成熟度、Shell 的加载方式）；`ctx.native` / `ctx.fetch` 的原生实现；桌面端；核实 iOS 上架规则后再做手机端。M0 起 Shell 就按"会被装进外壳"的标准开发，先只做 Web |
| **M4 插件市场与 SaaS 上线** | 参考 VS Code 的插件市场：Registry、发布者、签名、审查流程、安装界面、远程下架；资源配额、组织删除流程（冷静期、数据导出期、彻底清除）和数据导出、Host 休眠与唤醒、计费、异地备份 |
| **以后** | SSO（Google 等）、owner 共同决策的可配置同意规则（如按人数过半、按股权，需有真实需求再做）、用户 TOTP 二次验证以及配套的登录风控（异常地点、异常设备检测）、迁移到 Kubernetes |
