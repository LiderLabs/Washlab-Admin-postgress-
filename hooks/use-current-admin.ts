"use client"

import { useAuth, useUser } from "@clerk/nextjs"
import { useEffect, useState } from "react"
import { ApiError, fetchApi } from "@/lib/api-client"

type AdminProfile = {
  id: string
  _id: string
  name: string
  email: string
  role: string
  createdAt: string
}

export function useCurrentAdmin() {
  const { user: clerkUser, isLoaded: isClerkLoaded } = useUser()
  const { isSignedIn, getToken } = useAuth()
  const [profileState, setProfileState] = useState<{
    clerkUserId: string | null
    profile: AdminProfile | null
    error: string | null
  }>({ clerkUserId: null, profile: null, error: null })
  const clerkUserId = clerkUser?.id ?? null

  useEffect(() => {
    if (!isClerkLoaded || !isSignedIn || !clerkUserId) return

    let active = true

    const loadAdmin = async () => {
      try {
        const token = await getToken()
        const profile = await fetchApi<AdminProfile>("/v1/admin/me", { token })
        if (active) {
          setProfileState({ clerkUserId, profile, error: null })
        }
      } catch (requestError) {
        if (active) {
          const error =
            requestError instanceof ApiError && requestError.status === 403
              ? null
              : requestError instanceof Error
                ? requestError.message
                : "Unable to verify admin access"
          setProfileState({ clerkUserId, profile: null, error })
        }
      }
    }

    void loadAdmin()

    return () => {
      active = false
    }
  }, [clerkUserId, getToken, isClerkLoaded, isSignedIn])

  const hasCurrentProfile = clerkUserId !== null && profileState.clerkUserId === clerkUserId
  const adminUser = hasCurrentProfile ? profileState.profile : null
  const error = hasCurrentProfile ? profileState.error : null
  const isLoading =
    !isClerkLoaded ||
    (Boolean(isSignedIn) && (!clerkUserId || !hasCurrentProfile))
  const isAdmin = adminUser?.role === "admin" || adminUser?.role === "super_admin"

  return {
    clerkUser,
    adminUser,
    adminId: adminUser?.id,
    error,
    isLoading,
    isAdmin,
    isAuthenticated: !!clerkUser,
  }
}
