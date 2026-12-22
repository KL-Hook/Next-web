import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { createServer } from "node:net"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { exchangeMonitorRequest } from "../lib/monitor/socket"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import AppUsagePanel from "../app/dashboard/_components/app-view"
import {
  AddGuide,
  DeviceContent,
  DeviceSwitcher,
} from "../app/dashboard/_components/device-panel"

test("本地监控管道处理分片、空帧和无效长度，Unix 保留 EOF 响应", async () => {
  const dir = await mkdtemp(join(tmpdir(), "qt-monitor-"))
  const path =
    process.platform === "win32"
      ? String.raw`\\.\pipe\qt-monitor-test-${process.pid}`
      : join(dir, "socket")
  let reply
  const server = createServer((socket) => {
    socket.on("error", () => socket.destroy())
    socket.once("data", () => reply(socket))
  })
  try {
    await new Promise((resolve, reject) => {
      server.once("error", reject)
      server.listen(path, resolve)
    })
    const request = (framed = true) =>
      exchangeMonitorRequest(
        Buffer.alloc(16),
        8,
        new AbortController().signal,
        path,
        framed
      )
    reply = (socket) => {
      socket.write(Buffer.from([2, 0]))
      setTimeout(() => socket.write(Buffer.from([0, 0, 123, 125])), 10)
    }
    expect((await request()).toString()).toBe("{}")
    reply = (socket) => socket.write(Buffer.alloc(4))
    expect((await request()).length).toBe(0)
    reply = (socket) => socket.write(Buffer.from([9, 0, 0, 0]))
    await expect(request()).rejects.toThrow("监控响应长度无效")
    reply = (socket) => socket.end(Buffer.from([2, 0, 0, 0, 123]))
    await expect(request()).rejects.toThrow()
    reply = (socket) => socket.end("{}")
    expect((await request(false)).toString()).toBe("{}")
  } finally {
    await new Promise((resolve) => server.close(resolve))
    await rm(dir, { recursive: true, force: true })
  }
})

const localDevice = localEntry(
  undefined,
  { running: true, samples: [{ time: 1000, cpuPercent: 10 }] },
  true,
  1000,
  60000
)
function content(props = {}) {
  return renderToStaticMarkup(
    createElement(DeviceContent, {
      local: true,
      localDevice,
      devices: [{ ...localDevice, id: "remote-a" }],
      now: 1000,
      ready: true,
      ...props,
    })
  )
}

test("本机与远程同显，远程断线不影响本机", () => {
  const html = content({ disconnected: true })
  for (const text of [
    "/dashboard/local",
    "/dashboard/remote-a",
    "本机直连",
    "远程共享",
    "在线",
    "离线",
  ])
    expect(html).toContain(text)
})
test("本机详情不可撤销，远程详情保留移除入口", () => {
  const html = content({ deviceId: "local" })
  expect(html).not.toContain("移除设备")
  expect(html).toContain("不可撤销")
  const remote = content({ deviceId: "remote-a" })
  expect(remote).toContain("移除设备")
  expect(remote).toContain('type="password"')
  expect(remote).toContain("设备移除密钥")
})
test("添加设备说明区分开发版直连和远程配对", () => {
  const guide = (kind) =>
    renderToStaticMarkup(
      createElement(AddGuide, {
        kind,
        remote: true,
        origin: "https://example.org",
      })
    )
  expect(guide("local")).toContain("仅开发版")
  const html = guide("remote")
  for (const text of [
    "站点根地址",
    "看板连接",
    "一次性配对码",
    "https://example.org",
    "5 分钟内有效",
    "只能使用一次",
  ])
    expect(html).toContain(text)
  expect(html).not.toContain("expiresAt")
  expect(html).not.toContain("接口")
})
test("桌面端空快照和断线显示可操作提示，不阻塞远程设备", () => {
  for (const snapshot of [true, false]) {
    const html = content({
      localDevice: localEntry(
        undefined,
        { running: false, disconnected: !snapshot, samples: [] },
        snapshot,
        1000,
        60000
      ),
    })
    expect(html).toContain("本机直连不可用")
    expect(html).toContain("桌面开发版")
    expect(html).not.toContain("正在连接")
    expect(html).toContain("远程共享")
  }
})
import {
  localEntry,
  mergeDevices,
  readMessages,
  stateOf,
} from "../app/dashboard/_components/devices"

test("本机快照及增量保留设备，区分过期、暂停和离线", () => {
  const first = localEntry(
    undefined,
    { running: true, device: { name: "本机" }, samples: [{ time: 1000 }] },
    true,
    1000,
    60000
  )
  expect(first.id).toBe("local")
  const entry = localEntry(
    first,
    { running: true, samples: [{ time: 62000 }] },
    false,
    62000,
    60000
  )
  expect(entry.device).toEqual(first.device)
  expect(entry.samples).toEqual([{ time: 62000 }])
  expect(stateOf(entry, 63000, false)).toBe("在线")
  expect(stateOf(entry, 70000, false)).toBe("过期")
  expect(stateOf({ ...entry, paused: true }, 70000, false)).toBe("暂停")
  expect(stateOf(entry, 63000, true)).toBe("离线")
  expect(stateOf(entry, 100000, false)).toBe("离线")
})
test("远程设备顺序稳定，裁剪历史、去重并移除撤销项", () => {
  const a = {
    id: "a",
    samples: [{ time: 1 }, { time: 10000 }, { time: 65000 }],
  }
  const b = { id: "b", samples: [] }
  const result = mergeDevices(
    [a, b, { id: "c" }],
    [b, { id: "a", samples: [{ time: 65000 }, { time: 66000 }] }],
    60000
  )
  expect(result.map((d) => d.id)).toEqual(["a", "b"])
  expect(result[0].samples.map((s) => s.time)).toEqual([10000, 65000, 66000])
})
test("列表连续更新后可切换到新增设备，当前设备移除后仍可选择唯一剩余设备", async () => {
  const a = { ...localDevice, id: "remote-a" }
  const b = { ...localDevice, id: "remote-b" }
  const stream = new ReadableStream({
    start(controller) {
      for (const devices of [[a], [a, b], [b], []])
        controller.enqueue(
          new TextEncoder().encode(`data: ${JSON.stringify({ devices })}\n\n`)
        )
      controller.close()
    },
  })
  const views = []
  await readMessages(stream, (options) => {
    views.push(
      renderToStaticMarkup(
        createElement(DeviceSwitcher, { deviceId: a.id, options })
      )
    )
  })
  expect(views[0]).toBe("")
  expect(views[1]).toContain(b.id)
  expect(views[2]).not.toContain(a.id)
  expect(views[2]).toContain(b.id)
  expect(views[2]).toContain("请选择设备")
  expect(views[3]).toBe("")
  expect(content({ deviceId: a.id, devices: [] })).toContain(
    "设备不存在或已移除"
  )
})

const uuid = "12345678-abcd-4567-8123-123456789abc"
const icon = "0123456789abcdef".repeat(4)
const app = {
  id: "trae",
  name: "Trae",
  todaySeconds: 10,
  weekSeconds: 20,
  monthSeconds: 30,
  running: true,
}
function appList(entry) {
  return renderToStaticMarkup(
    createElement(AppUsagePanel, { deviceId: entry.id, apps: entry.apps })
  )
}

test("本机快照的图标在增量中保留，优先按需直连本机接口", () => {
  const first = localEntry(
    undefined,
    { running: true, apps: [{ ...app, icon }] },
    true,
    1000,
    60000
  )
  const html = appList(localEntry(first, { running: true }, false, 2000, 60000))
  expect(html).toContain(`src="/api/monitor/icon?icon=${icon}"`)
  expect(html).toContain('loading="lazy"')
  expect(html).not.toContain("trae.webp")
})

test("远程 SSE 合并后图标按设备 UUID 和哈希取用", async () => {
  const entry = { ...localDevice, id: uuid, apps: [{ ...app, icon }] }
  const stream = new Response(
    `data: ${JSON.stringify({ devices: [entry] })}\n\n`
  ).body
  let html
  await readMessages(stream, (entries) => {
    html = appList(mergeDevices([{ ...entry, apps: [] }], entries, 60000)[0])
  })
  expect(html).toContain(
    `src="/api/dashboard/icon?id=${uuid}&amp;icon=${icon}"`
  )
  expect(html).not.toContain("/api/monitor/")
})

test("旧应用和无效来源只用品牌或通用图标", () => {
  for (const value of [
    undefined,
    icon.toUpperCase(),
    icon.slice(1),
    icon + "a",
    "https://example.org/icon",
    [icon],
  ]) {
    const html = appList({ id: uuid, apps: [{ ...app, icon: value }] })
    expect(html).not.toContain("<img")
    expect(html).not.toContain("/api/")
  }
  expect(appList({ id: `${uuid}&x`, apps: [{ ...app, icon }] })).not.toContain(
    "/api/"
  )
  const fallback = (name) =>
    appList({ id: "local", apps: [{ ...app, id: name, name }] })
  expect(fallback("Chrome")).toContain("#4285F4")
  expect(fallback("Unknown")).toContain("lucide-app-window")
})

test("SSE 支持分片、心跳及多帧", async () => {
  const stream = new ReadableStream({
    start(c) {
      for (const part of [
        ': heartbeat\n\ndata: {"dev',
        'ices":[]}\r\n\r',
        '\ndata:{"devices":[]}\n\n',
      ])
        c.enqueue(new TextEncoder().encode(part))
      c.close()
    },
  })
  const messages = []
  await readMessages(stream, (devices) => messages.push(devices))
  expect(messages).toEqual([[], []])
})
