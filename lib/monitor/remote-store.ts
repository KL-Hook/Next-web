import { closeSync, openSync } from "node:fs"

// 两个运行时的同步 SQLite 公共接口；延迟加载，关闭看板时不创建文件。
type Value = string | number | Uint8Array | null
type Row = Record<string, Value>
type Statement = {
  run(...values: Value[]): { changes: number }
  get(...values: Value[]): Row | undefined | null
  all(...values: Value[]): Row[]
}
type Database = {
  exec(sql: string): void
  prepare(sql: string): Statement
  close(): void
}

const history = 30 * 60_000

function open(path: string) {
  type Constructor = new (path: string) => Database
  const SQLite = process.versions.bun
    ? (process.getBuiltinModule("bun:sqlite") as { Database: Constructor })
        .Database
    : (process.getBuiltinModule("node:sqlite") as { DatabaseSync: Constructor })
        .DatabaseSync
  closeSync(openSync(path, "a", 0o600))
  const db = new SQLite(path)
  try {
    db.exec(`
      PRAGMA busy_timeout=1000;
      PRAGMA foreign_keys=ON;
      PRAGMA max_page_count=8192;
      CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS codes(hash TEXT PRIMARY KEY, expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS devices(
        position INTEGER PRIMARY KEY, id TEXT UNIQUE NOT NULL, hash TEXT NOT NULL,
        device TEXT NOT NULL, lastSeenMs INTEGER NOT NULL,
        intervalSeconds INTEGER NOT NULL DEFAULT 10, paused INTEGER NOT NULL DEFAULT 1,
        apps TEXT NOT NULL DEFAULT '[]'
      );
      CREATE TABLE IF NOT EXISTS icons(
        id TEXT REFERENCES devices(id) ON DELETE CASCADE,
        icon TEXT NOT NULL, data BLOB NOT NULL CHECK(length(data) BETWEEN 1 AND 24576),
        PRIMARY KEY(id,icon)
      ) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS samples(
        id TEXT REFERENCES devices(id) ON DELETE CASCADE, time INTEGER NOT NULL,
        sample TEXT NOT NULL, PRIMARY KEY(id,time)
      ) WITHOUT ROWID;
      CREATE INDEX IF NOT EXISTS samples_time ON samples(time);
    `)
    const columns = db.prepare("PRAGMA table_info(devices)").all()
    if (!columns.some((column) => column.name === "apps"))
      db.exec("ALTER TABLE devices ADD COLUMN apps TEXT NOT NULL DEFAULT '[]'")
  } catch (error) {
    db.close()
    throw error
  }
  const statements = new Map<string, Statement>()
  function sql(text: string) {
    let statement = statements.get(text)
    if (!statement) {
      statement = db.prepare(text)
      statements.set(text, statement)
    }
    return statement
  }
  function transaction<T>(run: () => T) {
    db.exec("BEGIN IMMEDIATE")
    try {
      const result = run()
      db.exec("COMMIT")
      return result
    } catch (error) {
      db.exec("ROLLBACK")
      throw error
    }
  }
  // 每个连接最多每分钟清理一次，涵盖不再上报的设备。
  let nextCleanup = 0
  function cleanup(now: number) {
    if (now < nextCleanup) return
    sql("DELETE FROM samples WHERE time < ?").run(now - history)
    nextCleanup = now + 60_000
  }
  function iconAccess(id: string, hash: string, icon: string) {
    const row = sql(`SELECT EXISTS(SELECT 1 FROM json_each(apps)
      WHERE value->>'icon'=?) AS wanted FROM devices WHERE id=? AND hash=?`).get(
      icon,
      id,
      hash
    )
    return !row ? 401 : row.wanted ? 200 : 404
  }
  return {
    path,
    iconAccess,
    saveIcon(id: string, hash: string, icon: string, data: Uint8Array) {
      return transaction(() => {
        // 解码期间可能撤销设备或更换应用列表。
        const status = iconAccess(id, hash, icon)
        if (status === 200)
          sql("INSERT OR IGNORE INTO icons VALUES(?,?,?)").run(id, icon, data)
        return status
      })
    },
    icon(id: string, icon: string) {
      const data = sql("SELECT data FROM icons WHERE id=? AND icon=?").get(
        id,
        icon
      )?.data
      return data instanceof Uint8Array ? data : null
    },
    cleanup,
    close: () => db.close(),
    login(hash: string, expires: number) {
      transaction(() => {
        sql(
          "DELETE FROM sessions WHERE expires<=? OR hash IN (SELECT hash FROM sessions ORDER BY expires DESC LIMIT -1 OFFSET 7)"
        ).run(Date.now())
        sql("INSERT INTO sessions VALUES(?,?)").run(hash, expires)
      })
    },
    authorized(hash: string) {
      return !!sql("SELECT 1 FROM sessions WHERE hash=? AND expires>?").get(
        hash,
        Date.now()
      )
    },
    logout(hash: string) {
      sql("DELETE FROM sessions WHERE hash=?").run(hash)
    },
    issue(hash: string) {
      transaction(() => {
        sql(
          "DELETE FROM codes WHERE expires<=? OR hash IN (SELECT hash FROM codes ORDER BY expires DESC LIMIT -1 OFFSET 5)"
        ).run(Date.now())
        sql("INSERT INTO codes VALUES(?,?)").run(hash, Date.now() + 300_000)
      })
    },
    pair(code: string, id: string, hash: string, device: string) {
      return transaction(() => {
        const now = Date.now()
        if (
          !sql("SELECT 1 FROM codes WHERE hash=? AND expires>?").get(code, now)
        )
          return 401
        if (sql("SELECT 1 FROM devices LIMIT 1 OFFSET 5").get()) return 409
        sql(
          "INSERT INTO devices(id,hash,device,lastSeenMs) VALUES(?,?,?,?)"
        ).run(id, hash, device, now)
        sql("DELETE FROM codes WHERE hash=?").run(code)
        return 200
      })
    },
    remove(id: string, hash: string | null) {
      return sql(
        "DELETE FROM devices WHERE id=? AND (? IS NULL OR hash=?)"
      ).run(id, hash, hash).changes
    },
    report(
      id: string,
      hash: string,
      device: string | null,
      interval: number,
      sample: Row | null,
      apps: string | null
    ) {
      cleanup(Date.now())
      return transaction(() => {
        const now = Date.now()
        if (
          !sql(`UPDATE devices SET device=COALESCE(?,device),lastSeenMs=?,intervalSeconds=?,paused=?,apps=COALESCE(?,apps)
          WHERE id=? AND hash=?`).run(
            device,
            now,
            interval,
            Number(sample === null),
            apps,
            id,
            hash
          ).changes
        )
          return false
        if (sample) {
          sql("INSERT OR REPLACE INTO samples VALUES(?,?,?)").run(
            id,
            sample.time,
            JSON.stringify(sample)
          )
        }
        // 时间窗和条数分别设限，避免异常设备挤占磁盘。
        sql(`DELETE FROM samples WHERE id=? AND time < max(?,COALESCE(
          (SELECT time FROM samples WHERE id=? ORDER BY time DESC LIMIT 1 OFFSET 1799),0))`).run(
          id,
          now - history,
          id
        )
        // 每台只保留当前最多 50 个引用；省略 apps 时仍可重试缺图。
        if (apps !== null)
          sql(`DELETE FROM icons WHERE id=? AND NOT EXISTS (
            SELECT 1 FROM json_each(?) WHERE value->>'icon'=icons.icon
          )`).run(id, apps)
        return sql(`SELECT DISTINCT a.value->>'icon' AS icon
          FROM devices d, json_each(d.apps) a
          WHERE d.id=? AND a.value->>'icon' IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM icons i WHERE i.id=d.id AND i.icon=a.value->>'icon'
          )`)
          .all(id)
          .map((row) => String(row.icon))
      })
    },
    snapshot(id: string | null) {
      const now = Date.now()
      cleanup(now)
      const since = now - (id ? history : 60_000)
      const devices = sql(`SELECT id,device,lastSeenMs,intervalSeconds,paused,
          (SELECT json_group_array(json(CASE
            WHEN i.icon IS NULL THEN json_remove(a.value,'$.icon') ELSE a.value END))
           FROM json_each(d.apps) a LEFT JOIN icons i
           ON i.id=d.id AND i.icon=a.value->>'icon') AS apps
        FROM devices d WHERE ? IS NULL OR id=? ORDER BY position LIMIT 6`)
        .all(id, id)
        .map((row) => ({
          ...row,
          device: JSON.parse(String(row.device)),
          apps: JSON.parse(String(row.apps ?? "[]")),
          paused: !!row.paused,
          samples: sql(
            "SELECT sample FROM samples WHERE id=? AND time BETWEEN ? AND ? ORDER BY time"
          )
            .all(row.id, since, now)
            .map((item) => JSON.parse(String(item.sample))),
        }))
      return { devices }
    },
  }
}

let store: ReturnType<typeof open> | undefined
export function remoteStore(path: string) {
  if (store?.path !== path) {
    store?.close()
    store = undefined
    store = open(path)
  }
  store.cleanup(Date.now())
  return store
}
