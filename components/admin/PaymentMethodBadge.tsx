"use client"

import type { AdminPaymentMethod } from "@/lib/admin-api-types"
import { Badge } from "@/components/ui/badge"
import { Wallet, CreditCard, Ticket, Repeat, type LucideIcon } from "lucide-react"

interface PaymentMethodBadgeProps {
  method: AdminPaymentMethod
  variant?: "default" | "outline"
}

const methodConfig: Record<AdminPaymentMethod, { label: string; icon: LucideIcon | null }> = {
  mobile_money: { label: "Mobile Money", icon: Wallet },
  card: { label: "Card", icon: CreditCard },
  cash: { label: "Cash", icon: null },
  voucher: { label: "Voucher", icon: Ticket },
  subscription: { label: "Subscription", icon: Repeat },
}

export const PaymentMethodBadge = ({
  method,
  variant = "outline",
}: PaymentMethodBadgeProps) => {
  const { label, icon: Icon } = methodConfig[method]

  return (
    <Badge variant={variant} className="gap-1.5">
      {Icon && <Icon className="h-3 w-3" />}
      {!Icon && <span className="font-bold text-xs">₵</span>}
      {label}
    </Badge>
  )
}

