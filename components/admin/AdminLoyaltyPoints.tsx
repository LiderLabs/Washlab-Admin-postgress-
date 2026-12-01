"use client"

import { useEffect, useState } from "react"
import { useAuth } from "@clerk/nextjs"
import { fetchApi } from "@/lib/api-client"
import type { LoyaltyCustomerPoints, LoyaltyTransaction } from "./loyalty-types"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { LoyaltyPointsTable } from "./LoyaltyPointsTable"
import { LoyaltyTransactionsTable } from "./LoyaltyTransactionsTable"
import { AdjustPointsDialog } from "./AdjustPointsDialog"
import { TransactionDetailsDialog } from "./TransactionDetailsDialog"
import { Award, TrendingUp, Users, Gift, Search, Loader2, History } from "lucide-react"
import { toast } from "sonner"

type ViewMode = "points" | "transactions"

export default function AdminLoyaltyPoints() {
  const { getToken } = useAuth()
  const [viewMode, setViewMode] = useState<ViewMode>("points")
  const [searchQuery, setSearchQuery] = useState("")
  const [transactionTypeFilter, setTransactionTypeFilter] = useState<"all" | "earned" | "redeemed" | "adjusted">("all")
  const [transactionsViewCustomerId, setTransactionsViewCustomerId] = useState<string | null>(null)
  const [selectedLoyaltyPoints, setSelectedLoyaltyPoints] = useState<LoyaltyCustomerPoints | null>(null)
  const [selectedTransaction, setSelectedTransaction] = useState<LoyaltyTransaction | null>(null)
  const [stats, setStats] = useState({ customerCount: 0, totalPointsCirculating: 0, totalPointsEarned: 0, totalPointsRedeemed: 0 })
  const [allLoyaltyPoints, setAllLoyaltyPoints] = useState<LoyaltyCustomerPoints[]>([])
  const [allTransactions, setAllTransactions] = useState<LoyaltyTransaction[]>([])
  const [pointsOffset, setPointsOffset] = useState(0)
  const [transactionsOffset, setTransactionsOffset] = useState(0)
  const [refreshKey, setRefreshKey] = useState(0)
  const [hasMorePoints, setHasMorePoints] = useState(false)
  const [hasMoreTransactions, setHasMoreTransactions] = useState(false)
  const [isLoadingPoints, setIsLoadingPoints] = useState(true)
  const [isLoadingMorePoints, setIsLoadingMorePoints] = useState(false)
  const [isLoadingTransactions, setIsLoadingTransactions] = useState(false)
  const [isLoadingMoreTransactions, setIsLoadingMoreTransactions] = useState(false)

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const token = await getToken()
        if (!token) throw new Error("Unable to get an authentication token")
        const result = await fetchApi<{
          totalPointsCirculating: number
          totalPointsEarned: number
          totalPointsRedeemed: number
          customerCount: number
        }>("/v1/admin/loyalty/stats", { token })
        if (active) setStats(result)
      } catch (error) {
        if (active) toast.error(error instanceof Error ? error.message : "Failed to load loyalty statistics")
      }
    }
    void load()
    return () => { active = false }
  }, [getToken, refreshKey])

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    const load = async () => {
      setIsLoadingPoints(pointsOffset === 0)
      setIsLoadingMorePoints(pointsOffset > 0)
      try {
        const token = await getToken()
        if (!token) throw new Error("Unable to get an authentication token")
        const params = new URLSearchParams({ limit: "20", offset: String(pointsOffset) })
        if (searchQuery.trim()) params.set("search", searchQuery.trim())
        const rows = await fetchApi<Array<Omit<LoyaltyCustomerPoints, "customer"> & {
          name: string; phoneNumber: string; email: string | null
        }>>(`/v1/admin/loyalty/customers?${params}`, { token, signal: controller.signal })
        if (!active) return
        const items = rows.map((row) => ({
          ...row,
          customer: { _id: row.customerId, name: row.name, phoneNumber: row.phoneNumber, email: row.email },
        }))
        setAllLoyaltyPoints((current) => pointsOffset === 0 ? items : [...current, ...items])
        setHasMorePoints(items.length === 20)
      } catch (error) {
        if (active && !(error instanceof DOMException && error.name === "AbortError")) {
          toast.error(error instanceof Error ? error.message : "Failed to load loyalty customers")
        }
      } finally {
        if (active) {
          setIsLoadingPoints(false)
          setIsLoadingMorePoints(false)
        }
      }
    }
    void load()
    return () => { active = false; controller.abort() }
  }, [getToken, searchQuery, pointsOffset, refreshKey])

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    const load = async () => {
      setIsLoadingTransactions(transactionsOffset === 0)
      setIsLoadingMoreTransactions(transactionsOffset > 0)
      try {
        const token = await getToken()
        if (!token) throw new Error("Unable to get an authentication token")
        const params = new URLSearchParams({ limit: "20", offset: String(transactionsOffset) })
        if (transactionsViewCustomerId) params.set("customerId", transactionsViewCustomerId)
        const rows = await fetchApi<LoyaltyTransaction[]>(
          `/v1/admin/loyalty/transactions?${params}`,
          { token, signal: controller.signal }
        )
        if (!active) return
        const items = rows.map((row) => ({
          ...row,
          orderNumber: row.orderId,
        }))
        setAllTransactions((current) => transactionsOffset === 0 ? items : [...current, ...items])
        setHasMoreTransactions(items.length === 20)
      } catch (error) {
        if (active && !(error instanceof DOMException && error.name === "AbortError")) {
          toast.error(error instanceof Error ? error.message : "Failed to load loyalty transactions")
        }
      } finally {
        if (active) {
          setIsLoadingTransactions(false)
          setIsLoadingMoreTransactions(false)
        }
      }
    }
    void load()
    return () => { active = false; controller.abort() }
  }, [getToken, transactionsViewCustomerId, transactionsOffset, refreshKey])

  const filteredTransactions = transactionTypeFilter === "all"
    ? allTransactions
    : allTransactions.filter((transaction) => transaction.type === transactionTypeFilter)

  const handleAdjustPoints = (loyaltyPoints: LoyaltyCustomerPoints) => setSelectedLoyaltyPoints(loyaltyPoints)

  const handleViewTransactions = (customerId: string) => {
    setTransactionsViewCustomerId(customerId)
    setViewMode("transactions")
  }

  const handleClearCustomerFilter = () => {
    setTransactionsViewCustomerId(null)
    setTransactionsOffset(0)
    setAllTransactions([])
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold">Loyalty Points</h1>
        <p className="text-muted-foreground mt-1">
          Manage customer loyalty points and track transactions
        </p>
      </div>

      {/* Stats Cards — powered by dedicated query, always accurate */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Customers</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {stats.customerCount}
            </div>
            <p className="text-xs text-muted-foreground">With loyalty points</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Points</CardTitle>
            <Award className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {stats.totalPointsCirculating}
            </div>
            <p className="text-xs text-muted-foreground">
              {stats.totalPointsEarned} earned
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Points Redeemed</CardTitle>
            <Gift className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {stats.totalPointsRedeemed}
            </div>
            <p className="text-xs text-muted-foreground">Total points redeemed</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Points earned</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {stats.totalPointsEarned}
            </div>
            <p className="text-xs text-muted-foreground">Lifetime points earned</p>
          </CardContent>
        </Card>
      </div>

      {/* View Mode Toggle */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex gap-2">
          <Button
            variant={viewMode === "points" ? "default" : "outline"}
            onClick={() => setViewMode("points")}
          >
            <Award className="h-4 w-4 mr-2" />
            Points
          </Button>
          <Button
            variant={viewMode === "transactions" ? "default" : "outline"}
            onClick={() => setViewMode("transactions")}
          >
            <History className="h-4 w-4 mr-2" />
            Transactions
          </Button>
        </div>

        {viewMode === "transactions" && transactionsViewCustomerId && (
          <Button variant="outline" size="sm" onClick={handleClearCustomerFilter}>
            Clear Customer Filter
          </Button>
        )}
      </div>

      {/* Points View */}
      {viewMode === "points" && (
        <Card>
          <CardHeader>
            <CardTitle>Customer Loyalty Points</CardTitle>
            <CardDescription>View and manage customer loyalty point balances</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex gap-4 mb-4">
              <div className="flex-1">
                <Label htmlFor="search">Search Customers</Label>
                <div className="relative mt-1">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="search"
                    placeholder="Search by name, phone, or email..."
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value)
                      setPointsOffset(0)
                    }}
                    className="pl-10"
                  />
                </div>
              </div>
            </div>

            <LoyaltyPointsTable
              loyaltyPoints={allLoyaltyPoints}
              isLoading={isLoadingPoints}
              onAdjustPoints={handleAdjustPoints}
              onViewTransactions={handleViewTransactions}
            />

            {hasMorePoints && (
              <div className="flex justify-center mt-6">
                <Button
                  variant="outline"
                  onClick={() => setPointsOffset((offset) => offset + 20)}
                  disabled={isLoadingMorePoints}
                >
                  {isLoadingMorePoints ? (
                    <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Loading...</>
                  ) : "Load More"}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Transactions View */}
      {viewMode === "transactions" && (
        <Card>
          <CardHeader>
            <CardTitle>Loyalty Point Transactions</CardTitle>
            <CardDescription>View all loyalty point transactions and history</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
              <div>
                <Label htmlFor="type">Transaction Type</Label>
                <Select
                  value={transactionTypeFilter}
                  onValueChange={(value: "all" | "earned" | "redeemed" | "adjusted") =>
                  {
                    setTransactionTypeFilter(value)
                    setTransactionsOffset(0)
                  }
                  }
                >
                  <SelectTrigger className="mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Types</SelectItem>
                    <SelectItem value="earned">Earned</SelectItem>
                    <SelectItem value="redeemed">Redeemed</SelectItem>
                    <SelectItem value="adjusted">Adjusted</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <LoyaltyTransactionsTable
              transactions={filteredTransactions}
              isLoading={isLoadingTransactions}
              showAdjuster={false}
              onViewDetails={setSelectedTransaction}
            />

            {hasMoreTransactions && (
              <div className="flex justify-center mt-6">
                <Button
                  variant="outline"
                  onClick={() => setTransactionsOffset((offset) => offset + 20)}
                  disabled={isLoadingMoreTransactions}
                >
                  {isLoadingMoreTransactions ? (
                    <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Loading...</>
                  ) : "Load More"}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Dialogs */}
      {selectedLoyaltyPoints && (
        <AdjustPointsDialog
          open={!!selectedLoyaltyPoints}
          onOpenChange={(open) => !open && setSelectedLoyaltyPoints(null)}
          loyaltyPoints={selectedLoyaltyPoints}
          onAdjusted={() => setRefreshKey((key) => key + 1)}
        />
      )}

      {selectedTransaction && (
        <TransactionDetailsDialog
          open={!!selectedTransaction}
          onOpenChange={(open) => !open && setSelectedTransaction(null)}
          transaction={selectedTransaction}
        />
      )}
    </div>
  )
}
