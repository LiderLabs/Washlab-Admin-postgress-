'use client'

import { useEffect, useState, useMemo } from "react"
import { useAuth } from "@clerk/nextjs"
import { fetchApi } from "@/lib/api-client"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { toast } from "sonner"
import {
  Wrench, CheckCircle2, Trash2, Loader2, Building2, Clock,
  Filter, Plus, Ticket, Info,
} from "lucide-react"
import { format } from "date-fns"

const QUICK_TICKET_TYPES = [
  "Not spinning", "Coin stuck", "Not rolling", "Door won't close",
  "Water leaking", "Not draining", "Noisy", "Not starting",
]

type Branch = { id: string; _id: string; name: string }
type Machine = {
  id: string
  _id: string
  name: string
  displayName: string | null
  serialNumber: string | null
  otherDetails: string | null
  isActive: boolean
}
type MaintenanceTicket = {
  id: string
  _id: string
  branchId: string
  machineId: string | null
  machineName: string
  displayName: string | null
  serialNumber: string | null
  otherDetails: string | null
  faultTypes: string[]
  description: string | null
  status: string
  reportedAt: string
  reportedBy: string | null
  fixedAt: string | null
  fixedBy: string | null
}

const AdminMaintenance = () => {
  const { getToken, isLoaded, isSignedIn } = useAuth()
  const [branchList, setBranchList] = useState<Branch[]>([])
  const [allTicketsRaw, setAllTicketsRaw] = useState<MaintenanceTicket[] | null>(null)
  const [machines, setMachines] = useState<Machine[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)

  const [selectedBranchId, setSelectedBranchId] = useState<string>("all")
  const [statusFilter, setStatusFilter]         = useState<"all" | "open" | "fixed">("all")
  const [ticketToDelete, setTicketToDelete]     = useState<string | null>(null)

  // Open Ticket modal
  const [showAddTicket, setShowAddTicket]   = useState(false)
  const [addBranchId, setAddBranchId]       = useState("")
  const [addMachineId, setAddMachineId]     = useState("")
  const [addTicketTypes, setAddTicketTypes] = useState<string[]>([])
  const [addDescription, setAddDescription] = useState("")
  const [adding, setAdding]                 = useState(false)
  const [actionTicketId, setActionTicketId] = useState<string | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  useEffect(() => {
    let active = true
    if (!isLoaded) return
    if (!isSignedIn) {
      setAllTicketsRaw([])
      setLoadError("Sign in to view maintenance tickets.")
      return
    }

    const load = async () => {
      try {
        const token = await getToken()
        if (!token) throw new Error("Unable to get an authentication token")
        const [branches, initialTickets] = await Promise.all([
          fetchApi<Branch[]>("/v1/admin/branches?limit=200&offset=0", { token }),
          fetchApi<MaintenanceTicket[]>("/v1/admin/maintenance/tickets?limit=200&offset=0", { token }),
        ])
        const tickets = [...initialTickets]
        for (let offset = initialTickets.length; initialTickets.length === 200; offset += 200) {
          const page = await fetchApi<MaintenanceTicket[]>(
            `/v1/admin/maintenance/tickets?limit=200&offset=${offset}`,
            { token }
          )
          tickets.push(...page)
          if (page.length < 200) break
        }
        if (active) {
          setBranchList(branches)
          setAllTicketsRaw(tickets)
          setLoadError(null)
        }
      } catch (error) {
        if (active) {
          setAllTicketsRaw([])
          setLoadError(error instanceof Error ? error.message : "Unable to load maintenance tickets")
        }
      }
    }
    void load()
    return () => { active = false }
  }, [getToken, isLoaded, isSignedIn, refreshKey])

  useEffect(() => {
    let active = true
    if (!addBranchId || !isLoaded || !isSignedIn) {
      setMachines([])
      return
    }
    const loadMachines = async () => {
      try {
        const token = await getToken()
        if (!token) throw new Error("Unable to get an authentication token")
        const result = await fetchApi<Machine[]>(
          `/v1/admin/branches/${encodeURIComponent(addBranchId)}/machines?limit=200&offset=0`,
          { token }
        )
        if (active) {
          setMachines(result.filter((machine) => machine.isActive))
          setLoadError(null)
        }
      } catch (error) {
        if (active) {
          setMachines([])
          setLoadError(error instanceof Error ? error.message : "Unable to load machines")
        }
      }
    }
    void loadMachines()
    return () => { active = false }
  }, [addBranchId, getToken, isLoaded, isSignedIn])

  const tickets = useMemo(() => {
    let result = allTicketsRaw ?? []
    if (selectedBranchId !== "all") {
      result = result.filter((ticket) => ticket.branchId === selectedBranchId)
    }
    if (statusFilter !== "all") {
      result = result.filter((ticket) => ticket.status === statusFilter)
    }
    return result
  }, [allTicketsRaw, selectedBranchId, statusFilter])

  const getBranchName = (branchId: string) => {
    const b = branchList.find((b) => b._id === branchId || b.id === branchId)
    return b?.name ?? "Unknown Branch"
  }

  const handleMarkFixed = async (ticketId: string) => {
    setActionTicketId(ticketId)
    try {
      const token = await getToken()
      if (!token) throw new Error("Unable to get an authentication token")
      await fetchApi(`/v1/admin/maintenance/tickets/${encodeURIComponent(ticketId)}/resolve`, { method: "POST", token })
      toast.success("Ticket marked as resolved")
      setRefreshKey((key) => key + 1)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to update ticket")
    } finally {
      setActionTicketId(null)
    }
  }

  const handleDelete = async () => {
    if (!ticketToDelete) return
    setIsDeleting(true)
    try {
      const token = await getToken()
      if (!token) throw new Error("Unable to get an authentication token")
      await fetchApi(`/v1/admin/maintenance/tickets/${encodeURIComponent(ticketToDelete)}`, { method: "DELETE", token })
      toast.success("Ticket deleted")
      setTicketToDelete(null)
      setRefreshKey((key) => key + 1)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to delete ticket")
    } finally {
      setIsDeleting(false)
    }
  }

  const handleAddTicket = async () => {
    if (!addBranchId)  { toast.error("Select a branch"); return }
    if (!addMachineId) { toast.error("Select a machine"); return }
    if (addTicketTypes.length === 0 && !addDescription.trim()) {
      toast.error("Select an issue type or describe the problem"); return
    }
    setAdding(true)
    try {
      const token = await getToken()
      if (!token) throw new Error("Unable to get an authentication token")
      await fetchApi("/v1/admin/maintenance/tickets", {
        method: "POST",
        token,
        body: {
          branchId: addBranchId,
          machineId: addMachineId,
          faultTypes: addTicketTypes,
          description: addDescription.trim() || undefined,
        },
      })
      toast.success("Ticket opened")
      setShowAddTicket(false)
      setAddBranchId(""); setAddMachineId(""); setAddTicketTypes([]); setAddDescription("")
      setRefreshKey((key) => key + 1)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to open ticket")
    } finally {
      setAdding(false)
    }
  }

  const allTickets   = allTicketsRaw ?? []
  const openTickets  = allTickets.filter((ticket) => ticket.status === "open")
  const fixedTickets = allTickets.filter((ticket) => ticket.status === "fixed")

  const ticketBreakdown = QUICK_TICKET_TYPES.reduce<Record<string, number>>((acc, f) => {
    acc[f] = openTickets.filter((ticket) => ticket.faultTypes.includes(f)).length
    return acc
  }, {})
  const topTicketTypes = Object.entries(ticketBreakdown)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)

  return (
    <div>
      {/* -- Header -- */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground">Maintenance</h1>
          <p className="text-sm sm:text-base text-muted-foreground mt-1">
            Track and resolve machine tickets
          </p>
        </div>
        <Button onClick={() => setShowAddTicket(true)} className="gap-2">
          <Plus className="w-4 h-4" /> Open Ticket
        </Button>
      </div>

      {loadError && <p className="mb-4 text-sm text-destructive">{loadError}</p>}

      {/* -- Stat cards -- */}
      <div className="space-y-3 mb-6">
        <div className="grid grid-cols-3 gap-3">
          <Card className="border-2 border-primary/20 bg-gradient-to-br from-primary/5 to-primary/10">
            <CardContent className="py-4 px-5">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Total Tickets</p>
              <div className="flex items-baseline gap-2">
                <span className="text-4xl font-bold text-primary">{allTickets.length}</span>
                <span className="text-xs text-muted-foreground">all time</span>
              </div>
            </CardContent>
          </Card>
          <Card className="border-2 border-red-200 bg-red-50 dark:bg-red-950/20 dark:border-red-800">
            <CardContent className="py-4 px-5">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Open Tickets</p>
              <div className="flex items-baseline gap-2">
                <span className="text-4xl font-bold text-red-600">{openTickets.length}</span>
                <span className="text-xs text-muted-foreground">need attention</span>
              </div>
            </CardContent>
          </Card>
          <Card className="border-2 border-green-200 bg-green-50 dark:bg-green-950/20 dark:border-green-800">
            <CardContent className="py-4 px-5">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Resolved</p>
              <div className="flex items-baseline gap-2">
                <span className="text-4xl font-bold text-green-600">{fixedTickets.length}</span>
                <span className="text-xs text-muted-foreground">
                  {allTickets.length > 0
                    ? `${Math.round((fixedTickets.length / allTickets.length) * 100)}% resolution rate`
                    : "–"}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardContent className="py-3 px-5">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Top Open Ticket Types</p>
            {topTicketTypes.length === 0 ? (
              <p className="text-sm text-muted-foreground py-1">No open tickets — all machines running smoothly.</p>
            ) : (
              <div className="grid grid-cols-4 divide-x divide-border">
                {topTicketTypes.map(([label, count]) => (
                  <div key={label} className="flex flex-col items-center px-3 first:pl-0 last:pr-0">
                    <span className="text-3xl font-bold text-red-500">{count}</span>
                    <span className="text-xs text-muted-foreground text-center leading-tight mt-1.5">{label}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* -- Filters -- */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Filter className="h-5 w-5" />
            Filters
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="branch-filter">Branch</Label>
              <select
                id="branch-filter"
                value={selectedBranchId}
                onChange={e => setSelectedBranchId(e.target.value)}
                className="mt-2 w-full h-9 rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
              >
                <option value="all">All Branches</option>
                {(branchList as any[]).map((b: any) => (
                  <option key={b._id} value={b._id}>{b.name}</option>
                ))}
              </select>
            </div>
            <div>
              <Label>Status</Label>
              <div className="mt-2 flex gap-2">
                {(["all", "open", "fixed"] as const).map(s => (
                  <button
                    key={s}
                    onClick={() => setStatusFilter(s)}
                    className={
                      "flex-1 py-1.5 rounded-md text-sm font-medium border transition-all " +
                      (statusFilter === s
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-muted text-muted-foreground border-border hover:border-muted-foreground/40")
                    }
                  >
                    {s === "all" ? "All" : s === "open" ? "Open" : "Resolved"}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* -- Ticket list -- */}
      {allTicketsRaw === null ? (
        <Card><CardContent className="flex items-center justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></CardContent></Card>
      ) : tickets.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16 text-muted-foreground">
            <Wrench className="h-12 w-12 mb-4 opacity-20" />
            <h3 className="font-semibold text-lg mb-1">No tickets found</h3>
            <p className="text-sm text-center">
              {selectedBranchId !== "all" && statusFilter === "all"
                ? "No tickets for this branch."
                : statusFilter === "open"
                ? "No open tickets for the selected filters."
                : statusFilter === "fixed"
                ? "No resolved tickets for the selected filters."
                : "No tickets have been reported yet."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {tickets.map((ticket: any) => {
            const isOpen = ticket.status === "open"
            return (
              <Card key={ticket._id} className={`transition-opacity ${isOpen ? "" : "opacity-60"}`}>
                <CardContent className="p-0">
                  <div className="flex items-start gap-4 p-5">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${isOpen ? "bg-red-100 dark:bg-red-950/40" : "bg-green-100 dark:bg-green-950/40"}`}>
                      <Wrench className={`w-5 h-5 ${isOpen ? "text-red-500" : "text-green-500"}`} />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-3 flex-wrap">
                        <div className="flex-1 min-w-0">
                          {/* Admin sees: full machine name prominently */}
                          <p className="font-semibold text-foreground">{ticket.machineName}</p>

                          {/* Machine detail row — serial, displayName, otherDetails */}
                          <div className="flex items-center gap-2 mt-1 flex-wrap">
                            <div className="flex items-center gap-1.5">
                              <Building2 className="w-3 h-3 text-muted-foreground" />
                              <span className="text-xs text-muted-foreground">{getBranchName(ticket.branchId)}</span>
                            </div>
                            {ticket.displayName && ticket.displayName !== ticket.machineName && (
                              <span className="text-[10px] bg-muted text-muted-foreground px-1.5 py-0.5 rounded font-medium">
                                Attendant saw: {ticket.displayName}
                              </span>
                            )}
                            {ticket.serialNumber && (
                              <span className="text-[10px] font-mono bg-muted text-muted-foreground px-1.5 py-0.5 rounded">
                                SN: {ticket.serialNumber}
                              </span>
                            )}
                          </div>
                          {/* Brand / other details */}
                          {ticket.otherDetails && (
                            <p className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-1">
                              <Info className="w-3 h-3 shrink-0" />
                              {ticket.otherDetails}
                            </p>
                          )}
                        </div>

                        <Badge className={isOpen
                          ? "bg-red-100 text-red-600 border-red-200 dark:bg-red-950/30 dark:border-red-800"
                          : "bg-green-100 text-green-700 border-green-200 dark:bg-green-950/30 dark:border-green-800"
                        }>
                          {isOpen ? "Open" : "Resolved"}
                        </Badge>
                      </div>

                      {/* Issue type tags */}
                      {ticket.faultTypes?.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-3">
                          {ticket.faultTypes.map((ft: string) => (
                            <span key={ft} className="text-xs px-2 py-0.5 bg-red-50 text-red-600 border border-red-200 dark:bg-red-950/20 dark:border-red-800 rounded-full font-medium">
                              {ft}
                            </span>
                          ))}
                        </div>
                      )}

                      {ticket.description && (
                        <p className="text-sm text-muted-foreground mt-2">{ticket.description}</p>
                      )}

                      <Separator className="my-3" />

                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <Clock className="w-3 h-3" />
                            Reported {format(new Date(ticket.reportedAt), "MMM d, yyyy 'at' h:mm a")}
                            {ticket.reportedBy && <span>· by {ticket.reportedBy}</span>}
                          </div>
                          {ticket.fixedAt && (
                            <div className="flex items-center gap-1.5 text-xs text-green-600">
                              <CheckCircle2 className="w-3 h-3" />
                              Resolved {format(new Date(ticket.fixedAt), "MMM d, yyyy 'at' h:mm a")}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          {isOpen && (
                            <Button size="sm" className="h-8 text-xs bg-green-500 hover:bg-green-600 text-white" onClick={() => handleMarkFixed(ticket._id)} disabled={actionTicketId === ticket._id}>
                              {actionTicketId === ticket._id ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />} Mark Resolved
                            </Button>
                          )}
                          <Button size="sm" variant="ghost" className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive" onClick={() => setTicketToDelete(ticket._id)}>
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* -- Open Ticket Modal -- */}
      <Dialog open={showAddTicket} onOpenChange={setShowAddTicket}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Open a Ticket</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <Label className="text-xs text-muted-foreground uppercase tracking-wide">Branch</Label>
              <select
                value={addBranchId}
                onChange={e => { setAddBranchId(e.target.value); setAddMachineId("") }}
                className="mt-1.5 w-full h-9 rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
              >
                <option value="">Select branch…</option>
                {(branchList as any[]).map((b: any) => (
                  <option key={b._id} value={b._id}>{b.name}</option>
                ))}
              </select>
            </div>

            {/* Machine dropdown — admin modal shows both display + full name */}
            <div>
              <Label className="text-xs text-muted-foreground uppercase tracking-wide">Machine</Label>
              <select
                value={addMachineId}
                onChange={e => setAddMachineId(e.target.value)}
                disabled={!addBranchId}
                className="mt-1.5 w-full h-9 rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-50"
              >
                <option value="">Select machine…</option>
                {machines.map((m) => (
                  <option key={m._id} value={m._id}>
                    {m.displayName}{m.name !== m.displayName ? ` — ${m.name}` : ""}
                    {m.serialNumber ? ` (SN: ${m.serialNumber})` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <Label className="text-xs text-muted-foreground uppercase tracking-wide mb-2 block">Issue Type</Label>
              <div className="flex flex-wrap gap-2">
                {QUICK_TICKET_TYPES.map(f => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setAddTicketTypes(prev =>
                      prev.includes(f) ? prev.filter(x => x !== f) : [...prev, f]
                    )}
                    className={
                      "px-3 py-1 rounded-full text-xs font-medium border transition-all " +
                      (addTicketTypes.includes(f)
                        ? "bg-destructive text-destructive-foreground border-destructive"
                        : "bg-muted text-muted-foreground border-border hover:border-destructive/50")
                    }
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <Label className="text-xs text-muted-foreground uppercase tracking-wide">Additional Details</Label>
              <Textarea
                value={addDescription}
                onChange={e => setAddDescription(e.target.value)}
                placeholder="Describe the issue in more detail…"
                rows={3}
                className="mt-1.5 text-sm resize-none"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddTicket(false)}>Cancel</Button>
            <Button onClick={handleAddTicket} disabled={adding}>
              {adding
                ? <><Loader2 className="w-4 h-4 animate-spin mr-2" />Opening…</>
                : <><Ticket className="w-4 h-4 mr-2" />Open Ticket</>
              }
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* -- Delete confirm -- */}
      <AlertDialog open={!!ticketToDelete} onOpenChange={() => setTicketToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Ticket</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this ticket? This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setTicketToDelete(null)} disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} disabled={isDeleting} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {isDeleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

export default AdminMaintenance