# 基础设施与部署

> 状态：设计中，尚未实现

决策背景见 [0011](decisions/0011-docker-first-kubernetes-ready.md)。

## 原则

- **起步阶段控制成本**：所有服务都用 Docker 部署在**同一台服务器**上。
- **从第一天起为迁移到 Kubernetes 做准备**：不写只能在单机上运行的东西。等规模变大时，迁移只需要新增实现、修改配置，不需要重写。

## 单机阶段的结构

```
一台服务器（Ubuntu 26.04 LTS + Docker）
├─ caddy                  反向代理，自动申请 HTTPS 证书
├─ core                   控制面 + 网关（无状态）
├─ docker-socket-proxy    只开放 core 需要的 Docker API
├─ postgres               control 库 + tenants 库（postgres:19 镜像；pg-boss 的任务队列也在这里）
├─ rustfs                 插件包等文件（兼容 S3 的接口）
└─ host-<orgId> × N       每个组织一个 Plugin Host 容器（gVisor），由 core 动态创建和休眠
```

- 前五个服务用 Docker Compose 管理。
- 组织的 Plugin Host 容器由 core 通过 Docker API **动态**创建，不写在 Compose 文件里。
- 开发环境使用同一份 Compose 文件，再叠加一层开发配置（见下文 [开发环境](#开发环境)）。

## 为迁移 Kubernetes 做的准备

| 原则 | 单机 Docker 的做法 | 迁移到 Kubernetes 后 |
|---|---|---|
| 容器编排抽象成接口 | core 里定义 `HostOrchestrator` 接口，先实现 `DockerOrchestrator` | 新增 `KubernetesOrchestrator`（创建 Pod），其他代码不用改 |
| core 无状态 | 会话存在 Postgres，日志写到标准输出 | 直接运行多个副本 |
| 不依赖本地磁盘 | 文件通过 S3 接口存到 RustFS | 换成 S3、R2 等，只改配置 |
| 定时任务不能在进程内运行 | 使用基于 Postgres 的任务队列（例如 pg-boss），不额外引入 Redis | 多副本时不会重复执行 |
| Plugin Host 只用一个通用镜像 | 启动时从对象存储下载该组织的插件代码，不为每个组织构建镜像 | 原样复用 |
| 发信抽象成接口 | core 里定义 `Mailer` 接口，邮件通过任务队列异步发送；具体用哪个发信服务待定，开发环境只把邮件内容打印到日志 | 原样复用 |
| 配置全部来自环境变量 | `.env` 文件 | ConfigMap / Secret |
| 健康检查和优雅退出 | 提供 `/healthz`、`/readyz`；收到 SIGTERM 后处理完当前请求再退出 | 用作探针 |
| 数据库只是一个连接串 | 在容器里运行 Postgres，数据挂载到卷，定期备份到对象存储 | 换成托管数据库（RDS、Cloud SQL 等），不在 Kubernetes 里运行数据库 |

## 组织容器的隔离

平台接入互不认识的公司，所以**单机阶段也必须认真隔离**（见 [信任与审查模型](trust-model.md)）。

- **运行时使用 gVisor（`runsc`）**，从第一天起启用。普通 Docker 容器和宿主机共用内核，用来运行不可信代码偏弱。gVisor 在 Docker 中通过 `--runtime=runsc` 启用，在 Kubernetes 中通过 RuntimeClass 启用，两边用法一致。
- **资源限制**：`--memory`、`--cpus`、`--pids-limit`，以及磁盘配额。
- **加固**：根文件系统只读（插件需要写的目录单独挂载），删除所有 Linux capability，开启 `no-new-privileges`，以非 root 用户运行。
- **网络**：
  - 组织容器放在单独的 Docker 网络里，只能访问 core 的 RPC 端口和 Postgres。
  - 允许访问外网（插件需要调用外部服务）。
  - **禁止**访问宿主机、其他组织的容器、Docker socket 和云厂商的元数据地址（如 `169.254.169.254`），用 iptables 的 `DOCKER-USER` 链实现。迁移到 Kubernetes 后改用 NetworkPolicy。
- **Docker socket**：core 需要调用 Docker API 来管理组织容器，但不直接挂载 Docker socket（那等于拿到宿主机的 root 权限），而是通过 socket 代理，只开放创建、启动、停止、删除容器等必要的接口。

## 休眠与唤醒

- 组织在一段时间内没有请求、也没有待执行的定时任务时，core 停止它的 Plugin Host 容器。
- 有新请求或定时任务到期时，core 重新启动容器，网关等待容器就绪后再转发请求。
- 单人组织会大量存在，休眠是控制成本的关键。

## 开发环境

本地开发**也统一用 Docker Compose** 管理所有服务，和生产环境的结构保持一致。

### Compose 文件分两层

```
deploy/compose/
├─ compose.yaml        基础定义，生产和开发共用
└─ compose.dev.yaml    开发用的覆盖层
```

```bash
docker compose -f compose.yaml -f compose.dev.yaml up
```

开发层负责：

- 把源码挂载进 core 容器，用监听文件变化的方式热重载；
- 开放 Postgres、RustFS 的端口，方便在本机用工具连接；
- 组织的 Plugin Host 容器改用普通的 `runc` 运行时（gVisor 只能在 Linux 上运行）；
- 发信只把邮件内容打印到日志。

`runc` 只用于开发，**生产环境必须使用 gVisor**。

### Windows 上的注意事项

把仓库放在 Windows 的磁盘上再挂载进容器时，文件变化不会通知到容器里，热重载会失效或者很慢。请把仓库放在 **WSL2 的文件系统**里（例如 `~/repos/run-a-company`）开发；实在不行，只能改用轮询监听。

### `ProcessOrchestrator`（可选，以后再做）

直接用子进程运行 Plugin Host，留给"只写插件、不想装 Docker"的场景（例如以后的 `rac dev` 命令），放在 M3 开发者体验阶段再做。日常开发不使用它。

## 部署流程

1. GitHub Actions 构建镜像，推送到镜像仓库（例如 GHCR）。
2. 服务器拉取新镜像，执行 `docker compose up -d`。
3. control 库的迁移由 core 启动前的一个独立步骤执行（见 [数据库迁移](migrations.md)）。

迁移到 Kubernetes 时再编写 Helm Chart。

## 备份

- Postgres：定期全量备份加上 WAL 归档，存到对象存储（对象存储放在另一台机器或云存储上，不能和数据库在同一台服务器上）。
- RustFS 中的插件包：可以从 Market 重新获取，但仍建议定期备份。
- **备份有固定的保留期**（例如 30 天），过期自动删除。组织被彻底清除后，它的数据会随旧备份过期而消失，我们不修改已有的备份（见 [组织的删除与数据导出](org-lifecycle.md#备份)）。
