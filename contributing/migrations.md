# 数据库迁移

> 状态：设计中，尚未实现。命令和字段名是草案。

决策背景见 [0016](decisions/0016-own-migration-tool-no-orm.md)。

## 基本思路

- **不使用 ORM**。Core 和官方插件都用"迁移工具 + 手写 SQL"管理数据库，充分使用 PostgreSQL 的功能，也不和某个 ORM 绑定。
- 迁移工具由平台**自己提供**，Core 自己用，插件作者也用同一套。
- 插件依然可以在自己的代码里使用任何库（包括 ORM），平台不禁止；只是平台提供的工具和官方插件不依赖 ORM。

## 迁移文件

迁移文件按编号排列，放在一个目录里：

```
migrations/
├─ 0001_init.sql
├─ 0002_add_channel_topic.sql
└─ 0003_backfill_topic.ts      -- 需要程序逻辑的数据迁移
```

- **以 SQL 为主**。确实需要程序逻辑时（例如逐行转换数据），可以写 TS 文件，它会拿到一个数据库连接。
- **只能向前迁移，不写回滚脚本**。回滚脚本几乎没人测试，真正出事时往往用不了。要撤销某个改动，就写一个新的迁移。
- **已经执行过的文件不能再修改**。工具会记录每个文件的校验和，发现被改过就报错。

## 执行规则

- **每个文件在一个事务里执行**，失败时整体回滚。PostgreSQL 的 DDL 可以放在事务里，所以不会留下改了一半的表结构。
- 少数不能放在事务里的语句（例如 `CREATE INDEX CONCURRENTLY`），在文件开头加一行标记，单独执行：

  ```sql
  -- keeyl:no-transaction
  CREATE INDEX CONCURRENTLY ...;
  ```

- **加锁**：执行前获取 PostgreSQL 的 advisory lock，防止两个进程同时迁移同一个 schema。
- 执行记录保存在目标 schema 里的 `_migrations` 表中（文件名、校验和、执行时间）。

## Core 的用法（control 库）

- 迁移文件放在 `packages/core/migrations/`。
- 部署时，在 core 启动之前单独执行一步迁移（见 [基础设施与部署](infrastructure.md#部署流程)）。
- 新建表时，在同一个迁移文件里调用 SQL 函数开启变更历史（见 [数据库约定](database-conventions.md)）：

  ```sql
  CREATE TABLE users (...);
  SELECT keeyl_enable_history('users', ARRAY['password_hash']);
  --                                  ↑ 需要脱敏的列
  ```

  这个函数会创建 `users_history` 表、建好索引、挂上触发器。迁移文件因此可以保持纯 SQL。

## 插件的用法

在 `manifest.json` 中声明迁移目录：

```jsonc
"migrations": "migrations/"
```

Plugin Host 会在插件**激活**或**升级**时，在该组织的插件 schema 里执行还没执行过的迁移。插件也就不再需要在 `activate` 里写 `CREATE TABLE IF NOT EXISTS`。

### 插件升级流程

1. 下载新版本。
2. 在事务里执行新版本带来的迁移。
3. 成功后切换到新代码；**失败则回滚，继续使用旧版本**，并通知组织。

升级时这个组织的插件会短暂停止服务。每个组织各自升级，一个组织失败不影响其他组织。

### 版本规则

- **执行过新迁移之后，不能降级到旧版本**，因为数据库结构已经领先于旧代码了。如果新版本没有带来新的迁移，可以降级。
- 组织可以设置升级策略：自动升级小版本，或者全部手动升级。

## 待定

- 迁移工具的具体实现：自己写一个精简的实现，还是包装现有的库。
- 不用 ORM 时，SQL 查询的类型安全怎么保证：例如用 pgtyped 这类工具从 SQL 生成类型，或者用 Kysely 这类只负责拼 SQL 的查询构建器（不是 ORM）。
