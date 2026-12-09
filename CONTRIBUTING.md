# 参与贡献

感谢你对 Keeyl（行舟）的关注！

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
| [分支、合并与发布流程](contributing/git-workflow.md) | 在 main 上开发、squash 合并、tag 发布、release 分支、仓库保护设置 |
| [设计决策记录](contributing/decisions/) | 每个重要决定的背景、选项和理由 |

## 文档约定

- 所有面向开发者的文档都放在 `contributing/` 目录下。`README.md` 只写给使用者看。
- **新增或修改设计时，请同步更新文档**：
  - 改动了某个子系统的设计，就更新对应的文档（如 `plugin-system.md`）。
  - 做了一个**有取舍的决定**（选了 A 而没有选 B），就在 `contributing/decisions/` 下新增一条决策记录。格式参照 [decisions/README.md](contributing/decisions/README.md)。
  - 新增文档时，在上面的表格中加上链接。
- 已有的决策记录不删除。如果决定被推翻，新写一条记录，并把旧记录的状态改为「已被 XXXX 取代」。

## 开发环境

### 需要安装的东西

- [pnpm](https://pnpm.io/installation)（版本见根目录 `package.json`）。**不需要单独安装 Node.js**：pnpm 会按 `devEngines.runtime` 自动下载 Node 26。
- Docker（Windows / macOS 上用 Docker Desktop）。
- 在 Windows 上，请把仓库放在 **WSL2 的文件系统**里，否则容器里的热重载会失效（见 [基础设施与部署](contributing/infrastructure.md#开发环境)）。

### 启动

```bash
pnpm install   # 安装本机的工具链（类型检查、lint、测试用）
pnpm dev       # 用 Docker Compose 启动 postgres、rustfs、core
```

启动后：

| 地址 | 内容 |
|---|---|
| http://localhost:3000/healthz | core 的存活检查 |
| http://localhost:3000/readyz | core 的就绪检查（会检查数据库） |
| `postgres://keeyl:keeyl-dev@localhost:5432/control` | control 库（还有一个 `tenants` 库） |
| http://localhost:9001 | RustFS 控制台（账号密码见 `deploy/compose/dev.env`） |

- core 在容器里运行源码，修改代码后自动重启；每次启动前会先执行 control 库的迁移。
- `pnpm dev:down` 停止所有服务。要清空数据库，执行 `pnpm dev:down -v`。
- 容器里的依赖装在 Docker 卷里，和本机的 `node_modules` 分开。新增 workspace 包时，要在 `deploy/compose/compose.dev.yaml` 里给它的 `node_modules` 加一个卷。

### 常用命令

```bash
pnpm lint        # Biome 检查
pnpm format      # Biome 自动修复和格式化
pnpm typecheck   # 所有包的类型检查
pnpm test        # 所有测试
pnpm build       # 构建所有包
```

需要数据库的测试（迁移工具、`_history`），只在设置了 `TEST_DATABASE_URL` 时运行，否则跳过。先 `pnpm dev`，再：

```bash
# bash
TEST_DATABASE_URL=postgres://keeyl:keeyl-dev@localhost:5432/control pnpm test
```

```powershell
# PowerShell
$env:TEST_DATABASE_URL = "postgres://keeyl:keeyl-dev@localhost:5432/control"; pnpm test
```

测试会在临时 schema 里运行，结束后删除，不影响开发数据。

### 仓库结构

```
packages/
  core/       控制面 + 网关（Hono）。migrations/ 里是 control 库的迁移
  migrate/    迁移工具，Core 和插件共用（见 contributing/migrations.md）
deploy/compose/
  compose.yaml       生产和开发共用的服务定义
  compose.dev.yaml   开发用的覆盖层
  dev.env            开发用的密码等，不能用于生产
Dockerfile           core 的开发镜像（dev）和生产镜像（core）
```

其他包（Plugin Host、Shell、插件 API 等）会随着路线图逐步加入，规划见 [整体架构](contributing/architecture.md#仓库结构计划)。

## 分支与合并规则

完整流程见 [分支、合并与发布流程](contributing/git-workflow.md)，要点如下：

- **从 `main` 拉出分支，向 `main` 发 PR**。PR 合并前必须通过 CI（搭好之后）。
- 仓库**只允许 squash and merge**，一个 PR 就是 `main` 上的一个提交，所以请把 PR 标题写成提交信息的样子。
- `main` 要求线性历史，任何人（包括管理员）都不能直接推送。
- 版本用 tag 标记：更新版本号的 PR 合并后，在 `main` 上打 `vX.Y.Z` tag，从 tag 发布。`v*` tag 只有管理员能创建，创建后不能删除或修改。
- 已发布版本的补丁和安全修复，在从 tag 拉出的 `release/X.Y` 分支上进行，同样的修复也要合进 `main`。
- `dev` 是维护者自己的工作分支，不要向它发 PR。

## 不要提交任何密钥

仓库是**公开**的，提交的内容会被任何人看到，也可能被各种服务抓取和缓存，事后删除也收不回来。

- **不要提交**真实的密码、API key、token、私钥、证书，也不要提交生产环境的 `.env`。`.gitignore` 已经排除了 `.env` 和 `.env.*`。
- `deploy/compose/dev.env` 是**例外**：里面只有开发用的占位值，可以公开，绝不能用于生产。
- 测试里需要密钥时，使用明显是假的值（例如 `test-secret`）。
- 万一不小心提交了真实的密钥，**立刻作废并更换这个密钥**。只从提交历史里删掉是不够的。
- 仓库开启了 GitHub 的 Secret scanning 推送保护，推送的内容里检测到密钥时会被拒绝。不要绕过它。

## 许可证与提交签名

- 本项目使用 [Apache License 2.0](LICENSE)。你提交的贡献同样以 Apache-2.0 授权。见 [0014](contributing/decisions/0014-apache-2-and-dco.md)。
- 我们使用 [DCO](https://developercertificate.org/)（Developer Certificate of Origin），不需要签署 CLA。每个提交都要带上签名行，表示你有权以本项目的许可证提交这些代码：

  ```bash
  git commit -s -m "..."
  # 会在提交信息末尾加上：Signed-off-by: 你的名字 <你的邮箱>
  ```
