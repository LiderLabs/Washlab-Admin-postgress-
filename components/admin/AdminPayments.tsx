'use client'

import { useState, useMemo, useEffect } from "react"
import { useAuth } from "@clerk/nextjs"
import { fetchApi } from "@/lib/api-client"
import type {
  AdminBranch,
  AdminPaymentAnalytics,
  AdminPaymentMethod,
  AdminPaymentStatus,
  AdminPaymentTransaction,
} from "@/lib/admin-api-types"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { DateRangePicker } from "@/components/ui/DateRangePicker"
import { PaymentTable } from "./PaymentTable"
import { PaymentDetailsDialog } from "./PaymentDetailsDialog"
import { Download } from "lucide-react"
import { format } from "date-fns"
import { toast } from "sonner"



const PAGE_SIZE = 200
const EMPTY_ANALYTICS: AdminPaymentAnalytics = {
  totalRevenue: 0,
  cashAmount: 0,
  mobileMoneyAmount: 0,
  cardAmount: 0,
  paystackAmount: 0,
  byDay: {},
  byDayByMethod: {},
}

function downloadCSV(rows: (string | number | null | undefined)[][], filename: string) {
  const csv = rows
    .map(r => r.map(cell => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(","))
    .join("\n")
  const blob = new Blob([csv], { type: "text/csv" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
  toast.success("Exported successfully")
}

const AdminPayments = () => {
  const { getToken } = useAuth()
  const [selectedBranchId, setSelectedBranchId] = useState<string>("all")
  const [selectedStatus, setSelectedStatus] = useState<string>("all")
  const [selectedMethod, setSelectedMethod] = useState<string>("all")
  const [dateFrom, setDateFrom] = useState<Date>(new Date())
  const [dateTo, setDateTo] = useState<Date>(new Date())
  const [selectedPayment, setSelectedPayment] = useState<AdminPaymentTransaction | null>(null)
  const [branchesList, setBranchesList] = useState<AdminBranch[]>([])
  const [branchError, setBranchError] = useState<string | null>(null)
  const [paymentState, setPaymentState] = useState<{
    key: string
    payments: AdminPaymentTransaction[]
    summary: AdminPaymentAnalytics
    error: string | null
  }>({ key: "", payments: [], summary: EMPTY_ANALYTICS, error: null })

  const branchMap = useMemo(
    () => Object.fromEntries(branchesList.map((b) => [b._id, b.name])),
    [branchesList]
  )

  const startTimestamp = useMemo(
    () => new Date(dateFrom).setHours(0, 0, 0, 0),
    [dateFrom]
  )
  const endTimestamp = useMemo(
    () => new Date(dateTo).setHours(23, 59, 59, 999),
    [dateTo]
  )

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    const loadBranches = async () => {
      try {
        const token = await getToken()
        const branches = await fetchApi<AdminBranch[]>(
          "/v1/admin/branches?limit=100&offset=0",
          { token, signal: controller.signal },
        )
        if (active) {
          setBranchesList(branches)
          setBranchError(null)
        }
      } catch (error) {
        if (active) setBranchError(error instanceof Error ? error.message : "Unable to load branches")
      }
    }

    void loadBranches()
    return () => {
      active = false
      controller.abort()
    }
  }, [getToken])

  const startDate = format(dateFrom, "yyyy-MM-dd")
  const endDate = format(dateTo, "yyyy-MM-dd")
  const requestKey = JSON.stringify([
    selectedBranchId,
    selectedStatus,
    selectedMethod,
    startTimestamp,
    endTimestamp,
  ])
  const isLoading = paymentState.key !== requestKey
  const isFullyLoaded = !isLoading && !paymentState.error
  const allPayments = isLoading ? [] : paymentState.payments
  const summary = isLoading ? EMPTY_ANALYTICS : paymentState.summary
  const summaryLoading = isLoading

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    const loadPayments = async () => {
      try {
        const token = await getToken()
        const payments: AdminPaymentTransaction[] = []

        for (let offset = 0; ; offset += PAGE_SIZE) {
          const params = new URLSearchParams({
            limit: String(PAGE_SIZE),
            offset: String(offset),
            startDate: String(startTimestamp),
            endDate: String(endTimestamp),
          })
          if (selectedBranchId !== "all") params.set("branchId", selectedBranchId)
          if (selectedStatus !== "all") params.set("status", selectedStatus)
          if (selectedMethod !== "all") params.set("method", selectedMethod)

          const page = await fetchApi<AdminPaymentTransaction[]>(
            `/v1/admin/payments/transactions?${params}`,
            { token, signal: controller.signal },
          )
          payments.push(...page)
          if (page.length < PAGE_SIZE) break
        }

        const summaryParams = new URLSearchParams({ startDate, endDate })
        if (selectedBranchId !== "all") summaryParams.set("branchId", selectedBranchId)
        const summary = await fetchApi<AdminPaymentAnalytics>(
          `/v1/admin/analytics/payments?${summaryParams}`,
          { token, signal: controller.signal },
        )
        if (active) setPaymentState({ key: requestKey, payments, summary, error: null })
      } catch (error) {
        if (active) {
          setPaymentState({
            key: requestKey,
            payments: [],
            summary: EMPTY_ANALYTICS,
            error: error instanceof Error ? error.message : "Unable to load payments",
          })
        }
      }
    }

    void loadPayments()
    return () => {
      active = false
      controller.abort()
    }
  }, [
    endDate,
    endTimestamp,
    getToken,
    requestKey,
    selectedBranchId,
    selectedMethod,
    selectedStatus,
    startDate,
    startTimestamp,
  ])

  const stats = {
    total: summary.totalRevenue,
    count: allPayments.length,
    mobileMoney: summary.mobileMoneyAmount,
    card: summary.cardAmount,
    cash: summary.cashAmount,
  }

  const handleViewDetails = (payment: AdminPaymentTransaction) => setSelectedPayment(payment)

  const handleClearFilters = () => {
    setSelectedBranchId("all")
    setSelectedStatus("all")
    setSelectedMethod("all")
    setDateFrom(new Date())
    setDateTo(new Date())
  }

  const handleExport = () => {
    if (allPayments.length === 0) {
      toast.error("No payments to export")
      return
    }

    const rows: (string | number | null | undefined)[][] = [
      [
        "Date", "Time", "Transaction Ref", "Order Number", "Customer Name",
        "Branch", "Payment Method", "Amount (GHS)", "Status", "Gateway Reference",
      ],
      ...allPayments.map((payment) => {
        const createdAt = new Date(payment.createdAt)
        return [
          format(createdAt, "yyyy-MM-dd"),
          format(createdAt, "HH:mm:ss"),
          payment.gatewayReference || payment.id,
          payment.orderNumber || "",
          payment.customerName || "",
          payment.branchName || branchMap[payment.branchId] || "",
          payment.method,
          (Number(payment.amountPesewas) / 100).toFixed(2),
          payment.status,
          payment.gatewayReference || "",
        ]
      }),
    ]

    downloadCSV(
      rows,
      `payments-${format(dateFrom, "yyyy-MM-dd")}-to-${format(dateTo, "yyyy-MM-dd")}.csv`
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Payment History</h1>
          <p className="text-sm text-muted-foreground mt-1">View and manage all payment transactions</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={handleExport}
          disabled={allPayments.length === 0 || !isFullyLoaded}
          title={!isFullyLoaded ? "Still loading all matching transactions..." : undefined}
          className="h-9 gap-1.5 w-full sm:w-auto"
        >
          <Download className="w-3.5 h-3.5" />
          {isFullyLoaded
            ? `Export CSV${allPayments.length > 0 ? ` (${allPayments.length})` : ''}`
            : `Loading... (${allPayments.length} so far)`}
        </Button>
      </div>

      {(branchError || (!isLoading && paymentState.error)) && (
        <p className="text-sm text-destructive">
          Unable to load payment data: {branchError || paymentState.error}
        </p>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-full sm:w-auto">
          <DateRangePicker
            from={dateFrom}
            to={dateTo}
            onChange={(f, t) => {
              setDateFrom(f)
              setDateTo(t)
            }}
          />
        </div>

        <Select value={selectedBranchId} onValueChange={setSelectedBranchId}>
          <SelectTrigger className="w-full sm:w-36 h-9 text-sm">
            <SelectValue placeholder="All Branches" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Branches</SelectItem>
            {branchesList.map((branch) => (
              <SelectItem key={branch._id} value={branch._id}>
                {branch.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={selectedStatus} onValueChange={setSelectedStatus}>
          <SelectTrigger className="w-full sm:w-36 h-9 text-sm">
            <SelectValue placeholder="All Statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="paid">Paid</SelectItem>
            <SelectItem value="failed">Failed</SelectItem>
            <SelectItem value="refunded">Refunded</SelectItem>
          </SelectContent>
        </Select>

        <Select value={selectedMethod} onValueChange={setSelectedMethod}>
          <SelectTrigger className="w-full sm:w-36 h-9 text-sm">
            <SelectValue placeholder="All Methods" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Methods</SelectItem>
            <SelectItem value="mobile_money">Mobile Money</SelectItem>
            <SelectItem value="card">Card</SelectItem>
            <SelectItem value="cash">Cash</SelectItem>
            <SelectItem value="voucher">Voucher</SelectItem>
            <SelectItem value="subscription">Subscription</SelectItem>
          </SelectContent>
        </Select>

        <Button variant="outline" size="sm" onClick={handleClearFilters} className="h-9 w-full sm:w-auto">
          Clear Filters
        </Button>
      </div>

      {/* Stats Grid */}
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-5">
        <Card className="col-span-2 lg:col-span-1 bg-gradient-to-br from-blue-500/10 to-blue-600/10 border-blue-200 dark:border-blue-800">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Revenue</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {summaryLoading ? <span className="inline-block h-6 w-20 rounded bg-muted animate-pulse" /> : `₵${stats.total.toFixed(2)}`}
            </div>
            <p className="text-xs text-muted-foreground">Received payments</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Transactions</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {summaryLoading ? <span className="inline-block h-6 w-12 rounded bg-muted animate-pulse" /> : stats.count}
            </div>
            <p className="text-xs text-muted-foreground">All payments</p>
          </CardContent>
        </Card>

        <Card className="border-orange-200 dark:border-orange-800 bg-orange-50/50 dark:bg-orange-950/20">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Mobile Money</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-600">
              {summaryLoading ? <span className="inline-block h-6 w-20 rounded bg-muted animate-pulse" /> : `₵${stats.mobileMoney.toFixed(2)}`}
            </div>
            <p className="text-xs text-muted-foreground">MoMo payments</p>
          </CardContent>
        </Card>

        <Card className="border-purple-200 dark:border-purple-800 bg-purple-50/50 dark:bg-purple-950/20">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Card</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-purple-600">
              {summaryLoading ? <span className="inline-block h-6 w-20 rounded bg-muted animate-pulse" /> : `₵${stats.card.toFixed(2)}`}
            </div>
            <p className="text-xs text-muted-foreground">Card payments</p>
          </CardContent>
        </Card>

        <Card className="border-green-200 dark:border-green-800 bg-green-50/50 dark:bg-green-950/20">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Cash</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">
              {summaryLoading ? <span className="inline-block h-6 w-20 rounded bg-muted animate-pulse" /> : `₵${stats.cash.toFixed(2)}`}
            </div>
            <p className="text-xs text-muted-foreground">Cash payments</p>
          </CardContent>
        </Card>
      </div>

      {/* Payments Table — auto-chained pagination loads everything in the
          background in safe 200-item batches, no manual Load More needed */}
      <PaymentTable
        payments={allPayments}
        isLoading={isLoading}
        onViewDetails={handleViewDetails}
      />
      {!isFullyLoaded && !isLoading && (
        <p className="text-xs text-muted-foreground text-center">
          Loading more transactions... ({allPayments.length} loaded so far)
        </p>
      )}

      {selectedPayment && (
        <PaymentDetailsDialog
          payment={selectedPayment}
          open={!!selectedPayment}
          onOpenChange={(open) => !open && setSelectedPayment(null)}
        />
      )}
    </div>
  )
}

export default AdminPayments
