'use client'

import { useState, useMemo, useEffect } from 'react'
import { useAuth } from '@clerk/nextjs'
import { fetchApi } from '@/lib/api-client'
import type {
  AdminBranch,
  AdminOrderAnalytics,
  AdminOrderDetails,
  AdminOrderSummary,
} from '@/lib/admin-api-types'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { OrderTable } from './OrderTable'
import { OrderDetailsDialog } from './OrderDetailsDialog'
import {
  Search,
  Filter,
  Loader2,
  CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Download,
} from 'lucide-react'
import { toast } from 'sonner'
import { format, addDays, subDays } from 'date-fns'

const PAGE_SIZE = 200

function downloadCSV(rows: (string | number | null | undefined)[][], filename: string) {
  const csv = rows
    .map((r) => r.map((cell) => '"' + String(cell ?? '').replace(/"/g, '""') + '"').join(','))
    .join('\n')
  const blob = new Blob([csv], { type: 'text/csv' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

function getLocalDayBounds(dateStr: string): { dayStart: number; dayEnd: number } {
  const start = new Date(dateStr + 'T00:00:00')
  const end = new Date(dateStr + 'T00:00:00')
  end.setDate(end.getDate() + 1)
  return { dayStart: start.getTime(), dayEnd: end.getTime() }
}

const AdminOrders = () => {
  const { getToken } = useAuth()
  const [selectedBranchId, setSelectedBranchId] = useState<string>('all')
  const [selectedStatus, setSelectedStatus] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState('')

  const todayStr = format(new Date(), 'yyyy-MM-dd')
  const [selectedDateStr, setSelectedDateStr] = useState<string>(todayStr)

  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null)
  const [showDetailsDialog, setShowDetailsDialog] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [branchesList, setBranchesList] = useState<AdminBranch[]>([])
  const [branchError, setBranchError] = useState<string | null>(null)
  const [orderState, setOrderState] = useState<{
    key: string
    orders: AdminOrderSummary[]
    analytics: AdminOrderAnalytics | null
    error: string | null
  }>({ key: '', orders: [], analytics: null, error: null })
  const [orderDetailsState, setOrderDetailsState] = useState<{
    orderId: string | null
    order: AdminOrderDetails | null
    error: string | null
  }>({ orderId: null, order: null, error: null })

  const { dayStart, dayEnd } = useMemo(
    () => getLocalDayBounds(selectedDateStr),
    [selectedDateStr]
  )

  const searchTerm = searchQuery.trim()
  const requestKey = JSON.stringify([
    selectedBranchId,
    selectedStatus,
    searchTerm,
    selectedDateStr,
  ])
  const hasCurrentOrders = orderState.key === requestKey
  const orders = hasCurrentOrders ? orderState.orders : []
  const isLoading = !hasCurrentOrders
  const orderError = hasCurrentOrders ? orderState.error : null
  const overview = hasCurrentOrders ? orderState.analytics : null
  const stats = {
    total: overview?.totalOrders ?? 0,
    pending_dropoff: overview?.ordersByStatus.pending_dropoff ?? 0,
    checked_in: overview?.ordersByStatus.checked_in ?? 0,
    ready: (overview?.ordersByStatus.ready ?? 0) + (overview?.ordersByStatus.ready_for_pickup ?? 0),
    completed: (overview?.ordersByStatus.completed ?? 0) + (overview?.ordersByStatus.delivered ?? 0),
    cancelled: overview?.ordersByStatus.cancelled ?? 0,
    in_progress: ['sorting', 'washing', 'drying', 'folding', 'in_progress'].reduce(
      (count, status) => count + (overview?.ordersByStatus[status] ?? 0),
      0,
    ),
  }
  const filteredOrders = orders

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    const loadBranches = async () => {
      try {
        const token = await getToken()
        const branches = await fetchApi<AdminBranch[]>(
          '/v1/admin/branches?limit=100&offset=0',
          { token, signal: controller.signal },
        )
        if (active) {
          setBranchesList(branches)
          setBranchError(null)
        }
      } catch (error) {
        if (active) setBranchError(error instanceof Error ? error.message : 'Unable to load branches')
      }
    }

    void loadBranches()
    return () => {
      active = false
      controller.abort()
    }
  }, [getToken])

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    let inFlight = false

    const loadOrders = async () => {
      if (inFlight) return
      inFlight = true

      try {
        const token = await getToken()
        const orders: AdminOrderSummary[] = []
        for (let offset = 0; ; offset += PAGE_SIZE) {
          const params = new URLSearchParams({
            limit: String(PAGE_SIZE),
            offset: String(offset),
            startDate: String(dayStart),
            endDate: String(dayEnd - 1),
          })
          if (selectedBranchId !== 'all') params.set('branchId', selectedBranchId)
          if (selectedStatus !== 'all') params.set('status', selectedStatus)
          if (searchTerm) params.set('search', searchTerm)

          const page = await fetchApi<AdminOrderSummary[]>(
            `/v1/admin/orders?${params}`,
            { token, signal: controller.signal },
          )
          orders.push(...page)
          if (page.length < PAGE_SIZE) break
        }

        const analyticsParams = new URLSearchParams({
          startDate: String(dayStart),
          endDate: String(dayEnd - 1),
        })
        if (selectedBranchId !== 'all') analyticsParams.set('branchId', selectedBranchId)
        const analytics = await fetchApi<AdminOrderAnalytics>(
          `/v1/admin/analytics/overview?${analyticsParams}`,
          { token, signal: controller.signal },
        )
        if (active) setOrderState({ key: requestKey, orders, analytics, error: null })
      } catch (error) {
        if (active) {
          setOrderState({
            key: requestKey,
            orders: [],
            analytics: null,
            error: error instanceof Error ? error.message : 'Unable to load orders',
          })
        }
      } finally {
        inFlight = false
      }
    }

    void loadOrders()
    const intervalId = window.setInterval(() => void loadOrders(), 10_000)

    return () => {
      active = false
      window.clearInterval(intervalId)
      controller.abort()
    }
  }, [
    dayEnd,
    dayStart,
    getToken,
    requestKey,
    searchTerm,
    selectedBranchId,
    selectedStatus,
  ])

  useEffect(() => {
    if (!selectedOrderId) return
    const controller = new AbortController()
    let active = true

    const loadOrderDetails = async () => {
      try {
        const token = await getToken()
        const order = await fetchApi<AdminOrderDetails>(
          `/v1/admin/orders/${encodeURIComponent(selectedOrderId)}`,
          { token, signal: controller.signal },
        )
        if (active) setOrderDetailsState({ orderId: selectedOrderId, order, error: null })
      } catch (error) {
        if (active) {
          setOrderDetailsState({
            orderId: selectedOrderId,
            order: null,
            error: error instanceof Error ? error.message : 'Unable to load order details',
          })
        }
      }
    }

    void loadOrderDetails()
    return () => {
      active = false
      controller.abort()
    }
  }, [getToken, selectedOrderId])

  const handleExportCSV = async () => {
    if (filteredOrders.length === 0) {
      toast.error('No orders to export')
      return
    }
    setIsExporting(true)
    try {
      const branchMap = Object.fromEntries(
        branchesList.map((b) => [b._id, b.name])
      )

      const headers = [
        'Order Number', 'Date', 'Time', 'Branch', 'Customer Name',
        'Service Type', 'Status', 'Payment Status', 'Payment Method', 'Total (GHS)',
      ]

      const buildRow = (order: AdminOrderSummary) => {
        const date = new Date(order.createdAt)
        return [
          order.orderNumber,
          date.toLocaleDateString('en-GB'),
          date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
          order.branchName ?? branchMap[order.branchId] ?? order.branchId,
          order.customerName ?? '',
          order.serviceType,
          order.status,
          order.paymentStatus,
          order.paymentMethod ?? '',
          order.finalPrice.toFixed(2),
        ]
      }

      downloadCSV(
        [headers, ...filteredOrders.map(buildRow)],
        `orders-all-${selectedDateStr}.csv`
      )

      const ordersByBranch = new Map<string, { name: string; orders: AdminOrderSummary[] }>()
      for (const order of filteredOrders) {
        const branchName = order.branchName ?? branchMap[order.branchId] ?? 'Unknown'
        if (!ordersByBranch.has(order.branchId)) {
          ordersByBranch.set(order.branchId, { name: branchName, orders: [] })
        }
        ordersByBranch.get(order.branchId)!.orders.push(order)
      }

      if (ordersByBranch.size > 1) {
        for (const { name, orders: branchOrders } of ordersByBranch.values()) {
          downloadCSV(
            [headers, ...branchOrders.map(buildRow)],
            `orders-${name.replace(/\s+/g, '-').toLowerCase()}-${selectedDateStr}.csv`
          )
        }
        toast.success(`Exported ${filteredOrders.length} orders across ${ordersByBranch.size} branches`)
      } else {
        toast.success(`Exported ${filteredOrders.length} orders`)
      }
    } catch {
      toast.error('Export failed')
    } finally {
      setIsExporting(false)
    }
  }

  const handleViewDetails = (order: AdminOrderSummary) => {
    setSelectedOrderId(order.id)
    setShowDetailsDialog(true)
  }

  const selectedOrderDetails =
    selectedOrderId && orderDetailsState.orderId === selectedOrderId
      ? orderDetailsState.order
      : null
  const orderDetailsLoading = Boolean(selectedOrderId && orderDetailsState.orderId !== selectedOrderId)
  const orderDetailsError =
    selectedOrderId && orderDetailsState.orderId === selectedOrderId
      ? orderDetailsState.error
      : null

  const isSelectedToday = selectedDateStr === todayStr

  const goToPrevDay = () => {
    const d = new Date(selectedDateStr + 'T12:00:00')
    setSelectedDateStr(format(subDays(d, 1), 'yyyy-MM-dd'))
  }

  const goToNextDay = () => {
    const d = new Date(selectedDateStr + 'T12:00:00')
    setSelectedDateStr(format(addDays(d, 1), 'yyyy-MM-dd'))
  }

  const selectedDateForDisplay = new Date(selectedDateStr + 'T12:00:00')

  return (
    <div>
      {/* ── Header ── */}
      <div className="flex items-center justify-between gap-3 mb-5">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-foreground">Orders</h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
            Manage and track all orders
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={handleExportCSV}
          disabled={isExporting || filteredOrders.length === 0}
          className="gap-1.5 shrink-0 text-xs"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">
            {isExporting ? 'Exporting…' : `Export${filteredOrders.length > 0 ? ` (${filteredOrders.length})` : ''}`}
          </span>
          <span className="sm:hidden">{isExporting ? '…' : 'CSV'}</span>
        </Button>
      </div>

      {/* ── Date Selector ── */}
      <Card className="mb-4">
        <CardContent className="py-3 px-4">
          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon" onClick={goToPrevDay} className="h-9 w-9 shrink-0">
              <ChevronLeft className="h-4 w-4" />
            </Button>

            <div className="relative flex items-center">
              <CalendarIcon className="absolute left-2.5 h-3.5 w-3.5 text-primary pointer-events-none z-10" />
              <input
                type="date"
                value={selectedDateStr}
                max={todayStr}
                onChange={(e) => { if (e.target.value) setSelectedDateStr(e.target.value) }}
                className="h-9 w-[160px] pl-8 pr-2 rounded-md border border-input bg-background text-sm font-medium focus:outline-none focus:ring-1 focus:ring-primary transition-colors cursor-pointer"
              />
            </div>

            {!isSelectedToday && (
              <Button
                variant="outline"
                size="sm"
                className="h-9 text-xs px-3 shrink-0"
                onClick={() => setSelectedDateStr(todayStr)}
              >
                Today
              </Button>
            )}

            {isLoading && (
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground shrink-0" />
            )}

            <div className="flex-1" />

            <Button
              variant="outline"
              size="icon"
              onClick={goToNextDay}
              className="h-9 w-9 shrink-0"
              disabled={isSelectedToday}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* ── Stats ── */}
      <div className="space-y-3 mb-5">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <Card className="border-2 border-primary/20 bg-gradient-to-br from-primary/5 to-primary/10 col-span-2 sm:col-span-1">
            <CardContent className="py-3 px-4">
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide mb-0.5">
                Total Orders
              </p>
              <div className="flex items-baseline gap-1.5">
                <span className="text-3xl font-bold text-primary">{stats.total}</span>
                <span className="text-xs text-muted-foreground">
                  {isSelectedToday ? 'today' : format(selectedDateForDisplay, 'MMM d')}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card className="border-2 border-green-200 bg-green-50 dark:bg-green-950/20 dark:border-green-800">
            <CardContent className="py-3 px-4">
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide mb-0.5">
                Completed
              </p>
              <div className="flex items-baseline gap-1.5">
                <span className="text-3xl font-bold text-green-600">{stats.completed}</span>
                <span className="text-xs text-muted-foreground">
                  {stats.total > 0 ? `${Math.round((stats.completed / stats.total) * 100)}%` : '—'}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card className="border-2 border-yellow-200 bg-yellow-50 dark:bg-yellow-950/20 dark:border-yellow-800">
            <CardContent className="py-3 px-4">
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide mb-0.5">
                In Progress
              </p>
              <div className="flex items-baseline gap-1.5">
                <span className="text-3xl font-bold text-yellow-600">{stats.in_progress}</span>
                <span className="text-xs text-muted-foreground">active</span>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardContent className="py-3 px-4">
            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide mb-3">
              Wash Pipeline
            </p>
            <div className="grid grid-cols-4 divide-x divide-border">
              {[
                { label: 'Pending\nDropoff', value: stats.pending_dropoff, color: 'text-orange-500' },
                { label: 'Checked\nIn',      value: stats.checked_in,     color: 'text-cyan-600'   },
                { label: 'In\nProgress',     value: stats.in_progress,    color: 'text-indigo-600' },
                { label: 'Ready',            value: stats.ready,           color: 'text-blue-600'   },
              ].map(({ label, value, color }) => (
                <div key={label} className="flex flex-col items-center px-2 first:pl-0 last:pr-0">
                  <span className={`text-2xl sm:text-3xl font-bold ${color}`}>{value}</span>
                  <span className="text-[10px] sm:text-xs text-muted-foreground text-center whitespace-pre-line leading-tight mt-1">
                    {label}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ── Filters ── */}
      <Card className="mb-5">
        <CardHeader className="pb-2 pt-4 px-4">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <Filter className="h-4 w-4" />
            Filters
          </CardTitle>
        </CardHeader>
        <CardContent className="px-4 pb-4">
          <div className="space-y-3">
            <div>
              <Label htmlFor="search" className="text-xs">Search Orders</Label>
              <div className="relative mt-1.5">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="search"
                  placeholder="Order number or phone..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 h-9 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="branch" className="text-xs">Branch</Label>
                <Select value={selectedBranchId} onValueChange={setSelectedBranchId}>
                  <SelectTrigger id="branch" className="mt-1.5 h-9 text-xs">
                    <SelectValue placeholder="All branches" />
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
              </div>

              <div>
                <Label htmlFor="status" className="text-xs">Status</Label>
                <Select value={selectedStatus} onValueChange={setSelectedStatus}>
                  <SelectTrigger id="status" className="mt-1.5 h-9 text-xs">
                    <SelectValue placeholder="All statuses" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Statuses</SelectItem>
                    <SelectItem value="pending_dropoff">Pending Dropoff</SelectItem>
                    <SelectItem value="checked_in">Checked In</SelectItem>
                    <SelectItem value="ready">Ready</SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ── Orders Table — no Load More, all orders fetched at once ── */}
      {(branchError || orderError) && (
        <p className="mb-3 text-sm text-destructive">
          Unable to load orders: {branchError || orderError}
        </p>
      )}
      <OrderTable
        orders={filteredOrders}
        isLoading={isLoading}
        onViewDetails={handleViewDetails}
      />

      {selectedOrderId && (
        <OrderDetailsDialog
          order={selectedOrderDetails}
          isLoading={orderDetailsLoading}
          error={orderDetailsError}
          open={showDetailsDialog}
          onOpenChange={(open) => {
            setShowDetailsDialog(open)
            if (!open) setSelectedOrderId(null)
          }}
        />
      )}
    </div>
  )
}

export default AdminOrders
