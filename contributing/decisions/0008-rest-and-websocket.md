# 0008. 前后端通信只用 REST 和 WebSocket

- 状态：已采纳
- 日期：2026-12-08

## 背景

客户端（Web、桌面端、手机端）需要调用插件的后端，也需要接收服务器的实时推送。

## 考虑过的选项

1. **REST + WebSocket**：最通用，所有平台和语言都支持，调试方便。
2. **在 WebSocket 上统一使用 JSON-RPC**：请求和推送走同一条通道，但 HTTP 的缓存、状态码、各种现成工具就都用不上了。
3. **gRPC / GraphQL**：类型更强，但会增加插件作者的学习成本，在浏览器里使用也需要额外的适配层。

## 决定

只使用 REST（HTTP / HTTPS）和 WebSocket（WS / WSS）。

- 插件的接口统一挂在 `/api/orgs/:orgId/plugins/:pluginId/...` 下，外部回调挂在 `/hooks/:orgId/:pluginId/...` 下，前缀由平台自动添加。
- 每个客户端只建立一条 WebSocket 连接，所有插件共用，按频道订阅。
- 认证在网关统一完成，插件拿不到用户的会话凭据。

详见 [前后端通信](../protocol.md)。

## 影响

- 插件作者只需要掌握最基础的 Web 技术。
- 网关与 Plugin Host 之间的内部 RPC 不受这条决定约束，可以另行选择。
