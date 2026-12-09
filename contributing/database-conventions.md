# 数据库约定（control 库）

> 状态：设计中，尚未实现

决策背景见 [0012](decisions/0012-row-history-in-control-db.md)。

本文的约定**只适用于 `control` 库**（用户、组织、内部账号等核心数据）。`tenants` 库里插件自己建的表由插件自己决定，不强制（见 [插件系统](plugin-system.md)）。

## 每张表的基本约定

- 主键统一叫 `id`。这样任何表都能用 `data->>'id'` 查出某一行的历史，通用的查询和清理函数才写得出来。
- 每张表都有 `created_at` 和 `updated_at`。`updated_at` 由一个通用触发器 `set_updated_at()` 自动维护。
- 需要知道"是谁创建的"的表，自己加一列 `created_by`（因为 history 不记录 INSERT，见下文）。
- 表名不能以 `_history` 结尾。Postgres 的表名最长 63 个字符，要给 `_history` 后缀留出 8 个字符。
- **删除一律是硬删除**，不使用"软删除"字段。被删除的数据由 history 自动归档。
- **不使用 TRUNCATE**：它会绕过触发器。应用角色没有 TRUNCATE 权限。
- **频繁变化的字段放到单独的表里**，例如 `users.last_login_at` 放进 `user_activity`。否则 history 会被这些修改刷满。这条规则靠代码审查执行。

## 变更历史：`<表名>_history`

每张表配一张 `<表名>_history`，自动记录**修改**和**删除**。原表改结构（加列、删列）时，history 表和触发器都**不需要改动**。

### 表结构

```sql
CREATE TABLE <表名>_history (
  id            bigserial PRIMARY KEY,
  op            text NOT NULL,                 -- 'UPDATE' 或 'DELETE'
  data          jsonb NOT NULL,                -- 修改前 / 删除前的整行（敏感列已脱敏）
  changed_keys  text[],                        -- 只有 UPDATE 才有：这次改了哪些列
  changed_at    timestamptz NOT NULL DEFAULT now(),
  changed_by    text,                          -- 操作者，见下文
  txid          bigint NOT NULL                -- 事务编号，用来关联同一次操作
);
```

- `data` 里存的永远是"变化之前"的那一行：UPDATE 存修改前的旧值，DELETE 存被删掉的那行。原表里的当前行加上 history 里的历代旧行，就是一行数据的完整时间线。
- 用 `jsonb` 而不是 `json`：可以建索引、方便查询；`json` 保留的空格、键顺序对归档没有用。
- 存整行而不是差异：任何时间点的样子都可以直接取出，不用从头还原；原表结构变化也不影响旧记录。
- **不记录 INSERT**：新行就在原表里，创建时间有 `created_at`。这样 history 的数据量少一半。

### 触发器

整个库只有一个通用函数 `record_history(...)`，里面不写任何表名或列名。每张表挂一个：

```sql
CREATE TRIGGER history
  AFTER UPDATE OR DELETE ON user_identities
  FOR EACH ROW EXECUTE FUNCTION record_history('password_hash');
  --                                            ↑ 需要脱敏的列（可以没有）
```

函数的逻辑：

- **UPDATE**：比较新旧两行，算出改了哪些列。除了 `updated_at` 以外什么都没变时**不记录**；否则写入 `op = 'UPDATE'`、修改前的整行和 `changed_keys`。
- **DELETE**：写入 `op = 'DELETE'` 和被删掉的整行。
- **脱敏**：参数里列出的列（例如 `password_hash`、`totp_secret`），在 `data` 里替换成 `"[redacted]"`，但仍然出现在 `changed_keys` 里，所以"什么时候改过密码"依然能查到。只有新增敏感列时才需要改这个参数。
- 函数是 `SECURITY DEFINER`，由专门的角色拥有。应用角色对 history 表**没有任何直接权限**，只能通过触发器写入，因此应用代码改不了、也删不掉历史。

建表时在同一个迁移文件里调用 `SELECT keeyl_enable_history('表名', ARRAY['敏感列']);`，由这个 SQL 函数创建 history 表、建好索引、挂上触发器（见 [数据库迁移](migrations.md)）。

### 操作者 `changed_by`

触发器本身不知道是谁在操作。Core 在每个事务开始时设置：

```sql
SET LOCAL app.actor_id = 'staff:42';
```

触发器读取 `current_setting('app.actor_id', true)` 写入 `changed_by`。格式统一为 `类型:编号`：

| 值 | 含义 |
|---|---|
| `user:<id>` | 用户的操作 |
| `staff:<id>` | 内部账号的操作 |
| `cli:keeyl-admin` | 在服务器上执行的 `keeyl-admin` 命令 |
| `system:<任务名>` | 后台任务 |
| 空 | 有人绕过应用直接操作了数据库，值得注意 |

### 不挂触发器的表

下面这些表的行一直在被删除或修改，内容又敏感，**不记录 history**：

- 会话表
- 邮箱验证令牌、重置密码令牌
- 任务队列（pg-boss 的 schema）
- `user_activity` 这类高频字段表

新增这类表时，需要在排除名单里写明原因。

### 索引

| 索引 | 用途 |
|---|---|
| `(changed_at)` | 按时间查询、清理 |
| `((data->>'id'), id)` | 查某一行的完整历史 |
| `WHERE op = 'DELETE'` 的部分索引 | 查"删掉了什么" |
| GIN `(changed_keys)` | 查"谁改过邮箱"这类问题 |

### 常用查询

```sql
-- 某个用户的完整变更历史（加上 users 表里的当前行就是全部时间线）
SELECT * FROM users_history WHERE data->>'id' = $1 ORDER BY id;

-- 谁改过某个用户的邮箱
SELECT changed_by, changed_at, data->>'email' AS old_email
FROM users_history WHERE data->>'id' = $1 AND 'email' = ANY(changed_keys);

-- 最近被删除的组织
SELECT data, changed_by, changed_at FROM orgs_history
WHERE op = 'DELETE' ORDER BY changed_at DESC;

-- 把一行被删掉的数据恢复成原表格式
SELECT * FROM jsonb_populate_record(null::orgs, (SELECT data FROM orgs_history WHERE id = $1));
```

## 和审计日志的关系

| | 记录什么 | 例子 |
|---|---|---|
| 原表 | 当前数据 | |
| `<表名>_history` | 数据**变了什么**、谁改的 | 管理员把用户的邮箱从 A 改成 B |
| 审计日志 | 内部账号**做了什么动作**，包括不改数据的动作 | 重置了某人的密码、执行了一段清理 SQL |

两者通过 `txid` 和操作者可以关联起来。审计日志见 [账号、登录与管理后台](auth.md)。

## 彻底清理

history 会永久保留数据。需要彻底删除时（例如用户要求删除自己的全部数据，或者设定保留期限），由 **super user 在管理后台里直接执行 SQL**：

- 使用专门的数据库角色 `keeyl_purge`，不使用 Postgres 超级用户：
  - 对所有 history 表有完全权限，对 `control` 库的其他表可以读写；
  - **不能连接 `tenants` 库**，所以不会打破"内部账号看不到组织业务数据"的承诺；
  - **不能改动审计日志**，执行清理的人无法抹掉自己的记录。
- 每次执行前要求**重新输入 TOTP**。
- 执行的 SQL 原文、执行人、时间、影响行数都写入审计日志。

例如：

```sql
DELETE FROM users_history WHERE data->>'id' = $1;
DELETE FROM orgs_history WHERE op = 'UPDATE' AND changed_at < now() - interval '1 year';
```

以后再逐步提供常用的清理函数（例如"彻底删除某个用户"），减少手写 SQL。
