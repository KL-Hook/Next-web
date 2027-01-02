// 认证接口的全局固定桶（与看板接口同一策略：不采信转发 IP）。
const limits = {
  code: 10,
  verify: 30,
  login: 20,
  forgot: 10,
  reset: 20,
  password: 10,
} as const
type Action = keyof typeof limits
const buckets = new Map<Action, { until: number; count: number }>()

export function allowed(action: Action): boolean {
  const now = Date.now()
  let bucket = buckets.get(action)
  if (!bucket || bucket.until <= now) {
    bucket = { until: now + 60_000, count: 0 }
    buckets.set(action, bucket)
  }
  return ++bucket.count <= limits[action]
}
