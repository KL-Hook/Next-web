import Dashboard from "@/app/dashboard/_components/dashboard"
export const metadata = { title: "设备详情" }
export default async function Page({
  params,
}: {
  params: Promise<{ deviceId: string }>
}) {
  return <Dashboard deviceId={(await params).deviceId} />
}
