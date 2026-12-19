import { connection } from "next/server"
import DevicePanel from "./device-panel"

export default async function Dashboard({ deviceId }: { deviceId?: string }) {
  await connection()
  const remote = Boolean(
    process.env.QT_DASHBOARD_SECRET && process.env.QT_DASHBOARD_DB
  )
  const local = process.env.NODE_ENV === "development"
  return (
    <section className="site-page -mt-6 space-y-5 sm:-mt-10">
      {remote || local ? (
        <DevicePanel
          key={deviceId}
          local={local}
          remote={remote}
          deviceId={deviceId}
        />
      ) : (
        <p className="text-muted-foreground">资源监控未开放。</p>
      )}
    </section>
  )
}
