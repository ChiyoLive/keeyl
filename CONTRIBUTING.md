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
| [信任与审查模型](contributing/trust-model.md) | 为什么不在代码层面做沙箱，安全靠什么保证 |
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
