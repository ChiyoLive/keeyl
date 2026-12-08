# 0002. 核心运行时用 Node.js，不用 Rust 嵌入 Deno

- 状态：已采纳
- 日期：2026-12-02

## 背景

讨论过用 Rust 写核心、嵌入 Deno 运行时来执行插件。主要的吸引力在于 Deno 自带权限系统，可以精确限制插件的文件和网络访问。

## 考虑过的选项

1. **Rust + 嵌入 Deno（`deno_core` / `deno_runtime`）**
   - 优点：权限系统现成可用；性能好。
   - 缺点：核心要用 Rust 写，暴露给插件的每一项能力都要写 Rust op，和"全栈 TypeScript"（[0001](0001-full-stack-typescript.md)）冲突；嵌入用的 API 主要服务于 Deno CLI 自身，版本之间不稳定；npm 兼容层有很大一部分在 CLI 里，嵌入之后需要自己补上。
2. **Node.js**
   - 优点：npm 生态兼容性最好，各服务的官方 SDK 都能直接使用；核心和插件同一种语言。
   - 缺点：没有可用的细粒度权限系统。

## 决定

用 Node.js。

决定的关键在于：项目选择了自由度优先、不在代码层面做沙箱（[0003](0003-freedom-over-sandboxing.md)），Deno 权限系统这个最大的优势就用不上了，剩下的只有代价。

## 影响

- 如果将来需要隔离，可以额外提供一个基于 Deno 的可选 Plugin Host。核心与 Plugin Host 之间本来就通过进程间通信交互，所以不需要重写核心。
- 如果将来要做桌面应用，可以用 Tauri 或 Electron 把 Node 核心包装起来。
