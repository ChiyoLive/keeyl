# 整体架构

> 状态：设计中，尚未实现

## 技术栈

| 项 | 选择 | 理由 |
|---|---|---|
| 语言 | TypeScript（前后端统一） | 插件作者只需掌握一种语言，见 [0001](decisions/0001-full-stack-typescript.md) |
| 后端运行时 | Node.js（当前 Active LTS：26，由 pnpm 管理） | 生态兼容性最好，见 [0002](decisions/0002-node-runtime.md) |
| 仓库管理 | pnpm workspace（monorepo） | 核心、SDK、官方插件放在同一个仓库里一起开发 |
| 数据库 | PostgreSQL 19（容器镜像 `postgres:19`） | 控制面和租户数据都用它，见 [0006](decisions/0006-postgres-tenant-storage.md) 和 [0019](decisions/0019-postgres-19-no-redis.md) |
| 数据库访问 | 手写 SQL + 自己的迁移工具，不用 ORM | 充分使用 PostgreSQL 的功能，Core 和插件共用一套迁移工具，见 [0016](decisions/0016-own-migration-tool-no-orm.md) 和 [数据库迁移](migrations.md) |
| 客户端 | Web 应用 + Tauri 2 薄外壳（暂定） | 同一份 Shell 和插件代码运行在 Web、桌面、手机三端，见 [0007](decisions/0007-web-shell-with-thin-native-wrappers.md) 和 [多端客户端](clients.md) |
| 前后端通信 | REST + WebSocket | 最通用，见 [0008](decisions/0008-rest-and-websocket.md) 和 [前后端通信](protocol.md) |
| 部署 | 起步用单机 Docker Compose，按可迁移到 Kubernetes 的方式设计 | 控制早期成本，见 [0011](decisions/0011-docker-first-kubernetes-ready.md) 和 [基础设施与部署](infrastructure.md) |
| 组织容器隔离 | gVisor（从第一天起） | 运行互不认识的公司的代码，见 [0011](decisions/0011-docker-first-kubernetes-ready.md) |
| 文件存储 | S3 接口（起步用 RustFS） | 便于以后换成云存储，见 [0015](decisions/0015-rustfs-object-storage.md) |
| 任务队列 | pg-boss，不引入 Redis | 少一个要运维的服务，见 [0019](decisions/0019-postgres-19-no-redis.md) |
| 服务器系统 | Ubuntu 26.04 LTS | 见 [0019](decisions/0019-postgres-19-no-redis.md) |

具体的库和工具（Hono、ws、pg、Kysely、Zod、React + Vite、tsdown、Vitest、Biome）见 [0018](decisions/0018-toolchain-and-libraries.md)。

## 层级与租户模型

```
实例（Instance）      运营这套 SaaS 的一方，由内部管理账号（super user / admin）管理，见 auth.md
 └─ 组织（Org）        一家公司。插件安装、数据、计费的边界
     ├─ 成员（Member）  用户在该组织中的身份：owner 或普通成员，能做什么由细粒度权限决定（见 org-permissions.md）
     └─ 小组（Team）    （以后）用于让插件只对部分成员开放
用户（User）           全局账号，可以加入多个组织
```

- 没有单独的"个人模式"。个人使用时，创建一个只有自己的组织。
- 决策背景见 [0005](decisions/0005-multi-org-saas.md)。

## 控制面与数据面

```
┌──────────────── 控制面（Control Plane）────────────────┐
│ Core：账号、组织、成员、角色、插件安装记录、计费          │
│ 网关：识别用户和当前组织，把请求转发到对应组织的 Host      │
│ 控制面数据库：只有 Core 能访问，插件永远碰不到            │
└──────────┬───────────────────────────┬───────────────┘
           │ RPC（带身份信息）           │ RPC
┌──────────▼────────────┐   ┌──────────▼────────────┐
│ Org A 的隔离环境（容器）│   │ Org B 的隔离环境（容器）│
│  Plugin Host           │   │  Plugin Host           │
│   chat-hub ◀ slack     │   │   chat-hub ◀ lark      │
│  Org A 的数据存储       │   │  Org B 的数据存储       │
└───────────────────────┘   └───────────────────────┘
          数据面（Data Plane）：每个组织一份
```

- **控制面**保存平台本身的数据。Plugin Host 所在的环境里**没有控制面数据库的连接信息**，只能通过 Core 提供的 RPC 接口读取有限的信息（比如当前组织的成员列表），Core 会对每次调用校验身份和权限。
- **数据面**每个组织一份：一个运行在容器（或更强隔离环境）里的 Plugin Host，加上这个组织专属的数据存储。
- **组织内部**，所有插件（组织插件和被允许的个人插件）跑在同一个 Plugin Host 里，可以直接互相调用 JS 对象。
- **组织之间**是运行环境级别的隔离。
- 插件代码在实例层按"版本 + 哈希"只存一份，但安装是组织级的，每个组织可以锁定不同的版本。
- 空闲组织的 Plugin Host 会被休眠，有请求或定时任务时再唤醒。

## 数据存储

决策背景见 [0006](decisions/0006-postgres-tenant-storage.md)。

```
PostgreSQL 集群
├─ 数据库 control                    控制面，只有 Core 能连接
│   └─ 账号、组织、成员、插件安装记录、计费、"组织 → 集群"映射表……
└─ 数据库 tenants                    租户数据
    ├─ schema t_<orgA>_<chat-hub>   ┐
    ├─ schema t_<orgA>_<slack>      ┘ 属于 orgA 的角色
    ├─ schema t_<orgB>_<chat-hub>   ← 属于 orgB 的角色
    └─ ...
```

- **每个组织一个 PostgreSQL 角色**。组织之间的隔离由角色权限保证：角色只拥有本组织的 schema，对 `control` 数据库和其他组织的 schema 没有任何权限。
- 角色不是超级用户，不能建数据库，不能安装扩展；设有连接数上限和 `statement_timeout`。
- **每个"组织 × 插件"一个 schema**，在插件第一次使用存储时才创建。插件之间因此不会撞表名，卸载、统计用量、迁移都可以按 schema 处理。
- 同一组织的插件共用组织角色，所以**可以互相读取对方的 schema**，符合"组织内部自由"的原则。
- schema 名使用不透露信息的 ID，因为任何角色都能从系统目录里看到其他 schema 的名字。
- 控制面保存"组织 → 数据所在集群和数据库"的映射。集群放满了就开新集群，大客户可以迁到专属的数据库或集群。
- PostgreSQL 不能按 schema 限制磁盘空间，由平台监控用量，超出配额时限制写入。
- `control` 库一律硬删除，修改和删除由通用触发器自动记录到每张表的 `<表名>_history`。详见 [数据库约定](database-conventions.md)。

## 插件能碰到什么数据

| 数据 | 插件能否访问 |
|---|---|
| 控制面数据库（账号、组织、计费） | **不能**。组织角色没有连接权限，只能通过 Core 的 RPC 读取被允许的部分 |
| 自己的 schema（`ctx.storage`、`ctx.db`） | 能，可以自由建表和读写 |
| 本组织其他插件的 schema | 能（组织内部不做强制隔离），例如 `SELECT * FROM <chat-hub 的 schema>.messages` |
| 其他组织的任何数据 | **不能**（运行环境隔离） |
| 外部服务、插件自己连接的外部数据库 | 能，网络访问不受限（平台内网除外） |

## 核心的职责

1. **账号与租户管理**：用户注册登录、内部管理账号和管理后台（见 [账号、登录与管理后台](auth.md)），以及组织、成员、角色、组织策略。
2. **插件加载**：解析清单，解析插件之间的依赖，按组织安装、激活、停用插件，开发模式下热重载。
3. **Plugin Host 编排**：为每个组织创建、唤醒、休眠、回收隔离环境。
4. **插件间通信**：获取其他插件导出的 API，全局事件（都在组织内部）。
5. **扩展点**：插件可以贡献视图、命令、设置项，也可以定义新的扩展点。
6. **界面外壳（Shell）**：多列工作区、组织切换。Shell 是 Web 应用，同时运行在浏览器和桌面、手机的原生外壳里（见 [多端客户端](clients.md)）。
7. **前后端通道**：通过 REST 和 WebSocket，插件的前端部分调用它自己的后端部分，并带上用户身份（见 [前后端通信](protocol.md)）。
8. **可选的便利工具**：组织级和个人级的存储、凭据存储、HTTP 路由、定时任务、日志。

核心**不负责**：任何第三方服务的接入、OAuth 流程、数据同步策略、业务数据模型。

## 仓库结构（计划）

```
packages/
  core/          # 控制面：账号与登录、租户管理、插件管理、网关、Host 编排、keeyl-admin 服务器命令
  plugin-host/   # 数据面：在组织的隔离环境里运行插件
  shell/         # 前端外壳（Web 应用）：多列工作区、组织切换、视图加载、ctx.native / ctx.fetch 的 Web 实现
  plugin-api/    # definePlugin、ctx 的类型定义（插件作者唯一必需的依赖）
  cli/           # 插件开发工具：create / dev / build / pack / publish
apps/
  native/        # Tauri 2 外壳（桌面端和手机端）：加载 Shell，实现 ctx.native 的原生部分
  admin/         # 内部管理后台（Web 应用）
deploy/
  compose/       # 单机 Docker Compose 配置
plugins/
  chat-hub/      # 官方参考实现（普通插件）
  calendar-hub/
  example-slack/ # 示例数据源插件
```

npm 包的 scope 是 `@keeyl/`，命令行工具是 `keeyl`（开发者用）和 `keeyl-admin`（服务器上的管理命令）。见 [0020](decisions/0020-product-name-keeyl.md)。
