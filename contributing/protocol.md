# 前后端通信

> 状态：设计中，尚未实现

决策背景见 [0008](decisions/0008-rest-and-websocket.md)。

## 概览

客户端（Web、桌面端、手机端）和服务器之间只使用两种通道：

- **REST**（HTTP / HTTPS）：请求和响应。
- **WebSocket**（WS / WSS）：服务器主动推送。

不引入 gRPC、GraphQL 等额外协议。

```
客户端 ──HTTPS / WSS──▶ 网关（core）──RPC──▶ 组织的 Plugin Host
                         │
                         ├ 识别用户和当前组织
                         ├ 检查用户是否是该组织成员
                         └ 转发到对应组织的 Host（如果已休眠，先唤醒）
```

## REST

### 路径约定

| 路径 | 用途 |
|---|---|
| `/api/auth/...` | 注册、登录、修改密码（见 [账号与登录](auth.md)） |
| `/api/me/...` | 当前用户的信息、所属组织列表 |
| `/api/orgs/:orgId/...` | 组织本身的管理：成员、插件安装、组织策略 |
| `/api/orgs/:orgId/plugins/:pluginId/...` | **插件自己注册的接口** |
| `/hooks/:orgId/:pluginId/...` | 外部服务回调（OAuth 回调、Webhook），不需要用户登录 |
| `/admin-api/...` | 管理后台专用，通过单独的子域名访问 |

### 插件注册接口

插件在后端用 `ctx.http.route` 注册接口，平台自动加上前缀：

```ts
// 实际路径：/api/orgs/:orgId/plugins/someone.slack/channels
ctx.http.route("GET", "/channels", async (req) => {
  req.user;   // 当前用户（网关已完成认证）
  return listChannelsFor(req.user.id);
});

// 外部回调：/hooks/:orgId/someone.slack/oauth/callback
ctx.http.hook("GET", "/oauth/callback", handleOAuth);
```

插件的前端部分通过 `props.backend` 调用自己的接口，不需要关心前缀和认证：

```ts
const channels = await props.backend.get("/channels");
```

## WebSocket

- 每个客户端**只建立一条** WebSocket 连接，所有插件共用。
- 消息按**频道**订阅，频道名以插件 ID 开头，例如 `someone.slack:messages`。
- 插件后端通过 `ctx.realtime.publish(channel, data, { users })` 推送给指定的用户，前端通过 `props.backend.subscribe(channel, handler)` 接收。
- 连接断开后客户端自动重连，并重新订阅之前的频道。

这样设计是为了让手机端在安装了很多插件时也只占用一条连接。

## 认证

- **Web 端**：使用 HttpOnly Cookie 保存会话。
- **桌面端和手机端（Tauri）**：取决于 Shell 的加载方式（见 [多端客户端](clients.md)）。如果 Cookie 不可用，就使用 Bearer Token。
- 两种方式都在网关统一处理。转发给 Plugin Host 的请求中只携带经过验证的用户和组织信息，**插件永远拿不到用户的会话凭据**。

## 待定问题

- 网关与 Plugin Host 之间的内部 RPC 具体用什么实现（HTTP、WebSocket 还是其他）。
- 接口是否生成 OpenAPI 描述，以便自动生成带类型的客户端。
- WebSocket 消息的格式和版本管理。
