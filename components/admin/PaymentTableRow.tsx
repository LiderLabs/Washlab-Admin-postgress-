"use client"

import type { AdminPaymentTransaction } from "@/lib/admin-api-types"
import { Button } from "@/components/ui/button"
import { PaymentStatusBadge } from "./PaymentStatusBadge"
import { PaymentMethodBadge } from "./PaymentMethodBadge"
import {
  TableRow,
  TableCell,
} from "@/components/ui/table"
import {
  Eye,
} from "lucide-react"
import { format } from "date-fns"

interface PaymentTableRowProps {
  payment: AdminPaymentTransaction
  onViewDetails: (payment: AdminPaymentTransaction) => void
}

export const PaymentTableRow = ({
  payment,
  onViewDetails,
}: PaymentTableRowProps) => {
  return (
    <TableRow className="hover:bg-muted/50">
      {/* Transaction ID */}
      <TableCell className="font-medium whitespace-nowrap">
        <div className="flex items-center gap-2">
          
          <span className="font-mono text-sm">{payment.id.slice(-8).toUpperCase()}</span>
        </div>
      </TableCell>

      {/* Order Number */}
      <TableCell className="whitespace-nowrap">
        {payment.orderNumber ? (
          <div className="flex items-center gap-2">
            <span className="text-sm">{payment.orderNumber}</span>
          </div>
        ) : (
          <span className="text-sm text-muted-foreground">N/A</span>
        )}
      </TableCell>

      {/* Customer */}
      <TableCell className="whitespace-nowrap">
        {payment.customerName ? (
          <div className="flex items-center gap-2">
            <span className="text-sm">{payment.customerName}</span>
          </div>
        ) : (
          <span className="text-sm text-muted-foreground">N/A</span>
        )}
      </TableCell>

      {/* Amount */}
      <TableCell className="whitespace-nowrap">
        <div className="flex flex-col gap-0.5">
          {Number(payment.amountPesewas) === 0 ? (
            <span className="text-xs font-bold text-green-600 bg-green-50 border border-green-200 rounded px-1.5 py-0.5 w-fit">FREE</span>
          ) : (
            <div className="flex items-center gap-1">
              <span className="h-3.5 w-3.5 text-muted-foreground font-bold">₵</span>
              <span className="font-semibold text-green-600">
                {payment.currency} {(Number(payment.amountPesewas) / 100).toFixed(2)}
              </span>
            </div>
          )}
        </div>
      </TableCell>

      {/* Payment Method */}
      <TableCell className="whitespace-nowrap">
        {Number(payment.amountPesewas) === 0 ? (
          <span className="text-xs text-muted-foreground italic">Free</span>
        ) : (
          <PaymentMethodBadge method={payment.method} />
        )}
      </TableCell>

      {/* Status */}
      <TableCell className="whitespace-nowrap">
        <PaymentStatusBadge status={payment.status} size="sm" />
      </TableCell>

      {/* Date */}
      <TableCell className="whitespace-nowrap">
        <div className="flex items-center gap-1 text-sm text-muted-foreground">
          
          <span>{format(new Date(payment.createdAt), "MMM d, yyyy")}</span>
        </div>
      </TableCell>

      {/* Actions */}
      <TableCell className="whitespace-nowrap">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onViewDetails(payment)}
        >
          <Eye className="h-4 w-4 mr-2" />
          View
        </Button>
      </TableCell>
    </TableRow>
  )
}


