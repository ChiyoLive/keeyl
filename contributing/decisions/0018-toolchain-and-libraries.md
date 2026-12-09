# 0018. 工具链与基础库选型

- 状态：已采纳
- 日期：2026-12-10

## 背景

宏观设计已经完成，开始搭建 monorepo 骨架之前，需要定下工具链和基础库。这些都是可以替换的选择，所以集中在一条记录里说明，不逐项展开。

## 决定

| 项 | 选择 | 理由 | 考虑过的其他选项 |
|---|---|---|---|
| Node.js | 当前的 Active LTS（**Node 26**），由 pnpm 通过 `devEngines.runtime` 管理 | 生产环境用 LTS 最稳；开发者不用另装 Node | — |
| Core 的 HTTP 框架 | **Hono** | 基于 Web 标准的 `Request` / `Response`。插件的 `ctx.http.route` 也可以用标准接口，插件 API 不会和某个框架绑定 | Fastify：成熟，但接口是它自己的 |
| WebSocket | **ws** | Node 上最成熟的实现 | — |
| 数据库客户端 | **pg**（node-postgres） | 最通用，Kysely、pg-boss 都基于它 | postgres.js |
| SQL 的类型安全 | **Kysely** | 只负责拼 SQL、推导类型，不是 ORM；复杂查询可以直接写原生 SQL（见 [0016](0016-own-migration-tool-no-orm.md)） | pgtyped：需要额外的代码生成步骤 |
| 迁移工具 | **自己写一个精简实现** | 规则已经定好（见 [数据库迁移](../migrations.md)），规模小 | 包装 node-pg-migrate 等现有库 |
| 参数校验 | **Zod** | 生态最广 | Valibot |
| Shell 前端 | **React + Vite** | 生态最大。插件前端通过 `mount(el, props)` 挂载，不限框架 | Vue、Solid |
| 构建库和插件 | **tsdown** | 打包 TS 库 | tsup |
| 测试 | **Vitest** | 和 Vite 同一套生态 | — |
| 代码检查和格式化 | **Biome** | 一个工具同时完成 lint 和格式化，速度快 | ESLint + Prettier |
| 任务队列 | **pg-boss** | 基于 Postgres，不用引入 Redis（见 [0019](0019-postgres-19-no-redis.md)） | — |

## 影响

- 插件开发者接触到的主要是 Web 标准接口和 SQL，不需要学习某个特定框架。
- 这些选择以后都可以单独替换；替换时新写一条决策记录。
