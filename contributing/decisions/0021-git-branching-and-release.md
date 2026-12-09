# 0021. 在 main 上开发，squash 合并，tag 发布，release 分支做补丁

- 状态：已采纳
- 日期：2026-12-10

## 背景

仓库从一开始就公开，会接收第三方贡献，同时我们自己要发布版本、运营 SaaS。需要一套分支和发布规则，保证发布出去的每个版本都能运行，同时又不妨碍日常开发和外部贡献。

## 考虑过的选项

### 分支模型

1. **只在 main 上开发（GitHub Flow）+ tag + release 分支**：开源项目最常见的做法，贡献者最熟悉。main 的稳定性靠 PR 必须通过 CI 来保证，可以发布的版本以 tag 为准。
2. **dev + main 双主分支**：日常开发和外部贡献进 dev，测试通过后 squash 进 main。
   - 如果 dev 设为默认分支：和多数项目的习惯不一致。
   - 如果 main 设为默认分支：贡献者的 PR 默认指向 main，需要每次手动改目标；PR 中的 `Fixes #123` 合进 dev 时不会自动关闭 issue；Dependabot、定时运行的 Actions 等也都默认针对默认分支，需要额外配置。
   - 每次 squash 进 main 后还要把 main 合回 dev，流程更长。
3. **完整的 git-flow**（feature / develop / release / hotfix / main）：规则太多，对现阶段的规模来说过重。

### 合并方式

1. **merge commit**：保留全部历史，但 main 的历史会很杂乱。
2. **squash and merge，main 要求线性历史**：一个 PR 就是 main 上的一个提交，清晰，回滚也方便。
3. **rebase merge**：也是线性历史，但 PR 里零碎的提交会原样进入 main。

## 决定

- 采用选项 1：**`main` 是默认分支，所有修改通过 PR 合并到 `main`**。
- 仓库**只允许 squash and merge**；`main` 要求线性历史，禁止强制推送和删除，**管理员也必须通过 PR**。
- 发布：发 PR 更新版本号 → 合并到 main → 在 main 上打 tag → 从 tag 发布。版本号遵循语义化版本。
- `v*` tag 只有管理员能创建，创建后不能删除或修改。
- 补丁和安全修复：从对应版本的 tag 拉出 `release/X.Y` 分支，在上面修复、打补丁 tag 并发布；同样的修复也要合进 main。
- 保留一个不受保护的 `dev` 分支，作为维护者自己向 main 发 PR 的工作分支，不作为集成分支；每次合并后重置到 main。

详见 [分支、合并与发布流程](../git-workflow.md)。

## 影响

- main 上未发布的提交不保证达到发布质量，可以发布的版本以 tag 为准。
- main 的稳定性依赖 CI。CI 搭好之前，合并前需要在本地跑测试。
- 维护者自己的每次修改也要发 PR，多一两条命令，但所有改动都会经过同样的检查。
- 补丁版本的 tag 在 release 分支上，不在 main 上；修复要同时进入 release 分支和 main，存在漏合的风险，需要在 PR 中注明。
