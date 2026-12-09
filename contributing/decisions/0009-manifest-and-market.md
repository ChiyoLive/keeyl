# 0009. 插件包参考 Chrome 扩展，插件市场参考 VS Code

- 状态：已采纳
- 日期：2026-12-08

## 背景

需要确定插件的打包格式，以及插件市场的整体形态。

## 决定

- **插件包**参考 Chrome 扩展：根目录放一个 `manifest.json`，其他文件（后端入口、前端入口、图标、README）放在同级目录下，由 `manifest.json` 引用。发布时打成 zip 包并附带签名。`manifest.json` 带有 `manifestVersion` 字段，以便清单格式以后可以演进。
- **插件市场**参考 VS Code 扩展市场：发布者命名空间、通过 CLI 和令牌发布、版本历史、已验证发布者、评分与举报、审查与远程下架。

之前文档中的 `plugin.json` 统一改名为 `manifest.json`。

## 影响

- 详见 [插件系统](../plugin-system.md) 和 [插件市场](../market.md)。
- 熟悉 Chrome 扩展或 VS Code 扩展的开发者能很快上手。
- 插件市场的细节在 M4 阶段再设计。
