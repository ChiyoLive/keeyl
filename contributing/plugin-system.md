# 插件系统

> 状态：设计中，尚未实现。下面的 API 名称和字段都是草案。

整体思路参考 VS Code 扩展：插件声明清单，由核心按需激活；插件可以导出 API 给其他插件使用；插件通过扩展点向界面贡献内容。

## 插件包格式

参考 **Chrome 扩展**的写法：根目录放一个 `manifest.json`，其他文件放在同级目录下，由 `manifest.json` 引用。决策背景见 [0009](decisions/0009-manifest-and-market.md)。

```
acme-slack/
├─ manifest.json        # 清单
├─ backend/index.js     # 后端入口，运行在组织的 Plugin Host 里（可选）
├─ frontend/index.js    # 前端入口，运行在 Shell 里（可选）
├─ icons/128.png
└─ README.md            # 在插件市场上展示的说明
```

- 发布时，整个目录打成一个 zip 包，并附带签名（类似 Chrome 的 `.crx`）。
- 插件可以自由使用 npm 依赖。是打包成单文件，还是在包里带上 `node_modules`，待定。

## 清单 `manifest.json`

```jsonc
{
  "manifestVersion": 1,             // 清单格式本身的版本
  "id": "someone.slack",            // 全局唯一，格式为 发布者.名称
  "version": "0.1.0",
  "engine": "^1.0.0",               // 兼容的核心版本
  "displayName": "Slack",
  "icons": { "128": "icons/128.png" },
  "backend": "backend/index.js",
  "frontend": "frontend/index.js",

  // 依赖的其他插件。核心会保证这些插件先激活
  "dependencies": { "keeyl.chat-hub": "^1.0.0" },

  // 什么时候激活，不写表示启动时激活
  "activationEvents": ["onView:chat.column"],

  // 向扩展点贡献的内容
  "contributes": {
    "commands": [{ "id": "slack.signIn", "title": "登录 Slack" }],
    "settings": { /* JSON Schema，核心据此自动生成设置页 */ }
  },

  // 插件自己的权限，会出现在组织的权限分配界面里，由插件自己检查。见 org-permissions.md
  "permissions": [{ "id": "someone.slack.channels.bridge", "title": "桥接 Slack 频道" }],

  // 数据库迁移文件所在目录。见 migrations.md
  "migrations": "migrations/",

  // 仅用于告知用户，不做强制。见 trust-model.md
  "capabilities": { "network": ["slack.com", "*.slack.com"] }
}
```

## 组织与用户

平台是多组织的（见 [0005](decisions/0005-multi-org-saas.md)），插件模型从一开始就区分组织和用户。

### 安装范围

| 范围 | 谁安装 | 谁能用 | 运行位置 |
|---|---|---|---|
| 组织插件 | 拥有 `org.plugins.install` 权限的成员 | 全体成员，或指定小组（以后） | 组织的 Plugin Host |
| 个人插件（纯前端） | 成员自己 | 只有自己 | 该用户的浏览器 |
| 个人插件（带后端） | 成员自己，需组织策略允许或经拥有 `org.plugins.approve_personal` 权限的人审批 | 只有自己 | 组织的 Plugin Host |

### 安装范围和账号归属是两回事

"插件由谁安装"和"数据用谁的账号"是两个独立的维度。最常见的情况是：**组织安装一个 Google 日历插件，每个成员连接自己的 Google 账号**。这属于组织插件加个人账号，不需要个人插件。

### 插件实例

- 一个插件在一个组织的 Plugin Host 里**只激活一次**，服务这个组织的所有成员。
- 由用户触发的调用（前端请求、命令、视图）都会带上当前用户的身份。插件需要自己根据用户身份决定返回哪些数据。
- 定时任务、Webhook 等不是由用户触发的调用，以组织身份运行。

### 分层的数据与设置

| 能力 | 组织级 | 个人级 |
|---|---|---|
| 键值存储 | `ctx.storage.org` | `ctx.storage.user(userId)` |
| SQL（`ctx.db`） | 插件自己建的表 | 由插件自己设计，例如在表里加 `user_id` 列 |
| 凭据 | `ctx.secrets.org` | `ctx.secrets.user(userId)` |
| 设置 | 组织默认值 | 个人覆盖组织默认值 |
| 工作区布局 | 管理员提供的默认模板 | 每个用户自己的布局 |

## 生命周期

1. **发现**：读取本组织的插件安装记录；开发模式下也可以链接本地路径。
2. **校验**：检查清单格式和 `engine` 版本是否兼容；从 Market 安装的插件还要校验签名。
3. **依赖解析**：按 `dependencies` 做拓扑排序，缺少依赖或版本不兼容时报错。
4. **迁移**：在该组织的插件 schema 里执行还没执行过的迁移（见 [数据库迁移](migrations.md)）。失败时不激活；如果是升级，则回滚并继续使用旧版本。
5. **激活**：满足 `activationEvents` 时调用插件的 `activate(ctx)`，返回值就是这个插件导出的 API。
6. **停用**：调用 `deactivate()`，并释放插件注册过的所有资源（路由、事件监听、视图等）。

## 后端：`activate(ctx)`

```ts
import { definePlugin } from "@keeyl/plugin-api";

export default definePlugin({
  async activate(ctx) {
    // ...
    return api;           // 可选：导出给其他插件用的 API
  },
  async deactivate() {},
});
```

`ctx` 提供的能力（草案）：

| API | 用途 |
|---|---|
| `ctx.plugins.get<T>(id)` | 获取另一个插件导出的 API |
| `ctx.events` | 全局事件的发布和订阅 |
| `ctx.ui.registerView(id, view)` | 注册一个可以放进工作区列里的视图 |
| `ctx.commands.register(id, fn)` | 注册命令 |
| `ctx.contributions` | 定义自己的扩展点，读取别人贡献的内容 |
| `ctx.http.route(method, path, handler)` | 注册需要用户登录的接口，供本插件的前端调用，路径自动加上 `/api/orgs/:orgId/plugins/:pluginId` 前缀（见 [前后端通信](protocol.md)） |
| `ctx.http.hook(method, path, handler)` | 注册不需要用户登录的外部回调（OAuth 回调、Webhook），路径自动加上 `/hooks/:orgId/:pluginId` 前缀 |
| `ctx.realtime.publish(channel, data, opts)` | 通过 WebSocket 向指定用户推送消息 |
| `ctx.org` | 当前组织的信息 |
| `ctx.members` | 通过 Core 的 RPC 读取本组织的成员信息；`ctx.members.can(userId, permission)` 查询权限（见 [组织内的权限](org-permissions.md)） |
| `ctx.storage.org` / `ctx.storage.user(id)` | 简单的键值存储，分组织级和个人级（底层是插件 schema 里一张由平台管理的表） |
| `ctx.db` | 直接连接本插件的 PostgreSQL schema，可以自由建表、写 SQL（见下文） |
| `ctx.secrets.org` / `ctx.secrets.user(id)` | 加密存储 token 等敏感数据，分组织级和个人级 |
| `ctx.scheduler` | 定时任务（以组织身份运行） |
| `ctx.settings` | 读取本插件的设置（组织默认值加个人覆盖） |
| `ctx.log` | 日志 |
| `ctx.subscriptions` | 放进这里的资源会在停用时自动释放 |

`ctx` 只是便利工具。插件依然可以直接使用 Node.js 的全部 API 和任意 npm 包，例如自己连接外部数据库。但插件**无法访问平台的控制面数据库**，因为插件所在的隔离环境里没有它的连接信息（见 [整体架构](architecture.md)）。

## 数据存储

每个插件在每个组织里有一个自己的 PostgreSQL schema，在第一次使用存储时创建。设计背景见 [0006](decisions/0006-postgres-tenant-storage.md)，整体结构见 [整体架构](architecture.md#数据存储)。

插件可以按需选择两种用法：

- **`ctx.storage`**：键值存储，适合设置、同步游标这类小数据，不需要写 SQL。
- **`ctx.db`**：拿到一个 `search_path` 已经指向本插件 schema 的连接，可以直接写 SQL：

```sql
-- migrations/0001_init.sql
CREATE TABLE messages (
  id text PRIMARY KEY,
  channel_id text NOT NULL,
  user_id text,          -- 需要区分用户的数据，由插件自己加列
  body text,
  created_at timestamptz NOT NULL
);
```

```ts
await ctx.db.query("INSERT INTO messages VALUES ($1, $2, $3, $4, $5)", [/* ... */]);
```

- **迁移**：表结构由迁移文件管理。插件在 `manifest.json` 中声明 `"migrations": "migrations/"`，Plugin Host 在激活和升级时自动执行，失败则回滚并继续使用旧版本。迁移记录保存在插件自己的 schema 里，插件之间互不影响。详见 [数据库迁移](migrations.md)。
- **读取其他插件的数据**：同一组织的插件共用组织的数据库角色，可以直接查询其他插件的表。schema 名通过 `ctx.db.schemaOf("keeyl.chat-hub")` 获取，不要硬编码。不过更推荐通过对方导出的 API 来访问，表结构不属于插件的公开接口，随时可能变化。
- **卸载**：插件卸载时，组织可以选择保留或删除它的 schema。
- **配额**：平台会统计每个 schema 的磁盘用量，超出组织配额时限制写入。

## 插件之间如何协作

插件之间的协作方式由插件自己定义，核心只负责"按依赖顺序激活"和"把 API 交给调用方"。

以聊天为例：

```ts
// keeyl.chat-hub：定义接口，并汇总、展示数据
export default definePlugin({
  activate(ctx) {
    const sources = new Map<string, ChatSource>();
    ctx.ui.registerView("chat.column", chatColumnView);
    return {
      registerSource(src: ChatSource) {
        sources.set(src.id, src);
        return () => sources.delete(src.id);
      },
    } satisfies ChatHubApi;
  },
});
```

```ts
// someone.slack：自己处理授权和同步，然后注册到 chat-hub
import type { ChatHubApi } from "@keeyl/chat-hub-api";

export default definePlugin({
  async activate(ctx) {
    const hub = await ctx.plugins.get<ChatHubApi>("keeyl.chat-hub");
    ctx.http.hook("GET", "/oauth/callback", handleOAuth);
    ctx.subscriptions.push(
      hub.registerSource({
        id: "slack",
        listChannels: async () => { /* ... */ },
        subscribe: (onMessage) => { /* ... */ },
        send: async (channelId, text) => { /* ... */ },
      }),
    );
  },
});
```

约定：**被依赖的插件把自己的 API 类型单独发布成一个类型包**（如 `@keeyl/chat-hub-api`），依赖它的插件只引用类型，运行时通过 `ctx.plugins.get` 拿到实际对象。

## 前端：视图

Shell 是一个多列工作区，每一列显示某个插件注册的视图，并带上一份配置（比如"显示 Slack 的 #general 频道"）。

视图接口**与 UI 框架无关**，插件可以用 React、Vue 或原生 DOM：

```ts
// frontend/index.js
export const views = {
  "chat.column": {
    mount(el: HTMLElement, props: { config: unknown; backend: BackendChannel }) {
      // 渲染到 el 里，通过 props.backend 调用本插件的后端部分
      return () => { /* 卸载 */ };
    },
  },
};
```

### 三端运行

前端插件运行在 Web、桌面端（Tauri）和手机端（Tauri）的同一个 Shell 里，写一次就能三端运行。为此，前端部分除了 `backend` 通道外，还可以使用：

- **`ctx.fetch`**：统一的外部网络请求。在 Web 上经平台服务器转发（绕开 CORS），在原生端直接请求。
- **`ctx.native`**：托盘、系统通知、快捷键、本地文件等原生能力。必须先用 `ctx.native.has(...)` 检测再使用，在 Web 上会优雅降级。

插件的后端部分是可选的，只有前端部分的插件同样成立。怎样划分前端和后端的职责，见 [多端客户端](clients.md)。

## 待定问题

- 插件打包格式：打包成单文件，还是允许带 `node_modules`？
- 前端插件的公共依赖（如 React）是否由 Shell 共享，以减小体积？
- 插件 API 的版本演进策略。
- 用户身份在插件之间如何传递：例如 chat-hub 调用 slack 插件时，怎样表示"这是在替哪个用户取数据"。
- `ctx.db` 用哪个 PostgreSQL 客户端库，SQL 查询的类型安全怎么保证（平台不使用 ORM，见 [0016](decisions/0016-own-migration-tool-no-orm.md)）。
- `ctx.secrets` 的数据存放在哪里、用什么加密。
