"use client"

import { useState, useEffect } from "react"
import { useAuth, UserProfile } from "@clerk/nextjs"
import { fetchApi } from "@/lib/api-client"
import { toast } from "sonner"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  User, Lock, Palette, Shield,
  Save, Moon, Sun, Loader2, CheckCircle, Mail, Crown, Settings
} from "lucide-react"

type AdminProfile = {
  id: string
  _id: string
  name: string
  email: string
  role: string
}
type SystemSettings = {
  id: number
  taxRatePercent: number
  pointsPerGhs: number
  minRedemptionPoints: number
  autoLogoutMinutes: number
  deliveryPricing?: {
    dropoff_self: number
    dropoff_delivery: number
    pickup_self: number
    full_service: number
  }
  updatedAt: string
}

const AdminSettings = () => {
  const { getToken, isLoaded, isSignedIn } = useAuth()
  const [showClerkProfile, setShowClerkProfile] = useState(false)
  const [clerkProfileTab, setClerkProfileTab] = useState<"profile" | "security">("profile")
  const [adminProfile, setAdminProfile] = useState<AdminProfile | null>(null)
  const [systemSettings, setSystemSettings] = useState<SystemSettings | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [savingSettings, setSavingSettings] = useState(false)
  const [isDark, setIsDark] = useState(false)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
    setIsDark(document.documentElement.classList.contains("dark"))
  }, [])

  useEffect(() => {
    let active = true
    if (!isLoaded) return
    if (!isSignedIn) {
      setLoadError("Sign in to manage system settings.")
      setIsLoading(false)
      return
    }

    const load = async () => {
      setIsLoading(true)
      try {
        const token = await getToken()
        if (!token) throw new Error("Unable to get an authentication token")
        const [profile, settings] = await Promise.all([
          fetchApi<AdminProfile>("/v1/admin/me", { token }),
          fetchApi<SystemSettings>("/v1/admin/settings", { token }),
        ])
        if (active) {
          setAdminProfile(profile)
          setSystemSettings(settings)
          setLoadError(null)
        }
      } catch (error) {
        if (active) setLoadError(error instanceof Error ? error.message : "Unable to load settings")
      } finally {
        if (active) setIsLoading(false)
      }
    }
    void load()
    return () => { active = false }
  }, [getToken, isLoaded, isSignedIn])

  const toggleTheme = () => {
    const next = !isDark
    setIsDark(next)
    document.documentElement.classList.toggle("dark", next)
    localStorage.setItem("washlab-theme", next ? "dark" : "light")
  }

  const saveSettings = async () => {
    if (!systemSettings) return
    if (!Number.isFinite(systemSettings.taxRatePercent) || systemSettings.taxRatePercent < 0) {
      toast.error("Tax rate must be zero or greater")
      return
    }
    if (!Number.isInteger(systemSettings.pointsPerGhs) || systemSettings.pointsPerGhs < 1) {
      toast.error("Points per GHS must be a positive whole number")
      return
    }
    if (!Number.isInteger(systemSettings.minRedemptionPoints) || systemSettings.minRedemptionPoints < 0) {
      toast.error("Minimum redemption points must be a non-negative whole number")
      return
    }
    if (!Number.isInteger(systemSettings.autoLogoutMinutes) || systemSettings.autoLogoutMinutes < 1) {
      toast.error("Auto-logout must be a positive whole number")
      return
    }
    setSavingSettings(true)
    try {
      const token = await getToken()
      if (!token) throw new Error("Unable to get an authentication token")
      await fetchApi("/v1/admin/settings", {
        method: "PATCH",
        token,
        body: {
          taxRatePercent: systemSettings.taxRatePercent,
          pointsPerGhs: systemSettings.pointsPerGhs,
          minRedemptionPoints: systemSettings.minRedemptionPoints,
          autoLogoutMinutes: systemSettings.autoLogoutMinutes,
        },
      })
      const updatedSettings = await fetchApi<SystemSettings>("/v1/admin/settings", { token })
      setSystemSettings(updatedSettings)
      toast.success("Settings saved!")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save settings")
    } finally {
      setSavingSettings(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (!adminProfile || !systemSettings) {
    return (
      <div className="max-w-2xl mx-auto py-12 text-center text-sm text-destructive">
        {loadError ?? "Unable to load account and system settings."}
      </div>
    )
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6 pb-12">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Settings</h1>
        <p className="text-sm text-muted-foreground mt-1">Manage your account and app preferences</p>
      </div>
      {loadError && <p className="text-sm text-destructive">{loadError}</p>}

      {/* Profile */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <User className="w-4 h-4 text-primary" />
            Profile
          </CardTitle>
          <CardDescription className="text-xs">Your personal account details</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-3 p-3 bg-muted/40 rounded-lg">
            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-sm">
              {(adminProfile.name || "A").charAt(0).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-sm truncate">{adminProfile.name}</p>
              <p className="text-xs text-muted-foreground truncate">{adminProfile.email}</p>
            </div>
            <Badge variant="secondary" className="text-xs capitalize flex items-center gap-1 shrink-0">
              {adminProfile.role === "super_admin" && <Crown className="w-3 h-3" />}
              {adminProfile.role === "super_admin" ? "Super Admin" : "Admin"}
            </Badge>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Email Address</Label>
            <div className="flex items-center gap-2">
              <Input
                value={adminProfile.email}
                disabled
                className="h-9 text-sm bg-muted/50"
              />
              <Badge variant="outline" className="text-xs shrink-0 text-muted-foreground">
                <Mail className="w-3 h-3 mr-1" />
                Clerk
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">Email is managed via Clerk.</p>
          </div>

          <div className="flex items-center justify-between pt-1">
            <Button
              variant="outline"
              size="sm"
              className="text-xs gap-1.5"
              onClick={() => { setClerkProfileTab("profile"); setShowClerkProfile(true) }}
            >
              <Settings className="w-3 h-3" />
              Manage Account
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Password */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Lock className="w-4 h-4 text-primary" />
            Password & Security
          </CardTitle>
          <CardDescription className="text-xs">Manage your login credentials</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between p-3 bg-muted/40 rounded-lg">
            <div>
              <p className="text-sm font-medium">Change Password</p>
              <p className="text-xs text-muted-foreground mt-0.5">Update your login password</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="text-xs gap-1.5 shrink-0"
              onClick={() => { setClerkProfileTab("security"); setShowClerkProfile(true) }}
            >
              <Lock className="w-3 h-3" />
              Change Password
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Appearance */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Palette className="w-4 h-4 text-primary" />
            Appearance
          </CardTitle>
          <CardDescription className="text-xs">Customize how the app looks</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-muted flex items-center justify-center">
                {mounted && (isDark
                  ? <Moon className="w-4 h-4 text-foreground" />
                  : <Sun className="w-4 h-4 text-yellow-500" />
                )}
              </div>
              <div>
                <p className="text-sm font-medium">{mounted && isDark ? "Dark Mode" : "Light Mode"}</p>
                <p className="text-xs text-muted-foreground">Toggle the app theme</p>
              </div>
            </div>
            <Switch checked={mounted ? isDark : false} onCheckedChange={toggleTheme} />
          </div>
        </CardContent>
      </Card>

      {/* System settings */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Shield className="w-4 h-4 text-primary" />
            System Configuration
          </CardTitle>
          <CardDescription className="text-xs">Tax, loyalty, and session settings</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <Label className="text-xs">Tax Rate (%)</Label>
            <Input
              type="number"
              min={0}
              step="0.01"
              value={systemSettings.taxRatePercent}
              onChange={(e) => setSystemSettings((current) => current && ({ ...current, taxRatePercent: Number(e.target.value) }))}
              className="h-9 text-sm"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Points per GHS</Label>
            <Input
              type="number"
              min={1}
              step={1}
              value={systemSettings.pointsPerGhs}
              onChange={(e) => setSystemSettings((current) => current && ({ ...current, pointsPerGhs: Number(e.target.value) }))}
              className="h-9 text-sm"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Minimum Redemption Points</Label>
            <Input
              type="number"
              min={0}
              step={1}
              value={systemSettings.minRedemptionPoints}
              onChange={(e) => setSystemSettings((current) => current && ({ ...current, minRedemptionPoints: Number(e.target.value) }))}
              className="h-9 text-sm"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Auto-logout after (minutes)</Label>
            <Input
              type="number"
              min={1}
              step={1}
              value={systemSettings.autoLogoutMinutes}
              onChange={(e) => setSystemSettings((current) => current && ({ ...current, autoLogoutMinutes: Number(e.target.value) }))}
              className="h-9 text-sm"
            />
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button onClick={saveSettings} disabled={savingSettings} className="gap-2">
          {savingSettings ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
          Save All Settings
        </Button>
      </div>

      {/* Clerk UserProfile Dialog */}
      <Dialog open={showClerkProfile} onOpenChange={setShowClerkProfile}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto p-0">
          <DialogHeader className="px-6 pt-6 pb-2">
            <DialogTitle className="text-base font-semibold">
              {clerkProfileTab === "security" ? "Password & Security" : "Manage Account"}
            </DialogTitle>
          </DialogHeader>
          <div className="px-2 pb-4">
            <UserProfile
              routing="hash"
              appearance={{
                elements: {
                  rootBox: "w-full",
                  card: "shadow-none border-0 w-full",
                  navbar: clerkProfileTab === "security" ? "hidden" : undefined,
                }
              }}
            />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default AdminSettings
