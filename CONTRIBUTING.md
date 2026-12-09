# 参与贡献

感谢你对 run-a-company 的关注！

本文件是**面向开发者**的入口。面向使用者的说明请看 [README.md](README.md)。

> 项目目前处于早期设计阶段，下面的很多内容还只是设计，尚未实现。文档中会标注状态。

## 先读这些

| 文档 | 内容 |
|---|---|
| [项目愿景](contributing/vision.md) | 这个软件要解决什么问题，不做什么 |
| [整体架构](contributing/architecture.md) | 技术栈、进程模型、仓库结构 |
| [插件系统](contributing/plugin-system.md) | 插件格式、生命周期、`ctx` API、插件之间如何协作 |
| [多端客户端](contributing/clients.md) | Web、桌面、手机三端的结构，前后端职责划分，`ctx.native` / `ctx.fetch` |
| [前后端通信](contributing/protocol.md) | REST 和 WebSocket 的约定、路径、认证 |
| [账号、登录与管理后台](contributing/auth.md) | 用户登录、内部管理账号（super user / admin）、TOTP、审计日志 |
| [数据库约定](contributing/database-conventions.md) | control 库的建表约定、硬删除、`_history` 变更历史、彻底清理 |
| [数据库迁移](contributing/migrations.md) | 不用 ORM，Core 和插件共用的迁移工具、插件升级流程 |
| [组织内的权限](contributing/org-permissions.md) | owner 与共同决策、按功能逐项授权、权限组、插件自定义权限 |
| [组织的删除与数据导出](contributing/org-lifecycle.md) | 7 天冷静期、30 天数据导出期、彻底清除、数据导出 |
| [信任与审查模型](contributing/trust-model.md) | 组织内部自由、组织之间隔离，安全靠什么保证 |
| [插件市场](contributing/market.md) | 参考 VS Code 的插件市场 |
| [基础设施与部署](contributing/infrastructure.md) | 单机 Docker、gVisor、为迁移 Kubernetes 做的准备 |
| [路线图](contributing/roadmap.md) | 分阶段计划 |
| [设计决策记录](contributing/decisions/) | 每个重要决定的背景、选项和理由 |

## 文档约定

- 所有面向开发者的文档都放在 `contributing/` 目录下。`README.md` 只写给使用者看。
- **新增或修改设计时，请同步更新文档**：
  - 改动了某个子系统的设计，就更新对应的文档（如 `plugin-system.md`）。
  - 做了一个**有取舍的决定**（选了 A 而没有选 B），就在 `contributing/decisions/` 下新增一条决策记录。格式参照 [decisions/README.md](contributing/decisions/README.md)。
  - 新增文档时，在上面的表格中加上链接。
- 已有的决策记录不删除。如果决定被推翻，新写一条记录，并把旧记录的状态改为「已被 XXXX 取代」。

## 开发环境

> 待补充：monorepo 骨架搭好后在这里写安装、启动、测试的步骤。

- 运行时：Node.js
- 包管理：pnpm workspace（版本见根目录 `package.json` 的 `packageManager` 字段）
- 语言：TypeScript（全栈）
- 本地开发统一用 Docker Compose 启动所有服务。在 Windows 上请把仓库放在 WSL2 的文件系统里，否则热重载会失效。详见 [基础设施与部署](contributing/infrastructure.md#开发环境)。

## 许可证与提交签名

- 本项目使用 [Apache License 2.0](LICENSE)。你提交的贡献同样以 Apache-2.0 授权。见 [0014](contributing/decisions/0014-apache-2-and-dco.md)。
- 我们使用 [DCO](https://developercertificate.org/)（Developer Certificate of Origin），不需要签署 CLA。每个提交都要带上签名行，表示你有权以本项目的许可证提交这些代码：

  ```bash
  git commit -s -m "..."
  # 会在提交信息末尾加上：Signed-off-by: 你的名字 <你的邮箱>
  ```
