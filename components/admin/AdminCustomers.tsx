"use client"

import { useState, useMemo, useEffect } from "react"
import { useAuth } from "@clerk/nextjs"
import { useDebounce } from "use-debounce"
import { fetchApi } from "@/lib/api-client"
import type { AdminBranch, AdminCustomer, AdminCustomerStats, AdminLoyaltyStats } from "@/lib/admin-api-types"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "sonner"
import {
  Users,
  UserCheck,
  UserX,
  Search,
  Filter,
  MapPin,
  Download,
  Award,
  ArrowUpDown,
} from "lucide-react"
import { CustomerTableRow } from "./CustomerTableRow"
import { CustomersSkeleton } from "@/components/loaders/CustomersSkeleton"
import { CustomersTableSkeleton } from "@/components/loaders/CustomersTableSkeleton"
import { CustomersStatsSkeleton } from "@/components/loaders/CustomersStatsSkeleton"

const BRANCH_COLORS = [
  "bg-orange-500",
  "bg-indigo-500",
  "bg-pink-500",
  "bg-teal-500",
  "bg-yellow-500",
  "bg-cyan-500",
  "bg-rose-500",
  "bg-violet-500",
]

type SortOption = "default" | "points_desc" | "points_asc" | "orders_desc" | "spent_desc"

const PAGE_SIZE = 100

const AdminCustomers = () => {
  const { getToken } = useAuth()
  const [searchQuery, setSearchQuery] = useState("")
  const [debouncedSearchQuery] = useDebounce(searchQuery, 500)
  const [statusFilter, setStatusFilter] = useState<string>("all")
  const [typeFilter, setTypeFilter] = useState<string>("all")
  const [branchFilter, setBranchFilter] = useState<string>("all")
  // Default to most orders
  const [sortBy, setSortBy] = useState<SortOption>("orders_desc")
  const [statusChangeDialogOpen, setStatusChangeDialogOpen] = useState(false)
  const [selectedCustomer, setSelectedCustomer] = useState<{
    id: string
    name: string
    currentStatus: string
    newStatus: "active" | "blocked" | "suspended" | "restricted" | null
  } | null>(null)
  const [statusNote, setStatusNote] = useState("")
  const [isExporting, setIsExporting] = useState(false)
  const [profileCustomer, setProfileCustomer] = useState<AdminCustomer | null>(null)
  const [branches, setBranches] = useState<AdminBranch[]>([])
  const [branchError, setBranchError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [pageOffset, setPageOffset] = useState(0)
  const [customerState, setCustomerState] = useState<{
    key: string
    filtersKey: string
    customers: AdminCustomer[]
    hasMore: boolean
    error: string | null
  }>({ key: "", filtersKey: "", customers: [], hasMore: false, error: null })
  const [statsState, setStatsState] = useState<{
    branchId: string | null
    stats: AdminCustomerStats | null
    error: string | null
  }>({ branchId: null, stats: null, error: null })
  const [loyaltyStats, setLoyaltyStats] = useState<AdminLoyaltyStats | null>(null)
  const [loyaltyStatsError, setLoyaltyStatsError] = useState<string | null>(null)

  const filtersKey = JSON.stringify([
    debouncedSearchQuery.trim(),
    statusFilter,
    typeFilter,
    branchFilter,
    reloadKey,
  ])
  const listKey = JSON.stringify([filtersKey, pageOffset])
  const customerRows = customerState.filtersKey === filtersKey ? customerState.customers : []
  const hasMore = customerState.filtersKey === filtersKey && customerState.hasMore
  const isTableLoading =
    customerState.filtersKey !== filtersKey ||
    (pageOffset === 0 && customerState.key !== listKey)
  const isLoadingMore =
    pageOffset > 0 &&
    customerState.filtersKey === filtersKey &&
    customerState.key !== listKey
  const customerError = customerState.filtersKey === filtersKey ? customerState.error : null
  const statsBranchId = branchFilter === "all" ? "" : branchFilter
  const customerStats = statsState.branchId === statsBranchId ? statsState.stats : null
  const isStatsLoading = statsState.branchId !== statsBranchId
  const statsError = statsState.branchId === statsBranchId ? statsState.error : null

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    const loadBranches = async () => {
      try {
        const token = await getToken()
        const result = await fetchApi<AdminBranch[]>("/v1/admin/branches?limit=100&offset=0", {
          token,
          signal: controller.signal,
        })
        if (active) {
          setBranches(result)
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

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    const loadCustomerStats = async () => {
      try {
        const token = await getToken()
        const params = new URLSearchParams()
        if (statsBranchId) params.set("branchId", statsBranchId)
        const query = params.toString() ? `?${params}` : ""
        const stats = await fetchApi<AdminCustomerStats>(`/v1/admin/customers/stats${query}`, {
          token,
          signal: controller.signal,
        })
        if (active) setStatsState({ branchId: statsBranchId, stats, error: null })
      } catch (error) {
        if (active) {
          setStatsState({
            branchId: statsBranchId,
            stats: null,
            error: error instanceof Error ? error.message : "Unable to load customer statistics",
          })
        }
      }
    }

    void loadCustomerStats()
    return () => {
      active = false
      controller.abort()
    }
  }, [getToken, reloadKey, statsBranchId])

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    const loadLoyaltyStats = async () => {
      try {
        const token = await getToken()
        const stats = await fetchApi<AdminLoyaltyStats>("/v1/admin/loyalty/stats", {
          token,
          signal: controller.signal,
        })
        if (active) {
          setLoyaltyStats(stats)
          setLoyaltyStatsError(null)
        }
      } catch (error) {
        if (active) setLoyaltyStatsError(error instanceof Error ? error.message : "Unable to load loyalty statistics")
      }
    }

    void loadLoyaltyStats()
    return () => {
      active = false
      controller.abort()
    }
  }, [getToken])

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    const loadCustomers = async () => {
      try {
        const token = await getToken()
        const params = new URLSearchParams({
          limit: String(PAGE_SIZE),
          offset: String(pageOffset),
        })
        if (debouncedSearchQuery.trim()) params.set("search", debouncedSearchQuery.trim())
        if (statusFilter !== "all") params.set("status", statusFilter)
        if (typeFilter === "registered") params.set("isRegistered", "true")
        if (typeFilter === "walkin") params.set("isRegistered", "false")
        if (branchFilter !== "all") params.set("branchId", branchFilter)
        const page = await fetchApi<AdminCustomer[]>(`/v1/admin/customers?${params}`, {
          token,
          signal: controller.signal,
        })
        if (active) {
          setCustomerState((previous) => ({
            key: listKey,
            filtersKey,
            customers:
              pageOffset === 0 || previous.filtersKey !== filtersKey
                ? page
                : [...previous.customers, ...page],
            hasMore: page.length === PAGE_SIZE,
            error: null,
          }))
        }
      } catch (error) {
        if (active) {
          setCustomerState((previous) => ({
            key: listKey,
            filtersKey,
            customers: previous.filtersKey === filtersKey ? previous.customers : [],
            hasMore: false,
            error: error instanceof Error ? error.message : "Unable to load customers",
          }))
        }
      }
    }

    void loadCustomers()
    return () => {
      active = false
      controller.abort()
    }
  }, [
    branchFilter,
    debouncedSearchQuery,
    filtersKey,
    getToken,
    listKey,
    pageOffset,
    statusFilter,
    typeFilter,
  ])

  const customers = useMemo(() => {
    const list = sortBy === "default" ? customerRows : [...customerRows].sort((a, b) => {
      if (sortBy === "points_desc") return b.loyaltyPoints - a.loyaltyPoints
      if (sortBy === "points_asc") return a.loyaltyPoints - b.loyaltyPoints
      if (sortBy === "orders_desc") return b.orderCount - a.orderCount
      if (sortBy === "spent_desc") return b.totalSpent - a.totalSpent
      return 0
    })
    return list
  }, [customerRows, sortBy])
  const topLoyaltyCustomers = loyaltyStats?.topCustomers.slice(0, 3) ?? []

  const changeBranchFilter = (value: string) => {
    setPageOffset(0)
    setBranchFilter(value)
  }
  const changeStatusFilter = (value: string) => {
    setPageOffset(0)
    setStatusFilter(value)
  }
  const changeTypeFilter = (value: string) => {
    setPageOffset(0)
    setTypeFilter(value)
  }

  const handleExportCSV = async () => {
    setIsExporting(true)
    try {
      const token = await getToken()
      const params = new URLSearchParams()
      if (debouncedSearchQuery.trim()) params.set("search", debouncedSearchQuery.trim())
      if (statusFilter !== "all") params.set("status", statusFilter)
      if (typeFilter === "registered") params.set("isRegistered", "true")
      if (typeFilter === "walkin") params.set("isRegistered", "false")
      if (branchFilter !== "all") params.set("branchId", branchFilter)
      const csv = await fetchApi<string>(`/v1/admin/customers/export.csv?${params}`, { token })
      if (!csv.trim()) {
        toast.error("No customers to export")
        return
      }
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" })
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = url
      link.download = `customers-${new Date().toISOString().split("T")[0]}.csv`
      link.click()
      URL.revokeObjectURL(url)
      toast.success("Customer export downloaded")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Export failed")
    } finally {
      setIsExporting(false)
    }
  }

  const handleStatusChange = async () => {
    if (!selectedCustomer || !selectedCustomer.newStatus) return
    if (!statusNote.trim() || statusNote.trim().length < 3) { toast.error("Please provide a note (at least 3 characters)"); return }
    try {
      const token = await getToken()
      await fetchApi(`/v1/admin/customers/${selectedCustomer.id}/status`, {
        method: "PATCH",
        token,
        body: { status: selectedCustomer.newStatus, note: statusNote.trim() },
      })
      toast.success(`${selectedCustomer.name} status changed to ${selectedCustomer.newStatus}`)
      setStatusChangeDialogOpen(false); setSelectedCustomer(null); setStatusNote("")
      setPageOffset(0)
      setReloadKey((key) => key + 1)
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Failed to change customer status")
    }
  }

  const openStatusDialog = (
    customerId: string, customerName: string,
    currentStatus: string, newStatus: "active" | "blocked" | "suspended" | "restricted"
  ) => {
    setSelectedCustomer({ id: customerId, name: customerName, currentStatus, newStatus })
    setStatusNote(""); setStatusChangeDialogOpen(true)
  }

  const handleDelete = async (customerId: string, customerName: string) => {
    try {
      const token = await getToken()
      await fetchApi(`/v1/admin/customers/${customerId}`, { method: "DELETE", token })
      toast.success(`${customerName} has been deleted`)
      setSelectedCustomer(null)
      setPageOffset(0)
      setReloadKey((key) => key + 1)
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Failed to delete customer")
    }
  }

  const handleViewProfile = (customer: AdminCustomer) => setProfileCustomer(customer)

  if (isStatsLoading && isTableLoading) return <CustomersSkeleton />

  const branchCounts = customerStats?.branchCustomerCounts ?? []

  return (
    <div>
      {/* Header */}
      <div className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground">Customers</h1>
          <p className="text-sm sm:text-base text-muted-foreground mt-1">Manage and view all customer accounts</p>
        </div>
        <Button variant="outline" size="sm" onClick={handleExportCSV}
          disabled={isExporting}
          className="gap-2 self-start sm:self-auto">
          <Download className="w-4 h-4" />
          {isExporting ? "Exporting..." : "Export CSV"}
        </Button>
      </div>

      {/* Stats Grid */}
      {isStatsLoading ? <CustomersStatsSkeleton /> : customerStats ? (
        <div className="mb-8 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div onClick={() => changeBranchFilter("all")}
              className={`col-span-2 sm:col-span-1 bg-gradient-to-br from-primary to-primary/80 rounded-xl p-6 border shadow-sm cursor-pointer transition-all hover:shadow-md hover:brightness-105 ${branchFilter === "all" ? "ring-2 ring-primary ring-offset-2" : ""}`}>
              <div className="flex items-center gap-4">
                <div className="bg-white/20 p-3 rounded-lg"><Users className="w-6 h-6 text-white" /></div>
                <div>
                  <p className="text-sm text-primary-foreground/80">Total Customers</p>
                  <p className="text-2xl font-bold text-primary-foreground">{customerStats.totalCustomers}</p>
                  {branchFilter === "all" && <p className="text-xs text-primary-foreground/70 font-medium mt-0.5">All branches</p>}
                </div>
              </div>
            </div>
            <div className="bg-card rounded-xl p-6 border border-border shadow-sm">
              <div className="flex items-center gap-4">
                <div className="bg-green-500 p-3 rounded-lg"><UserCheck className="w-6 h-6 text-white" /></div>
                <div>
                  <p className="text-sm text-muted-foreground">Online Users</p>
                  <p className="text-2xl font-bold text-foreground">{customerStats.registeredCustomers}</p>
                </div>
              </div>
            </div>
            <div className="bg-card rounded-xl p-6 border border-border shadow-sm">
              <div className="flex items-center gap-4">
                <div className="bg-purple-500 p-3 rounded-lg"><UserX className="w-6 h-6 text-white" /></div>
                <div>
                  <p className="text-sm text-muted-foreground">Walk-in Users</p>
                  <p className="text-2xl font-bold text-foreground">{customerStats.walkInCustomers}</p>
                </div>
              </div>
            </div>
          </div>

          {branchCounts.length > 0 && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {branchCounts.map((b, i) => {
                const isActive = branchFilter === b.branchId
                return (
                  <div key={b.branchId} onClick={() => changeBranchFilter(isActive ? "all" : b.branchId)}
                    className={`bg-card rounded-xl p-4 border shadow-sm cursor-pointer transition-all hover:shadow-md ${isActive ? "border-primary ring-1 ring-primary" : "border-border hover:border-primary"}`}>
                    <div className="flex items-center gap-3">
                      <div className={`${BRANCH_COLORS[i % BRANCH_COLORS.length]} p-2.5 rounded-lg shrink-0`}>
                        <MapPin className="w-5 h-5 text-white" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs text-muted-foreground truncate">{b.branchName}</p>
                        <p className="text-xl font-bold text-foreground">{b.customerCount}</p>
                        {isActive && <p className="text-xs text-primary font-medium">Filtering</p>}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {/* Top Loyalty — no "Sort by points" button */}
          {topLoyaltyCustomers.length > 0 && (
            <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 rounded-xl px-4 py-3">
              <div className="flex items-center gap-2 mb-2">
                <Award className="w-4 h-4 text-amber-600 shrink-0" />
                <p className="text-sm font-semibold text-foreground">Top Loyalty Customers</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {topLoyaltyCustomers.map((c, i) => (
                  <div key={c.customerId}
                    className="flex items-center gap-1.5 bg-white dark:bg-amber-950/40 border border-amber-200 dark:border-amber-700 rounded-lg px-3 py-1.5">
                    <span className="text-base">{["🥇", "🥈", "🥉"][i]}</span>
                    <span className="text-sm font-semibold text-foreground">{c.name}</span>
                    <span className="text-xs font-bold text-amber-700 dark:text-amber-400">{c.points} pts</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {loyaltyStatsError && (
            <p className="text-sm text-destructive">Unable to load top loyalty customers: {loyaltyStatsError}</p>
          )}
        </div>
      ) : statsError ? (
        <p className="mb-8 text-sm text-destructive">Unable to load customer statistics: {statsError}</p>
      ) : null}

      {/* Filters */}
      <div className="mb-6 flex flex-col sm:flex-row gap-4 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
          <Input placeholder="Search by name or phone number..." value={searchQuery}
            onChange={(e) => { setPageOffset(0); setSearchQuery(e.target.value) }} className="pl-10" />
        </div>
        <Select value={statusFilter} onValueChange={changeStatusFilter}>
          <SelectTrigger className="w-full sm:w-[160px]">
            <Filter className="w-4 h-4 mr-2" /><SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="blocked">Blocked</SelectItem>
            <SelectItem value="suspended">Suspended</SelectItem>
            <SelectItem value="restricted">Restricted</SelectItem>
          </SelectContent>
        </Select>
        <Select value={typeFilter} onValueChange={changeTypeFilter}>
          <SelectTrigger className="w-full sm:w-[160px]"><SelectValue placeholder="Type" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Types</SelectItem>
            <SelectItem value="registered">Online Users</SelectItem>
            <SelectItem value="walkin">Walk-in Users</SelectItem>
          </SelectContent>
        </Select>
        <Select value={branchFilter} onValueChange={changeBranchFilter}>
          <SelectTrigger className="w-full sm:w-[180px]">
            <MapPin className="w-4 h-4 mr-2" /><SelectValue placeholder="Branch" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Branches</SelectItem>
            {branches.map((branch) => (
              <SelectItem key={branch.id} value={branch.id}>{branch.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortOption)}>
          <SelectTrigger className="w-full sm:w-[200px]">
            <ArrowUpDown className="w-4 h-4 mr-2" /><SelectValue placeholder="Sort by" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="orders_desc">Most orders</SelectItem>
            <SelectItem value="spent_desc">Highest spend</SelectItem>
            <SelectItem value="points_desc">🏆 Most loyalty points</SelectItem>
            <SelectItem value="points_asc">Fewest loyalty points</SelectItem>
            <SelectItem value="default">Default order</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {branchFilter !== "all" && (
        <div className="mb-4 flex items-center gap-2">
          <Badge variant="secondary" className="flex items-center gap-1">
            <MapPin className="w-3 h-3" />
            {branches.find((b) => b.id === branchFilter)?.name
              ?? branchCounts.find((b) => b.branchId === branchFilter)?.branchName
              ?? "Branch"}
          </Badge>
          <button onClick={() => changeBranchFilter("all")} className="text-xs text-muted-foreground hover:text-foreground underline">Clear</button>
        </div>
      )}

      {/* Status Change Dialog */}
      <Dialog open={statusChangeDialogOpen} onOpenChange={setStatusChangeDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change Customer Status</DialogTitle>
            <DialogDescription>Change status for {selectedCustomer?.name}. A note is required.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <Label>Current Status</Label>
              <div className="mt-1">
                {selectedCustomer && (
                  <Badge variant="outline" className="text-lg px-3 py-1">
                    {selectedCustomer.currentStatus.charAt(0).toUpperCase() + selectedCustomer.currentStatus.slice(1)}
                  </Badge>
                )}
              </div>
            </div>
            <div>
              <Label>New Status</Label>
              <div className="mt-1">
                {selectedCustomer?.newStatus && (
                  <Badge variant="outline" className="text-lg px-3 py-1">
                    {selectedCustomer.newStatus.charAt(0).toUpperCase() + selectedCustomer.newStatus.slice(1)}
                  </Badge>
                )}
              </div>
            </div>
            <div>
              <Label htmlFor="statusNote">Note <span className="text-destructive">*</span></Label>
              <Textarea id="statusNote" placeholder="Explain why you're changing this status (minimum 3 characters)..."
                value={statusNote} onChange={(e) => setStatusNote(e.target.value)} className="mt-1 min-h-[100px]" required />
              <p className="text-xs text-muted-foreground mt-1">Recorded in the audit log and visible to other admins.</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setStatusChangeDialogOpen(false); setSelectedCustomer(null); setStatusNote("") }}>Cancel</Button>
            <Button onClick={handleStatusChange} disabled={!statusNote.trim() || statusNote.trim().length < 3}>Change Status</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Customer Profile Dialog */}
      <Dialog open={!!profileCustomer} onOpenChange={(open) => !open && setProfileCustomer(null)}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Customer Profile</DialogTitle>
            <DialogDescription>{profileCustomer?.name}</DialogDescription>
          </DialogHeader>
          {profileCustomer && (
            <div className="space-y-4 py-2">
              {/* Identity */}
              <div className="rounded-xl border border-border p-4 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-2">Identity</p>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <span className="text-muted-foreground">Name</span><span className="font-medium">{profileCustomer.name}</span>
                  <span className="text-muted-foreground">Phone</span><span className="font-medium">{profileCustomer.phoneNumber}</span>
                  {profileCustomer.email && <><span className="text-muted-foreground">Email</span><span className="font-medium break-all">{profileCustomer.email}</span></>}
                  <span className="text-muted-foreground">Type</span>
                  <span><Badge variant={profileCustomer.isRegistered ? "default" : "secondary"}>{profileCustomer.isRegistered ? "Online" : "Walk-in"}</Badge></span>
                  <span className="text-muted-foreground">Status</span>
                  <span><Badge variant="outline">{profileCustomer.status || "active"}</Badge></span>
                  <span className="text-muted-foreground">Joined</span>
                  <span className="font-medium">{profileCustomer.createdAt ? new Date(profileCustomer.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—"}</span>
                </div>
              </div>

              {/* Branch */}
              <div className="rounded-xl border border-border p-4 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-2">Branch</p>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <span className="text-muted-foreground">Primary branch</span>
                  <span className="font-medium">{profileCustomer.branchName || "—"}</span>
                  {profileCustomer.allBranches && profileCustomer.allBranches !== profileCustomer.branchName && (
                    <><span className="text-muted-foreground">All branches</span><span className="font-medium">{profileCustomer.allBranches}</span></>
                  )}
                </div>
              </div>

              {/* Order analytics */}
              <div className="rounded-xl border border-border p-4 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-2">Order Analytics</p>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <span className="text-muted-foreground">Total orders</span>
                  <span className="font-medium">{profileCustomer.orderCount ?? 0}</span>
                  <span className="text-muted-foreground">Completed</span>
                  <span className="font-medium">{profileCustomer.completedOrderCount ?? 0}</span>
                  <span className="text-muted-foreground">Total spent</span>
                  <span className="font-medium text-primary">₵{(profileCustomer.totalSpent ?? 0).toFixed(2)}</span>
                  <span className="text-muted-foreground">Avg per order</span>
                  <span className="font-medium">
                    {profileCustomer.orderCount > 0
                      ? `₵${((profileCustomer.totalSpent ?? 0) / profileCustomer.orderCount).toFixed(2)}`
                      : "—"}
                  </span>
                  <span className="text-muted-foreground">Last order</span>
                  <span className="font-medium">
                    {profileCustomer.lastOrderDate
                      ? new Date(profileCustomer.lastOrderDate).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
                      : "—"}
                  </span>
                  {profileCustomer.lastOrderNumber && (
                    <><span className="text-muted-foreground">Last order #</span><span className="font-mono text-xs">{profileCustomer.lastOrderNumber}</span></>
                  )}
                </div>
              </div>

              {/* Loyalty */}
              <div className="rounded-xl border border-border p-4">
                <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-2">Loyalty</p>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <span className="text-muted-foreground">Points balance</span>
                  <span className="font-bold text-amber-600">{profileCustomer.loyaltyPoints} pts</span>
                  <span className="text-muted-foreground">Free washes earned</span>
                  <span className="font-medium">{Math.floor(profileCustomer.loyaltyPoints / 10)}</span>
                </div>
              </div>

              {/* Status note */}
              {profileCustomer.statusNote && (
                <div className="rounded-xl border border-warning/30 bg-warning/5 p-4">
                  <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-1">Status Note</p>
                  <p className="text-sm">{profileCustomer.statusNote}</p>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setProfileCustomer(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Table */}
      {branchError && <p className="mb-3 text-sm text-destructive">Unable to load branches: {branchError}</p>}
      {customerError && <p className="mb-3 text-sm text-destructive">Unable to load customers: {customerError}</p>}
      {isTableLoading ? <CustomersTableSkeleton /> : (
        <div className="bg-card rounded-xl border border-border overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Branch</TableHead>
                  <TableHead>Orders</TableHead>
                  <TableHead>Total Spent</TableHead>
                  <TableHead>
                    <div className="flex items-center gap-1">
                      <Award className="w-3.5 h-3.5 text-amber-500" />Points
                    </div>
                  </TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {customers.length > 0 ? (
                  customers.map((customer) => (
                    <CustomerTableRow
                      key={customer._id}
                      customer={customer}
                      loyaltyPoints={customer.loyaltyPoints}
                      onStatusChange={openStatusDialog}
                      onDelete={handleDelete}
                      onViewProfile={handleViewProfile}
                    />
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center py-8">
                      <p className="text-muted-foreground">
                        {branchFilter !== "all" ? "No customers found for this branch" : "No customers found"}
                      </p>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {!isTableLoading && hasMore && (
        <div className="mt-6 flex justify-center">
          <Button onClick={() => setPageOffset((offset) => offset + PAGE_SIZE)} disabled={isLoadingMore} variant="outline" className="min-w-[150px]">
            {isLoadingMore ? (
              <><div className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />Loading...</>
            ) : (
              <>Load More <Users className="ml-2 h-4 w-4" /></>
            )}
          </Button>
        </div>
      )}

      {!isTableLoading && !hasMore && customers.length > 0 && (
        <div className="mt-6 text-center">
          <p className="text-sm text-muted-foreground">Showing all {customers.length} customers</p>
        </div>
      )}
    </div>
  )
}

export default AdminCustomers
