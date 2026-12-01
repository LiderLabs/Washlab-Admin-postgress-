"use client"

import type { LoyaltyTransaction } from "./loyalty-types"
import {
  TableCell,
  TableRow,
} from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import { TransactionTypeBadge } from "./TransactionTypeBadge"
import { User, Eye } from "lucide-react"
import { format } from "date-fns"
import { cn } from "@/lib/utils"

interface LoyaltyTransactionsTableRowProps {
  transaction: LoyaltyTransaction
  onViewDetails: (transaction: LoyaltyTransaction) => void
}

export const LoyaltyTransactionsTableRow = ({
  transaction,
  onViewDetails,
}: LoyaltyTransactionsTableRowProps) => {
  const pointsChange = transaction.pointsDelta > 0 ? `+${transaction.pointsDelta}` : `${transaction.pointsDelta}`
  const isPositive = transaction.pointsDelta > 0

  return (
    <TableRow>
      <TableCell className="font-medium whitespace-nowrap">
        <div className="flex items-center gap-2">
          
          <div>
            <div className="font-medium">{transaction.customerName || "Unknown Customer"}</div>
            {transaction.customerPhone && (
              <div className="text-xs text-muted-foreground">
                {transaction.customerPhone}
              </div>
            )}
          </div>
        </div>
      </TableCell>
      <TableCell className="whitespace-nowrap">
        <TransactionTypeBadge type={transaction.type} size="sm" />
      </TableCell>
      <TableCell className="whitespace-nowrap">
        <span className={cn(
          "font-semibold",
          isPositive ? "text-green-600 dark:text-green-400" : "text-orange-600 dark:text-orange-400"
        )}>
          {pointsChange}
        </span>
      </TableCell>
      <TableCell className="whitespace-nowrap font-medium">
        {transaction.balanceAfter}
      </TableCell>
      <TableCell className="whitespace-nowrap">
        {transaction.orderId ? (
          <div className="flex items-center gap-1.5 text-sm">
            <span className="font-medium">{transaction.orderNumber || transaction.orderId}</span>
          </div>
        ) : (
          <span className="text-muted-foreground text-sm">—</span>
        )}
      </TableCell>
      <TableCell className="whitespace-nowrap text-sm text-muted-foreground max-w-[200px] truncate">
        {transaction.reason || "—"}
      </TableCell>
      <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
        {format(new Date(transaction.createdAt), "MMM d, yyyy HH:mm")}
      </TableCell>
      <TableCell className="text-right whitespace-nowrap">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onViewDetails(transaction)}
        >
          <Eye className="h-3.5 w-3.5 mr-1.5" />
          View
        </Button>
      </TableCell>
    </TableRow>
  )
}


