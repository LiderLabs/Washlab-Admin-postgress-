export type AdminBranch = {
  id: string
  _id: string
  name: string
  code: string
}

export type AdminPaymentStatus = "pending" | "paid" | "failed" | "refunded"
export type AdminPaymentMethod = "cash" | "mobile_money" | "card" | "voucher" | "subscription"

export type AdminPaymentTransaction = {
  id: string
  orderId: string | null
  orderNumber: string | null
  customerId: string | null
  customerName: string | null
  branchId: string
  branchName: string | null
  amountPesewas: string
  currency: string
  method: AdminPaymentMethod
  status: AdminPaymentStatus
  gatewayReference: string | null
  paidAt: string | null
  createdAt: string
}

export type AdminPaymentAnalytics = {
  totalRevenue: number
  cashAmount: number
  mobileMoneyAmount: number
  cardAmount: number
  paystackAmount: number
  byDay: Record<string, number>
  byDayByMethod: Record<string, { cash: number; mobile_money: number; card: number }>
}

export type AdminOrderSummary = {
  id: string
  _id: string
  orderNumber: string
  customerId: string | null
  customerName: string | null
  branchId: string
  branchName: string | null
  status: string
  paymentStatus: string
  paymentMethod: string | null
  totalAmount: number
  totalAmountPesewas: string
  finalPrice: number
  weightKg: number | null
  serviceType: string
  createdAt: string
  updatedAt: string
}

export type AdminOrderAnalytics = {
  totalOrders: number
  ordersByStatus: Record<string, number>
}

export type AdminOrderDetails = {
  id: string
  _id: string
  orderNumber: string
  customerId: string | null
  customer: {
    id: string
    _id: string
    name: string
    phoneNumber: string
    email: string | null
  } | null
  branchId: string
  branch: {
    id: string
    _id: string
    name: string
    code: string
    address: string
    city: string
  } | null
  orderType: string
  serviceType: string
  bagNumber: string | null
  itemCount: number | null
  estimatedLoads: number | null
  extraWashLoads: number
  extraDryLoads: number
  whitesSeparate: boolean
  notes: string | null
  isDelivery: boolean
  deliveryAddress: string | null
  deliveryPhone: string | null
  status: string
  weightKg: number | null
  basePrice: number
  servicePrice: number
  deliveryFee: number
  discount: number
  finalPrice: number
  paymentStatus: string
  paymentMethod: string | null
  statusHistory: Array<{
    status: string
    changedAt: string
    changedByRole: string
    notes: string | null
  }>
  createdAt: string
  updatedAt: string
}

export type AdminOrderView = AdminOrderDetails & {
  customerPhoneNumber?: string
  estimatedWeight?: number | null
  actualWeight?: number | null
  totalPrice: number
  deliveryHall?: string | null
  deliveryRoom?: string | null
  deliveryPhoneNumber?: string | null
  bagCardNumber?: string | null
}

export type AdminCustomer = {
  id: string
  _id: string
  name: string
  phoneNumber: string
  email: string | null
  branchId: string | null
  branchName: string | null
  allBranches: string | null
  status: "active" | "blocked" | "suspended" | "restricted"
  statusNote: string | null
  isRegistered: boolean
  isVerified: boolean
  loyaltyPoints: number
  orderCount: number
  completedOrderCount: number
  totalSpent: number
  lastOrderDate: string | null
  lastOrderNumber: string | null
  createdAt: string
}

export type AdminCustomerStats = {
  totalCustomers: number
  registeredCustomers: number
  walkInCustomers: number
  activeCustomers: number
  blockedCustomers: number
  suspendedCustomers: number
  restrictedCustomers: number
  verifiedCustomers: number
  customersWithActiveOrders: number
  totalRevenue: number
  branchCustomerCounts: Array<{
    branchId: string
    branchName: string
    customerCount: number
  }>
}

export type AdminLoyaltyStats = {
  totalPointsCirculating: number
  totalPointsEarned: number
  totalPointsRedeemed: number
  customerCount: number
  topCustomers: Array<{
    customerId: string
    _id: string
    name: string
    phoneNumber: string
    points: number
  }>
}
