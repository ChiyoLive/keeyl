# 0020. 产品名定为 Keeyl（中文名：行舟）

- 状态：已采纳
- 日期：2026-12-10

## 背景

项目最初以 `run-a-company` 作为工作名，代码中暂用 `rac` 作为前缀。准备发布到 GitHub（从一开始就公开）之前，需要定下正式的产品名，同时也作为将来 SaaS 的品牌名。

要求：

- 英文名为主，另配一个中文名，两者不必直译（参照 Lark / 飞书）。
- 短，中文、日文、英文用户都容易读。
- 能拿到 `.com` 或 `.org` 域名，以及 npm scope。

## 考虑过的选项

1. **Keel**（龙骨）：寓意贴切——船底贯穿首尾的主梁，整条船建在它上面。但这个词太常见，`keel.com` 及 `keelhq.com`、`usekeel.com` 等都已被注册，也已有同名的开源工具。
2. **Keyl**：`keyl.org`、`keyl.dev` 可用，但 `.com` 已被注册；读音有歧义（keel / kyle / kale）。
3. **Keeyl**：查询时 `.com`、`.org`、`.dev`、`.app`、`.io` 均未注册，npm scope `@keeyl` 可用；双 e 让人自然读成 "keel"，保留了 Keel 的寓意。GitHub 用户名 `keeyl` 已被个人占用。
4. 同方向的其他词（Rig、Truss、Mast 等），以及 Kumiko、Tatami 等日本工艺方向的名字。

## 决定

- 产品名：**Keeyl**，读作 "keel"；中文名：**行舟**。
- npm scope：`@keeyl/`；命令行工具：`keeyl`、`keeyl-admin`；SQL 函数和角色的前缀：`keeyl_`。
- 根 `package.json` 和 Docker Compose 的项目名：`keeyl`。

## 影响

- 寓意："龙骨"不是船上最显眼的部分，但整条船都建在它上面——对应"最小核心 + 插件"的定位；"行舟"强调公司在它上面运转起来。
- 拼写不是常规英文单词，需要在官网和 README 中注明读音。
- GitHub 组织名需要另取（例如 `keeylhq`），或尝试联系 `keeyl` 账号的持有者。
- 商标需要另行请专业人士检索。
