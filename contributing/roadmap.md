# 路线图

> 状态：草案，会随开发进展调整

| 阶段 | 目标 |
|---|---|
| **M0 骨架** | pnpm workspace、Core 与 Plugin Host、账号/组织/成员模型、按组织安装和加载插件（清单、依赖、激活）、Shell 的多列工作区和组织切换、`plugin-api` 类型包。此阶段每个组织一个独立进程即可，容器隔离放到 M4 之前 |
| **M1 参考插件** | `chat-hub` 与 `calendar-hub`；内置本地聊天、本地日历两个数据源；跑通"多个插件互相协作"的完整流程 |
| **M2 真实接入** | 第一批真实数据源插件（例如 Google 日历、Slack、Lark），验证 `ctx.http.route`、`ctx.secrets` 等工具是否好用 |
| **M3 开发者体验** | CLI（create / dev / build / pack）、热重载、插件开发文档和模板 |
| **M4 插件市场与 SaaS 上线** | Registry、签名、审查流程、安装界面、远程下架；组织级容器隔离、资源配额、Host 休眠与唤醒、计费 |
