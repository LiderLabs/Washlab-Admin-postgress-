"use client"

import { useAuth } from "@clerk/nextjs"
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { fetchApi } from "@/lib/api-client"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Repeat, ArrowRight } from "lucide-react"
import { format } from "date-fns"

const STATUS_STYLES: Record<string, string> = {
  active: "bg-green-100 text-green-700",
  expired: "bg-amber-100 text-amber-700",
  exhausted: "bg-blue-100 text-blue-700",
  cancelled: "bg-red-100 text-red-700",
}

export default function SubscriptionsOverviewCard({
  branches = [],
}: {
  branches?: SubscriptionBranch[]
}) {
  const router = useRouter()
  const { getToken } = useAuth()
  const [recent, setRecent] = useState<Subscription[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    const controller = new AbortController()

    const loadSubscriptions = async () => {
      try {
        const token = await getToken()
        const subscriptions = await fetchApi<Subscription[]>(
          "/v1/admin/subscriptions/active?limit=5&offset=0",
          { token, signal: controller.signal },
        )
        if (active) {
          setRecent(subscriptions)
          setError(null)
        }
      } catch (requestError) {
        if (active) {
          setError(requestError instanceof Error ? requestError.message : "Unable to load subscriptions")
        }
      }
    }

    void loadSubscriptions()
    return () => {
      active = false
      controller.abort()
    }
  }, [getToken])

  const branchName = (id?: string | null) => branches.find((branch) => branch._id === id)?.name ?? "—"

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Repeat className="w-4 h-4" /> Subscriptions
            </CardTitle>
            <CardDescription className="text-xs">Most recently active subscriptions</CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" className="h-7 text-xs px-2 text-muted-foreground hover:text-foreground" onClick={() => router.push("/dashboard/subscriptions")}>
              View all <ArrowRight className="w-3 h-3 ml-1" />
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-y border-border bg-muted/30">
                {["Customer", "Plan", "Campus", "Loads left", "Status"].map((h) => (
                  <th key={h} className="text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground px-4 py-3">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {error ? (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-sm text-destructive">Unable to load subscriptions: {error}</td></tr>
              ) : recent === null ? (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-sm text-muted-foreground">Loading…</td></tr>
              ) : recent.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-sm text-muted-foreground">No subscriptions yet</td></tr>
              ) : (
                recent.map((s) => (
                  <tr key={s.id} className="border-b border-border hover:bg-muted/20 transition-colors">
                    <td className="px-4 py-3">
                      <p className="text-sm font-semibold">{s.customerName}</p>
                      <p className="text-xs text-muted-foreground">{s.phoneNumber}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-sm">{s.planName}</p>
                      <p className="text-xs text-muted-foreground">{format(new Date(s.createdAt), "MMM d, h:mm a")}</p>
                    </td>
                    <td className="px-4 py-3 text-sm text-muted-foreground">{branchName(s.purchaseBranchId)}</td>
                    <td className="px-4 py-3 text-sm">
                      <span className="font-semibold">{s.loadsRemaining}</span>
                      <span className="text-muted-foreground"> / {s.loadsTotal}</span>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="secondary" className={`text-xs ${STATUS_STYLES[s.status] ?? "bg-gray-100 text-gray-700"}`}>
                        {String(s.status).replace("_", " ")}
                      </Badge>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  )
}

type Subscription = {
  id: string
  customerName: string
  phoneNumber: string
  planName: string
  purchaseBranchId: string | null
  loadsRemaining: number
  loadsTotal: number
  status: string
  createdAt: string
}

type SubscriptionBranch = { _id: string; name: string }
