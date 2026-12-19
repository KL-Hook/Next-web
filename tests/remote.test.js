import { test } from "node:test"
import assert from "node:assert/strict"
import { createHash, randomBytes } from "node:crypto"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

// Node 原生 TS 加载器不解析 tsconfig 的 @/ 别名。
if (!process.versions.bun) {
  const { registerHooks } = await import("node:module")
  registerHooks({
    resolve(specifier, context, next) {
      if (specifier.startsWith("@/lib/monitor/remote"))
        return {
          url: new URL(`../${specifier.slice(2)}.ts`, import.meta.url).href,
          shortCircuit: true,
        }
      return next(specifier, context)
    },
  })
}
const routes = {}
for (const name of [
  "login",
  "logout",
  "code",
  "pair",
  "report",
  "icon",
  "revoke",
  "unpair",
  "stream",
]) {
  const route = await import(`../app/api/dashboard/${name}/route.ts`)
  routes[name] = route.POST ?? route.GET
}

test("远程存储：保留最新 1800 条，跨设备清理离线样本", async () => {
  const { remoteStore } = await import("../lib/monitor/remote-store.ts")
  const SQLite = process.versions.bun
    ? process.getBuiltinModule("bun:sqlite").Database
    : process.getBuiltinModule("node:sqlite").DatabaseSync
  const dir = mkdtempSync(join(tmpdir(), "qt-store-"))
  const path = join(dir, "monitor.sqlite")
  const original = Date.now
  let now = original()
  const db = new SQLite(path)
  try {
    Date.now = () => now
    const store = remoteStore(path)
    for (const id of ["active", "offline"]) {
      store.issue(id)
      assert.equal(store.pair(id, id, id, "{}"), 200)
    }
    const report = (id, time) =>
      assert.ok(store.report(id, id, null, 5, { time }, null))
    const count = (id) =>
      db.prepare("SELECT count(*) AS n FROM samples WHERE id=?").get(id).n
    db.prepare(
      `WITH RECURSIVE seq(n) AS (
      VALUES(1) UNION ALL SELECT n+1 FROM seq WHERE n<1799
    ) INSERT INTO samples SELECT 'active', ?-n, '{}' FROM seq`
    ).run(now)
    report("active", now)
    assert.equal(count("active"), 1800)
    report("active", now - 1800)
    assert.equal(count("active"), 1800)
    assert.equal(
      db.prepare("SELECT min(time) AS t FROM samples").get().t,
      now - 1799
    )

    const cutoff = now - 30 * 60_000
    report("offline", cutoff)
    report("offline", cutoff + 60_000)
    assert.equal(count("offline"), 2)
    now += 59_999
    store.snapshot("active")
    assert.equal(count("offline"), 2)
    now++
    store.snapshot("active")
    assert.equal(count("offline"), 1)
    assert.deepEqual(store.snapshot("offline").devices[0].samples, [
      { time: cutoff + 60_000 },
    ])
    now += 60_000
    report("active", now)
    assert.equal(count("offline"), 0)
  } finally {
    Date.now = original
    db.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test("远程看板：配置、认证、配对、上报、时间窗和撤销", async () => {
  const dir = mkdtempSync(join(tmpdir(), "qt-dashboard-"))
  const path = join(dir, "monitor.sqlite")
  const secret = randomBytes(32).toString("hex")
  const env = process.env
  const old = {
    QT_DASHBOARD_SECRET: env.QT_DASHBOARD_SECRET,
    QT_DASHBOARD_DB: env.QT_DASHBOARD_DB,
  }
  let cookie = ""
  const call = (
    name,
    data,
    headers = {},
    base = "https://test.example",
    query = "",
    signal
  ) =>
    routes[name](
      new Request(`${base}/api/dashboard/${name}${query}`, {
        method: name === "stream" ? "GET" : "POST",
        headers: { "content-type": "application/json", cookie, ...headers },
        body: JSON.stringify(data),
        signal,
      })
    )
  async function snapshot(id) {
    const response = await call(
      "stream",
      undefined,
      {},
      undefined,
      id ? `?id=${id}` : ""
    )
    assert.equal(response.status, 200)
    assert.match(response.headers.get("content-type"), /event-stream/)
    const reader = response.body.getReader()
    const { value } = await reader.read()
    await reader.cancel()
    return JSON.parse(new TextDecoder().decode(value).slice(6)).devices
  }
  try {
    delete env.QT_DASHBOARD_SECRET
    env.QT_DASHBOARD_DB = path
    for (const name of Object.keys(routes))
      assert.equal((await call(name)).status, 404)
    env.QT_DASHBOARD_SECRET = "x".repeat(35)
    assert.equal((await call("login")).status, 404)
    env.QT_DASHBOARD_SECRET = secret
    env.QT_DASHBOARD_DB = "relative.db"
    assert.equal((await call("login")).status, 404)
    env.QT_DASHBOARD_DB = path
    for (const name of [
      "stream",
      "logout",
      "code",
      "revoke",
      "report",
      "unpair",
    ])
      assert.equal((await call(name)).status, 401)
    assert.equal(
      (await call("login", { secret }, {}, "http://test.example")).status,
      403
    )
    assert.equal(
      (await call("login", { secret }, { origin: "https://other.example" }))
        .status,
      403
    )
    assert.equal(
      (await call("login", { secret: "a".repeat(70000) })).status,
      413
    )
    assert.equal((await call("login", { secret: "wrong" })).status, 401)
    const local = await call("login", { secret }, {}, "http://127.0.0.1:3000")
    assert.equal(local.status, 200)
    assert.doesNotMatch(local.headers.get("set-cookie"), /Secure/)
    const login = await call("login", { secret })
    assert.match(login.headers.get("cache-control"), /no-store/)
    const set = login.headers.get("set-cookie")
    for (const flag of ["HttpOnly", "SameSite=Strict", "Secure"])
      assert.ok(set.includes(flag))
    cookie = set.split(";")[0]
    const device = {
      name: "测试机",
      hostname: "host",
      os: "Linux",
      osId: "linux",
      kernel: "",
      arch: "x86_64",
      cpu: "",
      appVersion: "1",
      cores: 0,
      threads: 0,
      memoryBytes: 0,
      diskBytes: 0,
      bootTimeMs: 0,
    }
    const issue = async () => (await (await call("code")).json()).code
    const code = await issue()
    assert.equal(
      (await call("pair", { code, device: { ...device, cores: "0" } })).status,
      400
    )
    const { id, token } = await (await call("pair", { code, device })).json()
    assert.equal((await call("pair", { code, device })).status, 401)
    const db = readFileSync(path)
    for (const value of [secret, token, code, cookie.split("=")[1]])
      assert.ok(!db.includes(value))
    const auth = { authorization: `Bearer ${token}` }
    const sample = {
      time: Date.now(),
      cpuPercent: 2.35,
      memoryUsed: 0,
      memoryTotal: 0,
      diskUsed: 0,
      diskTotal: 0,
      diskReadBytesPerSecond: 1.5,
      diskWriteBytesPerSecond: 0,
      networkReceivedBytesPerSecond: 0,
      networkTransmittedBytesPerSecond: 0,
    }
    const report = { id, intervalSeconds: 30, sample }
    assert.equal(
      (
        await call("report", report, {
          authorization: `Bearer ${"a".repeat(43)}`,
        })
      ).status,
      401
    )
    assert.equal(
      (
        await call(
          "report",
          { ...report, sample: { ...sample, cpuPercent: 101 } },
          auth
        )
      ).status,
      400
    )
    for (const age of [1900000, 90000, 0, 0])
      assert.equal(
        (
          await call(
            "report",
            { ...report, sample: { ...sample, time: sample.time - age } },
            auth
          )
        ).status,
        200
      )
    const [row] = await snapshot()
    assert.deepEqual(row.samples, [sample])
    assert.equal(row.paused, false)
    assert.deepEqual(row.device, device)
    assert.deepEqual(row.apps, [])
    const apps = [
      {
        id: "google-chrome",
        name: "Google Chrome",
        todaySeconds: 60,
        weekSeconds: 120,
        monthSeconds: 300,
        running: true,
      },
    ]
    assert.equal(
      (
        await call(
          "report",
          { ...report, sample: null, apps: [{ id: "", name: "bad" }] },
          auth
        )
      ).status,
      400
    )
    assert.equal(
      (await call("report", { ...report, sample: null, apps }, auth)).status,
      200
    )
    assert.deepEqual((await snapshot(id))[0].apps, apps)
    assert.deepEqual(
      (await snapshot(id))[0].samples.map((s) => s.time),
      [sample.time - 90000, sample.time]
    )
    assert.equal(
      (await call("report", { ...report, sample: null }, auth)).status,
      200
    )
    assert.deepEqual((await snapshot(id))[0].apps, apps)
    assert.equal((await snapshot())[0].paused, true)

    const setIntervalOriginal = globalThis.setInterval
    const dateNowOriginal = Date.now
    const decoder = new TextDecoder()
    let tick
    let now = dateNowOriginal()
    let liveReader
    try {
      globalThis.setInterval = (callback) => {
        tick = callback
        return setIntervalOriginal(callback, 60_000)
      }
      Date.now = () => now
      liveReader = (await call("stream")).body.getReader()
      globalThis.setInterval = setIntervalOriginal
      assert.match(decoder.decode((await liveReader.read()).value), /^data:/)
      const nextFrame = liveReader.read()
      tick()
      now += 16_000
      tick()
      assert.equal(decoder.decode((await nextFrame).value), ": heartbeat\n\n")
      assert.equal((await call("report", report, auth)).status, 200)
      tick()
      const updated = decoder.decode((await liveReader.read()).value)
      assert.equal(JSON.parse(updated.slice(6)).devices[0].paused, false)
    } finally {
      globalThis.setInterval = setIntervalOriginal
      Date.now = dateNowOriginal
      await liveReader?.cancel()
    }

    const peers = [{ id, token }]
    for (let i = 0; i < 5; i++)
      peers.push(
        await (await call("pair", { code: await issue(), device })).json()
      )
    const ids = peers.map((peer) => peer.id)
    const { GET } = await import("../app/api/dashboard/icon/route.ts")
    const data = "UklGRiIAAABXRUJQVlA4TBUAAAAvR8ARAAcQ/Y/+B4CE8H++FNH/1BAA"
    const digest = (value) =>
      createHash("sha256").update(Buffer.from(value, "base64")).digest("hex")
    const icon = digest(data)
    const payload = { id, icon, data }
    const get = (deviceId, headers = { cookie }) =>
      GET(
        new Request(
          `https://test.example/api/dashboard/icon?id=${deviceId}&icon=${icon}`,
          { headers }
        )
      )
    const sync = (list) => call("report", { ...report, apps: list }, auth)
    const app = { ...apps[0], icon }
    for (const invalid of [icon.toUpperCase(), icon.slice(1), null, 123])
      assert.equal((await sync([{ ...app, icon: invalid }])).status, 400)
    assert.equal((await call("icon", payload)).status, 401)
    assert.equal((await call("icon", payload, auth)).status, 404)
    assert.equal((await get(id, auth)).status, 401)
    assert.equal((await get("bad")).status, 400)
    for (const bad of [
      "UklGRiIAAABXRUJQVlA4TBUAAAAvRsARAAcQ/Y/+B4CE8H++FNH/1BAA",
      "YWJj",
      data.slice(0, -8) + "AAAAAAAA",
    ]) {
      const wrong = digest(bad)
      await sync([{ ...app, icon: wrong }])
      assert.equal(
        (await call("icon", { id, icon: wrong, data: bad }, auth)).status,
        400
      )
    }
    const missing = { ok: true, missingIcons: [icon] }
    assert.deepEqual(
      await (await sync([app, { ...app, id: "other" }])).json(),
      missing
    )
    assert.deepEqual(await (await sync(undefined)).json(), missing)
    for (const bad of [data + "\n", data.replace("/", "_"), "YWJj"])
      assert.equal(
        (await call("icon", { ...payload, data: bad }, auth)).status,
        400
      )
    assert.equal(
      (await call("icon", { ...payload, data: "A".repeat(32772) }, auth))
        .status,
      413
    )
    assert.deepEqual((await snapshot(id))[0].apps, [
      apps[0],
      { ...apps[0], id: "other" },
    ])
    assert.equal((await call("icon", payload, auth)).status, 200)
    assert.deepEqual((await snapshot(id))[0].apps, [
      app,
      { ...app, id: "other" },
    ])
    assert.deepEqual(await (await sync([app])).json(), { ok: true })
    assert.deepEqual((await snapshot(id))[0].apps, [app])
    const image = await get(id)
    assert.equal(image.headers.get("content-type"), "image/webp")
    assert.match(image.headers.get("cache-control"), /private/)
    assert.equal(
      Buffer.from(await image.arrayBuffer()).toString("base64"),
      data
    )
    const second = { authorization: `Bearer ${peers[1].token}` }
    assert.deepEqual(
      await (
        await call("report", { ...report, id: ids[1], apps: [app] }, second)
      ).json(),
      missing
    )
    assert.equal((await get(ids[1])).status, 404)
    assert.deepEqual(
      (await snapshot()).find((row) => row.id === ids[1]).apps,
      apps
    )
    const other = { ...payload, id: ids[1] }
    assert.equal((await call("icon", other, auth)).status, 401)
    assert.equal((await call("icon", other, second)).status, 200)
    for (const list of [apps, []]) {
      await sync(list)
      assert.equal((await get(id)).status, 404)
      assert.equal((await get(ids[1])).status, 200)
      assert.deepEqual(await (await sync([app])).json(), missing)
      assert.equal((await call("icon", payload, auth)).status, 200)
    }
    const retry = { code: await issue(), device }
    assert.equal((await call("pair", retry)).status, 409)
    assert.equal((await call("pair", { code, device })).status, 401)
    assert.deepEqual(
      (await snapshot()).map((row) => row.id),
      ids
    )
    assert.equal((await call("unpair", { id: ids[1] }, auth)).status, 401)
    assert.equal((await call("unpair", { id }, auth)).status, 200)
    assert.equal((await call("pair", retry)).status, 200)
    assert.equal((await call("pair", retry)).status, 401)
    assert.equal((await call("report", report, auth)).status, 401)
    assert.equal((await call("revoke", { id: ids[1] })).status, 200)
    assert.equal((await get(id)).status, 404)
    assert.equal((await get(ids[1])).status, 404)
    assert.deepEqual(await snapshot(ids[1]), [])
    for (let i = 0; i < 14; i++) {
      const abort = new AbortController()
      const res = await call(
        "stream",
        undefined,
        {},
        undefined,
        "",
        abort.signal
      )
      assert.equal(res.status, 200)
      abort.abort()
    }
    assert.equal((await call("logout")).status, 200)
    assert.equal((await call("stream")).status, 401)
    for (let i = 0; i < 12; i++) await call("login", { secret: "bad" })
    assert.equal((await call("login", { secret })).status, 429)
  } finally {
    for (const [key, value] of Object.entries(old)) {
      if (value === undefined) delete env[key]
      else env[key] = value
    }
    rmSync(dir, { recursive: true, force: true })
  }
})
