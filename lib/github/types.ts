export type ContributionDay = {
  date: string
  count: number
  level: 0 | 1 | 2 | 3 | 4
}
export type ContributionCalendar = {
  days: ContributionDay[]
  total: number
  source: "github" | "snapshot"
  updatedAt?: string
}
