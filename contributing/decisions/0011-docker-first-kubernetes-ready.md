# 0011. 起步用单机 Docker，按可迁移到 Kubernetes 的方式设计；gVisor 从第一天起启用

- 状态：已采纳，被 0015 部分修订（对象存储改用 RustFS）
- 日期：2026-12-08

## 背景

平台以 SaaS 形式运营，最终需要能够横向扩展。但起步阶段用户很少，一开始就上 Kubernetes 集群和托管服务，前期投入太高。

## 考虑过的选项

1. **一开始就用 Kubernetes**：以后不需要迁移，但集群和托管服务的费用、运维复杂度在早期都不划算。
2. **单机 Docker，以后需要时再考虑迁移**：成本最低，但如果代码里依赖了本地磁盘、进程内的状态，以后迁移就要重写。
3. **单机 Docker，但从第一天起按可迁移的方式设计**：成本和方案 2 一样，只是在编码时多遵守一些约束。

## 决定

选择方案 3。

- 所有服务用 Docker Compose 部署在同一台服务器上；组织的 Plugin Host 容器由 core 通过 Docker API 动态创建。
- 容器编排抽象为 `HostOrchestrator` 接口，先实现 Docker 版本，以后增加 Kubernetes 版本。
- core 保持无状态；文件存储使用 S3 接口（起步用 MinIO，后由 [0015](0015-rustfs-object-storage.md) 改为 RustFS）；定时任务使用基于 Postgres 的任务队列；配置全部来自环境变量。
- **组织容器从第一天起就使用 gVisor 运行时**。原因是平台从一开始就接入互不认识的公司（[0005](0005-multi-org-saas.md)）。另外，gVisor 在 Docker 和 Kubernetes 上的启用方式一致，迁移时不需要改动。
- core 通过 socket 代理访问 Docker API，不直接挂载 Docker socket。

详见 [基础设施与部署](../infrastructure.md)。

## 影响

- 早期只需要一台服务器的费用。
- 迁移到 Kubernetes 时，需要新增 `KubernetesOrchestrator`、编写 Helm Chart、把 Postgres 换成托管数据库，业务代码不需要改。
- gVisor 只能在 Linux 上运行，在 Windows 和 macOS 上开发时，要退回到普通容器或子进程。
- 单台服务器是单点故障。早期接受这一点，依靠异地备份来降低风险。
