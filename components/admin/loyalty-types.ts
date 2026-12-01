export interface LoyaltyCustomerPoints {
  id: string;
  _id: string;
  customerId: string;
  customer: {
    _id: string;
    name: string;
    phoneNumber: string;
    email: string | null;
  } | null;
  points: number;
  totalEarned: number;
  totalRedeemed: number;
  lastEarnedAt: string | null;
}

export interface LoyaltyTransaction {
  id: string;
  _id: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  orderId: string | null;
  orderNumber: string | null;
  type: "earned" | "redeemed" | "adjusted";
  pointsDelta: number;
  balanceAfter: number;
  reason: string;
  createdAt: string;
}
