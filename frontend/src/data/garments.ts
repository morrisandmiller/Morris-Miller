export type CategorySlug = "men" | "women" | "accessories";
export type GarmentCategory = CategorySlug;
export type WaistSize = "28" | "30" | "32" | "34" | "36";
import type { ProductSize } from "../types";

export type StockStatus = "in_stock" | "low_stock" | "sold_out";

export interface Garment {
  id: string;
  title: string;
  category: GarmentCategory;
  color: string;
  price: number;
  specs: string;
  status: StockStatus;
  stockLabel: string;
  sizes: Record<WaistSize, boolean>;
  image: string;
  description: string;
}

export interface CategoryMeta {
  slug: CategorySlug;
  category: GarmentCategory;
  path: `/${CategorySlug}`;
  label: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  pageTitle: string;
}

export const CATEGORY_SLUG_MAP: Record<CategorySlug, GarmentCategory> = {
  men: "men",
  women: "women",
  accessories: "accessories"
};

export const CATEGORY_META: Record<CategorySlug, CategoryMeta> = {
  men: {
    slug: "men",
    category: "men",
    path: "/men",
    label: "Men",
    eyebrow: "MENS",
    title: "Mens Engineered Cargos",
    subtitle: "8-pocket stretch ripstop built for rides and treks",
    pageTitle: "Mens — MORRIS MILLER"
  },
  women: {
    slug: "women",
    category: "women",
    path: "/women",
    label: "Women",
    eyebrow: "WOMEN",
    title: "Women Lightweight Cargos",
    subtitle: "Air-weave cotton cut for humid climates and long travel days",
    pageTitle: "Women — MORRIS MILLER"
  },
  accessories: {
    slug: "accessories",
    category: "accessories",
    path: "/accessories",
    label: "Accessories",
    eyebrow: "ACCESSORIES",
    title: "Accessories & Utility Trousers",
    subtitle: "Everyday utility trousers and finishing pieces",
    pageTitle: "Accessories — MORRIS MILLER"
  }
};

export const CATEGORY_LINKS: CategoryMeta[] = [
  CATEGORY_META.men,
  CATEGORY_META.women,
  CATEGORY_META.accessories
];

export const GARMENTS: Garment[] = [
  {
    id: "alpine-olive-engineered",
    title: "Alpine Olive Engineered Cargo",
    category: "men",
    color: "Olive Drab",
    price: 2899,
    specs: "8-Pocket Stretch Ripstop • 280 GSM",
    status: "in_stock",
    stockLabel: "IN STOCK",
    sizes: { "28": true, "30": true, "32": true, "34": true, "36": true },
    image: "https://images.unsplash.com/photo-1624378439575-d8705ad7ae80?auto=format&fit=crop&w=900&q=85",
    description: "Our flagship riding and travel cargo in weathered olive drab. Built with articulated knees, gusseted crotch, and secure YKK zip thigh pockets."
  },
  {
    id: "basalt-charcoal-engineered",
    title: "Basalt Charcoal Engineered Cargo",
    category: "men",
    color: "Charcoal Slate",
    price: 2899,
    specs: "8-Pocket Stretch Ripstop • 280 GSM",
    status: "in_stock",
    stockLabel: "IN STOCK",
    sizes: { "28": true, "30": true, "32": true, "34": true, "36": false },
    image: "https://images.unsplash.com/photo-1552902865-b72c031ac5ea?auto=format&fit=crop&w=900&q=85",
    description: "Deep charcoal slate utility cargo engineered to pair effortlessly with a black tee on the highway or an oxford shirt at the office."
  },
  {
    id: "sandstone-lightweight-cargo",
    title: "Sandstone Lightweight Trail Cargo",
    category: "women",
    color: "Khaki Sand",
    price: 2599,
    specs: "6-Pocket Air-Weave Cotton • 210 GSM",
    status: "in_stock",
    stockLabel: "IN STOCK",
    sizes: { "28": false, "30": true, "32": true, "34": true, "36": true },
    image: "https://images.unsplash.com/photo-1473966968600-fa801b869a1a?auto=format&fit=crop&w=900&q=85",
    description: "Warm desert sand lightweight cargo tailored for humid climates, airport transit, and warm-weather treks without sacrificing pocket utility."
  },
  {
    id: "espresso-utility-trouser",
    title: "Roast Espresso Tapered Trouser",
    category: "accessories",
    color: "Espresso Brown",
    price: 2499,
    specs: "Brushed Cavalry Twill • 260 GSM",
    status: "low_stock",
    stockLabel: "LOW STOCK (3 LEFT)",
    sizes: { "28": false, "30": true, "32": true, "34": false, "36": false },
    image: "https://images.unsplash.com/photo-1594633312681-425c7b97ccd1?auto=format&fit=crop&w=900&q=85",
    description: "Clean-front everyday utility trouser in rich roasted coffee twill with concealed zip coin pocket and stretch waistband."
  },
  {
    id: "ladakh-khaki-engineered",
    title: "Ladakh Khaki Expedition Cargo",
    category: "men",
    color: "Field Khaki",
    price: 3199,
    specs: "Reinforced Cordura-Blend • 300 GSM",
    status: "in_stock",
    stockLabel: "IN STOCK",
    sizes: { "28": true, "30": true, "32": true, "34": true, "36": true },
    image: "https://images.unsplash.com/photo-1517438476312-10d79c077509?auto=format&fit=crop&w=900&q=85",
    description: "Heavy-duty high-altitude cargo with double-layered seat panels, D-ring carabiner loop, and water-repellent finish."
  },
  {
    id: "midnight-navy-lightweight",
    title: "Dolomite Navy Lightweight Cargo",
    category: "women",
    color: "Midnight Navy",
    price: 2699,
    specs: "6-Pocket Enzyme Twill • 215 GSM",
    status: "low_stock",
    stockLabel: "LOW STOCK (2 LEFT)",
    sizes: { "28": true, "30": false, "32": true, "34": false, "36": false },
    image: "https://images.unsplash.com/photo-1541099649105-f69ad21f3246?auto=format&fit=crop&w=900&q=85",
    description: "Streamlined midnight navy cargo with flat-profile bellows pockets that sit flush against the leg for a tailored silhouette."
  },
  {
    id: "limestone-everyday-trouser",
    title: "Limestone Commuter Chino Trouser",
    category: "accessories",
    color: "Warm Stone",
    price: 2399,
    specs: "4-Way Stretch Cotton • 245 GSM",
    status: "in_stock",
    stockLabel: "IN STOCK",
    sizes: { "28": true, "30": true, "32": true, "34": true, "36": true },
    image: "https://images.unsplash.com/photo-1506629082955-511b1aa562c8?auto=format&fit=crop&w=900&q=85",
    description: "Versatile warm stone commuter trouser featuring a hidden rear passport zip pocket and shirt-gripper inner waistband."
  },
  {
    id: "obsidian-moto-cargo",
    title: "Obsidian Black Moto Cargo",
    category: "men",
    color: "Washed Black",
    price: 3299,
    specs: "8-Pocket Heavy Ripstop • 295 GSM",
    status: "sold_out",
    stockLabel: "SOLD OUT",
    sizes: { "28": false, "30": false, "32": false, "34": false, "36": false },
    image: "https://images.unsplash.com/photo-1542272604-787c3835535d?auto=format&fit=crop&w=900&q=85",
    description: "Garment-dyed washed black moto cargo with pleated knee articulation and ankle cinch tabs."
  }
];

export const ALL_WAIST_SIZES: WaistSize[] = ["28", "30", "32", "34", "36"];
export const ALL_PRODUCT_SIZES: ProductSize[] = ["28", "30", "32", "34", "36", "38", "40", "42", "44"];
