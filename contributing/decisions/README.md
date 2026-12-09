# 设计决策记录

这里记录项目中**有取舍的重要决定**：为什么选了 A 而不是 B。目的是让后来的贡献者明白当时的背景，避免反复讨论同一个问题。

## 规则

- 文件名：`NNNN-简短英文标题.md`，编号递增。
- 已有的记录不删除。决定被推翻时，新写一条记录，并把旧记录的状态改为「已被 NNNN 取代」。
- 新增记录后，在下面的列表中加上一行。

## 模板

```markdown
# NNNN. 标题

- 状态：提议 / 已采纳 / 已被 NNNN 取代
- 日期：YYYY-MM-DD

## 背景
## 考虑过的选项
## 决定
## 影响
```

## 列表

| 编号 | 标题 | 状态 |
|---|---|---|
| [0001](0001-full-stack-typescript.md) | 全栈 TypeScript，用 pnpm workspace 管理 | 已采纳 |
| [0002](0002-node-runtime.md) | 核心运行时用 Node.js，不用 Rust 嵌入 Deno | 已采纳 |
| [0003](0003-freedom-over-sandboxing.md) | 自由度优先，不在代码层面对插件做沙箱 | 已采纳，被 0005 部分修订 |
| [0004](0004-minimal-core.md) | 核心不感知具体服务，业务领域由插件定义 | 已采纳 |
| [0005](0005-multi-org-saas.md) | 多组织 SaaS：组织内部自由，组织之间隔离 | 已采纳 |
| [0006](0006-postgres-tenant-storage.md) | 租户数据存储：PostgreSQL，每个组织一个角色，每个"组织 × 插件"一个 schema | 已采纳 |
| [0007](0007-web-shell-with-thin-native-wrappers.md) | 多端：Shell 是 Web 应用，桌面端和手机端用薄外壳（暂定 Tauri 2） | 已采纳（Tauri 待验证） |
| [0008](0008-rest-and-websocket.md) | 前后端通信只用 REST 和 WebSocket | 已采纳 |
| [0009](0009-manifest-and-market.md) | 插件包参考 Chrome 扩展，插件市场参考 VS Code | 已采纳 |
| [0010](0010-auth-and-staff-accounts.md) | 用户使用邮箱和密码登录并验证邮箱；内部管理账号单独设计，super user 只能在服务器上创建 | 已采纳 |
| [0011](0011-docker-first-kubernetes-ready.md) | 起步用单机 Docker，按可迁移到 Kubernetes 的方式设计；gVisor 从第一天起启用 | 已采纳，被 0015 部分修订 |
| [0012](0012-row-history-in-control-db.md) | control 库硬删除，修改和删除由通用触发器记录到每张表的 `_history` 表 | 已采纳 |
| [0013](0013-capability-based-org-permissions.md) | 组织内按功能逐项授权，多 owner 重大操作走共同决策，职位交给插件 | 已采纳 |
| [0014](0014-apache-2-and-dco.md) | 使用 Apache-2.0 许可证，贡献使用 DCO 签名 | 已采纳 |
| [0015](0015-rustfs-object-storage.md) | 自建对象存储用 RustFS，不用 MinIO | 已采纳 |
| [0016](0016-own-migration-tool-no-orm.md) | 不使用 ORM，平台提供自己的迁移工具，Core 和插件共用 | 已采纳 |
| [0017](0017-org-deletion-and-export.md) | 删除组织：7 天冷静期 + 30 天数据导出期，提前执行需所有 owner 同意 | 已采纳 |
| [0018](0018-toolchain-and-libraries.md) | 工具链与基础库选型 | 已采纳 |
| [0019](0019-postgres-19-no-redis.md) | 使用 PostgreSQL 19，服务器用 Ubuntu 26.04 LTS，不引入 Redis | 已采纳 |
| [0020](0020-product-name-keeyl.md) | 产品名定为 Keeyl（中文名：行舟） | 已采纳 |
| [0021](0021-git-branching-and-release.md) | 在 main 上开发，squash 合并，tag 发布，release 分支做补丁 | 已采纳 |
