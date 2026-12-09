# 分支、合并与发布流程

> 状态：已生效（GitHub 上的分支保护和规则集已按本文配置）

决策背景见 [0021](decisions/0021-git-branching-and-release.md)。

我们采用开源项目最常见的做法：**所有开发都合并到 `main`**，用 tag 标记版本，已发布版本的补丁在 `release/X.Y` 分支上进行。

## 分支

| 分支 | 用途 | 保护规则 |
|---|---|---|
| `main` | **默认分支**。所有修改都通过 PR 合并到这里 | 必须通过 PR 合并；要求线性历史；禁止强制推送和删除；管理员也必须遵守 |
| `release/<主版本>.<次版本>` | 为已发布的版本做补丁或安全修复，例如 `release/1.2` | 必须通过 PR 合并；要求线性历史；禁止强制推送和删除 |
| `dev` | 维护者自己的工作分支，用来向 `main` 发 PR。**不是集成分支**，不要向它发 PR | 无（可以强制推送） |
| 其他分支 | 个人的功能分支，或者 fork 里的分支 | 无 |

```
功能分支 / fork / dev ──PR（CI 通过）──squash and merge──▶ main ──tag v1.2.0──▶ 发布
                                                               │
                                   tag v1.2.0 ──▶ release/1.2 ──PR──▶ tag v1.2.1 ──▶ 发布
                                                               └── 同样的修复也合进 main
```

## 怎样保证 main 能运行

- 每个 PR 合并前必须通过 CI（测试、lint、构建）。CI 目前还没有搭好，搭好后在 `main` 和 `release/*` 上设为必须通过。在那之前，请在本地跑通 `pnpm lint`、`pnpm typecheck`、`pnpm test` 再合并。
- **可以发布的版本以 tag 为准**。发布前在 `main` 上再完整测试一次，然后才打 tag。

## 日常开发（包括第三方贡献）

1. 从 `main` 拉出自己的分支（第三方贡献者在 fork 里操作）。
2. 完成后向 **`main`** 发 PR。
3. 维护者使用 **"Squash and merge"** 合并（仓库只允许这一种合并方式）。PR 的标题就是 `main` 上那个提交的标题，所以请按提交信息的格式写 PR 标题。
4. 提交时加上 DCO 签名（`git commit -s`），见 [CONTRIBUTING.md](../CONTRIBUTING.md#许可证与提交签名)。

### 维护者使用 dev 分支

`main` 对管理员也要求 PR，所以维护者的修改同样要发 PR。`dev` 是为此保留的工作分支：

```bash
git switch dev
# ……修改、提交……
git push origin dev
gh pr create --base main --fill
gh pr merge --squash
```

squash 合并之后，`main` 上会生成一个新提交，`dev` 上的那些提交就作废了。**合并后把 `dev` 重置到 `main`**，再开始下一轮修改：

```bash
git fetch origin
git switch dev
git reset --hard origin/main
git push --force-with-lease origin dev
```

如果合并期间 `dev` 上又有了新的提交，先把它们挪到新的 `main` 上，再强制推送：

```bash
git rebase --onto origin/main <已经合并的最后一个提交> dev
```

## 发布一个新版本（手动流程）

以后可能改由 GitHub Actions 自动执行，但步骤不变。

1. **确认 `main` 可以发布**：测试通过，功能完整。
2. **发一个更新版本号的 PR**，合并到 `main`。PR 标题写成 `release: v0.2.0`。版本号遵循[语义化版本](https://semver.org/lang/zh-CN/)：`v主版本.次版本.补丁`。
3. **在 `main` 上打 tag**，tag 指向这个提交：

   ```bash
   git switch main && git pull
   git tag -a v0.2.0 -m "v0.2.0"
   git push origin v0.2.0
   ```

   只有仓库管理员能创建 `v*` tag。tag 一旦推送，就**不能删除，也不能改指到别的提交**。
4. **从这个 tag 执行发布**（构建镜像、发布包等）。

## 为已发布的版本做补丁或安全修复

1. **从要修复的那个版本的 tag 拉出 release 分支**（如果还没有的话）：

   ```bash
   git switch -c release/1.2 v1.2.0
   git push -u origin release/1.2
   ```

2. 在自己的分支上修复，向 **`release/1.2`** 发 PR 并合并。
3. 在 `release/1.2` 上更新版本号，然后打 tag `v1.2.1` 并发布。
   - 所以：**补丁版本的 tag 在对应的 release 分支上，不在 main 上**。
4. **同样的修复必须也合进 `main`**（cherry-pick 或者单独发一个 PR），否则下一个版本会把这个修复丢掉。
   - 如果 `main` 上已经修好了，就反过来，把 `main` 上的修复 cherry-pick 到 release 分支。

## 仓库设置一览

这些都已在 GitHub 上配置好，修改时请同步更新本文。

- 默认分支：`main`
- 允许的合并方式：只有 squash（merge commit 和 rebase merge 已关闭）
- squash 提交的标题和正文：使用 PR 的标题和描述
- 分支保护：`main`（见上表）；`dev` 不受保护
- 规则集：
  - `release branches`：`release/*` 必须通过 PR 合并、要求线性历史、禁止强制推送和删除
  - `version tags are immutable`：`v*` tag 禁止删除和修改
  - `only admins create version tags`：只有管理员能创建 `v*` tag
- Secret scanning 和推送保护：已开启（见 [CONTRIBUTING.md](../CONTRIBUTING.md#不要提交任何密钥)）
- 暂未要求 CI 检查通过：加上 GitHub Actions 后，在 `main` 和 `release/*` 上开启
