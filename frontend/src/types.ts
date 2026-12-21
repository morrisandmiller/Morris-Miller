export type WaistSize = "28" | "30" | "32" | "34" | "36" | "38" | "40" | "42" | "44";
export type ProductSize = WaistSize | "S" | "M" | "L" | "XL";
export type ProductCategory = "men" | "women" | "accessories";

export type StockStatus = "in_stock" | "low_stock" | "sold_out";

export type Role = "customer" | "admin" | "staff";
export type AdminSection = "products" | "orders" | "customers" | "reviews" | "events" | "coupons" | "inventory" | "traffic" | "support" | "activity" | "settings" | "employees";

export interface Address {
  id: string;
  fullName: string;
  mobile: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pincode: string;
  isDefault: boolean;
}

export interface User {
  id: string;
  name: string;
  email: string;
  mobile: string;
  passwordHash?: string;
  role: Role;
  permissions: AdminSection[];
  mustChangePassword: boolean;
  blocked: boolean;
  createdAt: string;
  addresses: Address[];
}

export interface AuthSession {
  id: string;
  name: string;
  email: string;
  mobile: string;
  role: Role;
  permissions: AdminSection[];
  mustChangePassword: boolean;
}

export interface StaffAccount {
  id: string;
  name: string;
  email: string;
  mobile: string;
  permissions: AdminSection[];
  blocked: boolean;
  createdAt: string;
}

export interface Product {
  id: string;
  slug: string;
  title: string;
  category: ProductCategory;
  color: string;
  price: number;
  compareAtPrice?: number;
  saleEvent?: {
    title: string;
    discountPercent: number;
    endsAt: string;
  };
  shippingCost?: number;
  specs: string;
  description: string;
  image: string;
  gallery?: string[];
  sizes: ProductSize[];
  stock: Record<ProductSize, number>;
  featured: boolean;
  published: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SaleEvent {
  id: string;
  title: string;
  posterUrl: string | null;
  discountPercent: number;
  productIds: string[];
  startAt: string;
  endAt: string;
  createdAt: string;
  updatedAt: string;
}

export type OrderStatus =
  | "placed"
  | "confirmed"
  | "packed"
  | "shipped"
  | "out_for_delivery"
  | "delivered"
  | "cancelled"
  | "return_requested"
  | "returned";

export interface OrderItem {
  productId: string;
  title: string;
  image: string;
  size: string;
  qty: number;
  price: number;
}

export interface OrderTimelineEntry {
  status: OrderStatus;
  at: string;
  note?: string;
  by: "system" | "admin" | "customer";
}

export interface Order {
  id: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerMobile: string;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
  couponCode?: string;
  address: Address;
  paymentMethod: "COD" | "UPI" | "CARD";
  paymentStatus: "pending" | "paid" | "refunded";
  razorpayPaymentId?: string;
  status: OrderStatus;
  courier?: string;
  trackingNumber?: string;
  expectedDelivery?: string;
  timeline: OrderTimelineEntry[];
  adminNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Coupon {
  code: string;
  type: "percent" | "flat";
  value: number;
  minSubtotal: number;
  active: boolean;
  expiresAt?: string;
  usedCount: number;
}

export interface Settings {
  storeName: string;
  freeShippingThreshold: number;
  shippingFee: number;
  lowStockThreshold: number;
  supportEmail: string;
  supportPhone: string;
  announcement?: string;
  whatsappUrl?: string;
  instagramUrl?: string;
  facebookUrl?: string;
  twitterUrl?: string;
}

export type HeroMediaType = "video" | "image";
export type HeroFocus = "left" | "center" | "right";
export type HeroResetScope = "all" | "desktop" | "mobile";

export interface SiteSettings {
  // Legacy fallback fields
  hero_video_url: string;
  hero_video_poster_url: string | null;
  // Desktop / PC
  hero_desktop_media_type: HeroMediaType;
  hero_desktop_video_url: string;
  hero_desktop_image_url: string | null;
  hero_desktop_poster_url: string | null;
  hero_desktop_focus: HeroFocus;
  // Mobile / Phone
  hero_mobile_use_desktop: boolean;
  hero_mobile_media_type: HeroMediaType;
  hero_mobile_video_url: string | null;
  hero_mobile_image_url: string | null;
  hero_mobile_poster_url: string | null;
  hero_mobile_focus: HeroFocus;
  // Overlay, copy & timestamp
  hero_overlay_strength: number;
  hero_headline: string;
  hero_button_text: string;
  hero_button_link: string;
  updated_at: string;
}

export interface AdminSiteSettings extends SiteSettings {
  hero_video_public_id: string | null;
  hero_video_poster_public_id: string | null;
  hero_desktop_video_public_id: string | null;
  hero_desktop_image_public_id: string | null;
  hero_desktop_poster_public_id: string | null;
  hero_mobile_video_public_id: string | null;
  hero_mobile_image_public_id: string | null;
  hero_mobile_poster_public_id: string | null;
  updated_by: string | null;
  storage_mode: "r2" | "s3" | "local";
  default_video_url: string;
  default_desktop_image_url: string;
}

export interface ActivityLog {
  id: string;
  at: string;
  adminId: string;
  adminName: string;
  action: string;
  entity: "product" | "order" | "user" | "coupon" | "settings" | "review" | "staff";
  entityId?: string;
  detail?: string;
}

export interface LiveStats {
  totalVisits: number;
  uniqueVisitors: number;
  memberVisits: number;
  activeNow: number;
  registeredMembers: number;
  totalOrders: number;
  totalReviews: number;
  averageRating: number;
  updatedAt: string;
}

export interface SupportMessage {
  id: string;
  sender: "customer" | "admin";
  senderName: string;
  text: string;
  createdAt: string;
}

export interface SupportConversation {
  id: string;
  customerName: string;
  customerEmail: string;
  status: string;
  unreadByAdmin: number;
  unreadByCustomer: number;
  createdAt: string;
  updatedAt: string;
  messages: SupportMessage[];
  guestToken?: string;
}

export interface Review {
  id: string;
  productId?: string;
  productTitle?: string;
  userId?: string;
  authorName: string;
  location: string;
  rating: number;
  title: string;
  comment: string;
  verified: boolean;
  published: boolean;
  createdAt: string;
}

export interface ReviewsResponse {
  reviews: Review[];
  summary: {
    totalReviews: number;
    averageRating: number;
  };
}

export interface ProductReviewRanking {
  productId: string;
  reviewCount: number;
  averageRating: number;
}

export interface AdminActor {
  id: string;
  name: string;
}

export interface StaffAccount {
  id: string;
  name: string;
  email: string;
  mobile: string;
  permissions: AdminSection[];
  blocked: boolean;
  createdAt: string;
}

export interface StoreDatabaseSnapshot {
  version: 1;
  exportedAt: string;
  products: Product[];
  users: User[];
  orders: Order[];
  orderCounter: number;
  coupons: Coupon[];
  settings: Settings;
  activity: ActivityLog[];
}
