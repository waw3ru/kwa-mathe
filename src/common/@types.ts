export type StaffRole = 'owner' | 'waiter' | 'chef';

export type Role = StaffRole | 'anonymous';

export type OrderType = 'dine-in' | 'pickup' | 'delivery';

export type OrderSource = 'staff' | 'public';

export type OrderStatus =
  | 'pending'
  | 'preparing'
  | 'ready'
  | 'served'
  | 'completed'
  | 'cancelled';

export type DeliveryStatus =
  | 'pending'
  | 'assigned'
  | 'picked_up'
  | 'in_transit'
  | 'delivered'
  | 'failed'
  | 'cancelled';

export type PaymentMethod = 'cash' | 'card' | 'mpesa' | 'bank';

export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'reconciled';

export interface MenuItem {
  id: string;
  name: string;
  description: string;
  category: string;
  price: number;
  available: boolean;
  chefName: string;
  imageUrl?: string;
}

export interface OrderItem {
  menuItemId: string;
  name: string;
  price: number;
  quantity: number;
  chefName: string;
}

export interface Order {
  id: string;
  tableNumber: string;
  customerName: string;
  customerPhone: string;
  partySize: number;
  items: OrderItem[];
  status: OrderStatus;
  etaMinutes: number | null;
  waiterName: string;
  chefName: string;
  notes: string;
  orderType?: OrderType;
  trackingCode?: string;
  deliveryAddress?: string;
  deliveryNotes?: string;
  source?: OrderSource;
  createdAt: number;
  updatedAt: number;
}

export interface DeliveryTrackingEvent {
  status: DeliveryStatus;
  note: string;
  location?: string;
  timestamp: number;
  updatedBy?: string;
}

export interface Delivery {
  id: string;
  orderId: string;
  trackingCode: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  deliveryNotes: string;
  riderName: string;
  riderPhone: string;
  status: DeliveryStatus;
  etaMinutes: number | null;
  deliveryFee: number;
  currentLocation: string;
  trackingHistory: DeliveryTrackingEvent[];
  dispatchedAt: number | null;
  deliveredAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface PaymentPart {
  id: string;
  paymentId: string;
  orderId: string;
  payerLabel: string;
  amount: number;
  method: PaymentMethod;
  status: PaymentStatus;
  reference: string;
  createdAt: number;
}

export interface Payment {
  id: string;
  orderId: string;
  mode: 'whole' | 'equal' | 'per-contribution';
  total: number;
  parts: PaymentPart[];
  createdAt: number;
}

export interface Feedback {
  id: string;
  orderId: string;
  deliveryId?: string | null;
  foodRating: number;
  serviceRating: number;
  deliveryRating?: number | null;
  chefName: string;
  waiterName: string;
  riderName?: string;
  comment: string;
  source?: 'staff' | 'customer';
  createdAt: number;
}

export interface PublicOrderTrace {
  order: Order;
  delivery: Delivery | null;
  hasFeedback: boolean;
  total: number;
}

export interface StaffMember {
  id: string;
  name: string;
  role: Role;
}

export interface DashboardStats {
  totalOrders: number;
  pendingOrders: number;
  completedOrders: number;
  totalRevenue: number;
  paidRevenue: number;
  unpaidRevenue: number;
  averageFoodRating: number;
  averageServiceRating: number;
  topItems: { name: string; quantity: number; revenue: number }[];
  orderStatusCounts: Record<OrderStatus, number>;
}

// Legacy worker record types (kept for worker scaffolding)
export interface MealRecord {
  mealId: string;
  title: string;
  description: string;
  pricePerUnit: number;
  unit: number;
  isAvailable: boolean;
}

export interface MealOrderRecord {
  orderId: string;
  orders: string[];
  status?: OrderStatus;
}

export interface TransactionRecord {
  transactionId: string;
  orderId: string;
  totalAmount: number;
  isPaid: boolean;
}

export interface LogRecord {
  logId: string;
  logName: string;
  opType: string;
  data: unknown;
  timestamp: number;
}
