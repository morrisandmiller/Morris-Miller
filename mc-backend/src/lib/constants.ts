export const WAIST_SIZES = ["28", "30", "32", "34", "36", "38", "40", "42", "44"] as const;
export const ALPHA_SIZES = ["S", "M", "L", "XL"] as const;
export const PRODUCT_SIZES = [...WAIST_SIZES, ...ALPHA_SIZES] as const;

export type ProductSize = (typeof PRODUCT_SIZES)[number];

export const DEFAULT_STORE_SETTINGS = {
  storeName: "MORRIS MILLER",
  freeShippingThreshold: 1999,
  shippingFee: 99,
  lowStockThreshold: 5,
  supportEmail: "support@martincortis.com",
  supportPhone: "+91 6202477456",
  announcement: undefined as string | undefined,
  whatsappUrl: "https://wa.me/916202477456",
  instagramUrl: undefined as string | undefined,
  facebookUrl: undefined as string | undefined,
  twitterUrl: undefined as string | undefined
};

export const DEFAULT_SITE_SETTINGS = {
  heroVideoUrl: "/assets/hero-loop.mp4",
  heroVideoPosterUrl: null as string | null,
  heroVideoPosterPublicId: null as string | null,
  heroVideoPublicId: null as string | null,
  heroHeadline: "Tailored with\nprecision.",
  heroButtonText: "Shop Now",
  heroButtonLink: "/men"
};

export const REFRESH_COOKIE_NAME = "mc_refresh_token";
