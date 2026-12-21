import type { OrderStatus, PaymentMethod, PaymentStatus, PrismaClient } from "@prisma/client";
import { DEFAULT_SITE_SETTINGS, DEFAULT_STORE_SETTINGS, PRODUCT_SIZES } from "./constants";
import { hashPassword } from "./crypto";

function daysAgo(days: number, hoursOffset = 0): Date {
  return new Date(Date.now() - days * 86_400_000 - hoursOffset * 3_600_000);
}

function futureDateIso(daysFromNow: number): string {
  return new Date(Date.now() + daysFromNow * 86_400_000).toISOString().slice(0, 10);
}

const SEED_PRODUCTS = [
  {
    id: "alpine-olive-engineered",
    title: "Alpine Olive Engineered Cargo",
    category: "men" as const,
    color: "Olive Drab",
    price: 2899,
    specs: "8-Pocket Stretch Ripstop • 280 GSM",
    description:
      "Our flagship riding and travel cargo in weathered olive drab. Built with articulated knees, gusseted crotch, and secure YKK zip thigh pockets.",
    image:
      "https://images.unsplash.com/photo-1624378439575-d8705ad7ae80?auto=format&fit=crop&w=900&q=85",
    sizes: ["28", "30", "32", "34", "36"],
    stock: { "28": 12, "30": 12, "32": 12, "34": 12, "36": 12 },
    featured: true,
    published: true
  },
  {
    id: "basalt-charcoal-engineered",
    title: "Basalt Charcoal Engineered Cargo",
    category: "men" as const,
    color: "Charcoal Slate",
    price: 2899,
    specs: "8-Pocket Stretch Ripstop • 280 GSM",
    description:
      "Deep charcoal slate utility cargo engineered to pair effortlessly with a black tee on the highway or an oxford shirt at the office.",
    image:
      "https://images.unsplash.com/photo-1552902865-b72c031ac5ea?auto=format&fit=crop&w=900&q=85",
    sizes: ["28", "30", "32", "34"],
    stock: { "28": 12, "30": 12, "32": 12, "34": 12, "36": 0 },
    featured: true,
    published: true
  },
  {
    id: "sandstone-lightweight-cargo",
    title: "Sandstone Lightweight Trail Cargo",
    category: "women" as const,
    color: "Khaki Sand",
    price: 2599,
    specs: "6-Pocket Air-Weave Cotton • 210 GSM",
    description:
      "Warm desert sand lightweight cargo tailored for humid climates, airport transit, and warm-weather treks without sacrificing pocket utility.",
    image:
      "https://images.unsplash.com/photo-1473966968600-fa801b869a1a?auto=format&fit=crop&w=900&q=85",
    sizes: ["30", "32", "34", "36"],
    stock: { "28": 0, "30": 12, "32": 12, "34": 12, "36": 12 },
    featured: true,
    published: true
  },
  {
    id: "espresso-utility-trouser",
    title: "Roast Espresso Tapered Trouser",
    category: "accessories" as const,
    color: "Espresso Brown",
    price: 2499,
    specs: "Brushed Cavalry Twill • 260 GSM",
    description:
      "Clean-front everyday utility trouser in rich roasted coffee twill with concealed zip coin pocket and stretch waistband.",
    image:
      "https://images.unsplash.com/photo-1594633312681-425c7b97ccd1?auto=format&fit=crop&w=900&q=85",
    sizes: ["30", "32"],
    stock: { "28": 0, "30": 1, "32": 2, "34": 0, "36": 0 },
    featured: true,
    published: true
  },
  {
    id: "ladakh-khaki-engineered",
    title: "Ladakh Khaki Expedition Cargo",
    category: "men" as const,
    color: "Field Khaki",
    price: 3199,
    specs: "Reinforced Cordura-Blend • 300 GSM",
    description:
      "Heavy-duty high-altitude cargo with double-layered seat panels, D-ring carabiner loop, and water-repellent finish.",
    image:
      "https://images.unsplash.com/photo-1517438476312-10d79c077509?auto=format&fit=crop&w=900&q=85",
    sizes: ["28", "30", "32", "34", "36"],
    stock: { "28": 12, "30": 12, "32": 12, "34": 12, "36": 12 },
    featured: true,
    published: true
  },
  {
    id: "midnight-navy-lightweight",
    title: "Dolomite Navy Lightweight Cargo",
    category: "women" as const,
    color: "Midnight Navy",
    price: 2699,
    specs: "6-Pocket Enzyme Twill • 215 GSM",
    description:
      "Streamlined midnight navy cargo with flat-profile bellows pockets that sit flush against the leg for a tailored silhouette.",
    image:
      "https://images.unsplash.com/photo-1541099649105-f69ad21f3246?auto=format&fit=crop&w=900&q=85",
    sizes: ["28", "32"],
    stock: { "28": 1, "30": 0, "32": 1, "34": 0, "36": 0 },
    featured: false,
    published: true
  },
  {
    id: "limestone-everyday-trouser",
    title: "Limestone Commuter Chino Trouser",
    category: "accessories" as const,
    color: "Warm Stone",
    price: 2399,
    specs: "4-Way Stretch Cotton • 245 GSM",
    description:
      "Versatile warm stone commuter trouser featuring a hidden rear passport zip pocket and shirt-gripper inner waistband.",
    image:
      "https://images.unsplash.com/photo-1506629082955-511b1aa562c8?auto=format&fit=crop&w=900&q=85",
    sizes: ["28", "30", "32", "34", "36"],
    stock: { "28": 12, "30": 12, "32": 12, "34": 12, "36": 12 },
    featured: false,
    published: true
  },
  {
    id: "obsidian-moto-cargo",
    title: "Obsidian Black Moto Cargo",
    category: "men" as const,
    color: "Washed Black",
    price: 3299,
    specs: "8-Pocket Heavy Ripstop • 295 GSM",
    description:
      "Garment-dyed washed black moto cargo with pleated knee articulation and ankle cinch tabs.",
    image:
      "https://images.unsplash.com/photo-1542272604-787c3835535d?auto=format&fit=crop&w=900&q=85",
    sizes: ["28", "30", "32", "34", "36"],
    stock: { "28": 0, "30": 0, "32": 0, "34": 0, "36": 0 },
    featured: false,
    published: true
  }
];

const SEED_CUSTOMERS = [
  {
    id: "cust-rohan",
    name: "Rohan Kulkarni",
    email: "rohan.kulkarni@example.com",
    mobile: "9820112233",
    daysAgo: 44,
    address: {
      id: "addr-rohan-1",
      fullName: "Rohan Kulkarni",
      mobile: "9820112233",
      line1: "402 Sea Breeze Apartments, Carter Road",
      line2: "Bandra West",
      city: "Mumbai",
      state: "Maharashtra",
      pincode: "400050",
      isDefault: true
    }
  },
  {
    id: "cust-ananya",
    name: "Ananya Nair",
    email: "ananya.nair@example.com",
    mobile: "9845223344",
    daysAgo: 38,
    address: {
      id: "addr-ananya-1",
      fullName: "Ananya Nair",
      mobile: "9845223344",
      line1: "14 Indiranagar 12th Main",
      city: "Bengaluru",
      state: "Karnataka",
      pincode: "560038",
      isDefault: true
    }
  },
  {
    id: "cust-kabir",
    name: "Kabir Sharma",
    email: "kabir.sharma@example.com",
    mobile: "9811334455",
    daysAgo: 29,
    address: {
      id: "addr-kabir-1",
      fullName: "Kabir Sharma",
      mobile: "9811334455",
      line1: "C-48 Defence Colony",
      city: "New Delhi",
      state: "Delhi",
      pincode: "110024",
      isDefault: true
    }
  },
  {
    id: "cust-meera",
    name: "Meera Deshmukh",
    email: "meera.deshmukh@example.com",
    mobile: "9765445566",
    daysAgo: 19,
    address: {
      id: "addr-meera-1",
      fullName: "Meera Deshmukh",
      mobile: "9765445566",
      line1: "72 Lane 6, Koregaon Park",
      city: "Pune",
      state: "Maharashtra",
      pincode: "411001",
      isDefault: true
    }
  },
  {
    id: "cust-vikram",
    name: "Vikramaditya Rao",
    email: "vikram.rao@example.com",
    mobile: "9900556677",
    daysAgo: 12,
    address: {
      id: "addr-vikram-1",
      fullName: "Vikramaditya Rao",
      mobile: "9900556677",
      line1: "Plot 19, Jubilee Hills Road 36",
      city: "Hyderabad",
      state: "Telangana",
      pincode: "500033",
      isDefault: true
    }
  }
];

export async function seedDatabase(prisma: PrismaClient): Promise<void> {
  await prisma.storeSettings.upsert({
    where: { id: "default" },
    create: {
      id: "default",
      storeName: DEFAULT_STORE_SETTINGS.storeName,
      freeShippingThreshold: DEFAULT_STORE_SETTINGS.freeShippingThreshold,
      shippingFee: DEFAULT_STORE_SETTINGS.shippingFee,
      lowStockThreshold: DEFAULT_STORE_SETTINGS.lowStockThreshold,
      supportEmail: DEFAULT_STORE_SETTINGS.supportEmail,
      supportPhone: DEFAULT_STORE_SETTINGS.supportPhone,
      announcement: null,
      whatsappUrl: DEFAULT_STORE_SETTINGS.whatsappUrl
    },
    update: {}
  });

  await prisma.siteSettings.upsert({
    where: { id: "default" },
    create: {
      id: "default",
      heroVideoUrl: DEFAULT_SITE_SETTINGS.heroVideoUrl,
      heroVideoPosterUrl: DEFAULT_SITE_SETTINGS.heroVideoPosterUrl,
      heroVideoPosterPublicId: DEFAULT_SITE_SETTINGS.heroVideoPosterPublicId,
      heroVideoPublicId: DEFAULT_SITE_SETTINGS.heroVideoPublicId,
      heroDesktopMediaType: DEFAULT_SITE_SETTINGS.heroDesktopMediaType,
      heroDesktopVideoUrl: DEFAULT_SITE_SETTINGS.heroDesktopVideoUrl,
      heroDesktopVideoPublicId: DEFAULT_SITE_SETTINGS.heroDesktopVideoPublicId,
      heroDesktopImageUrl: DEFAULT_SITE_SETTINGS.heroDesktopImageUrl,
      heroDesktopImagePublicId: DEFAULT_SITE_SETTINGS.heroDesktopImagePublicId,
      heroDesktopPosterUrl: DEFAULT_SITE_SETTINGS.heroDesktopPosterUrl,
      heroDesktopPosterPublicId: DEFAULT_SITE_SETTINGS.heroDesktopPosterPublicId,
      heroDesktopFocus: DEFAULT_SITE_SETTINGS.heroDesktopFocus,
      heroMobileMediaType: DEFAULT_SITE_SETTINGS.heroMobileMediaType,
      heroMobileVideoUrl: DEFAULT_SITE_SETTINGS.heroMobileVideoUrl,
      heroMobileVideoPublicId: DEFAULT_SITE_SETTINGS.heroMobileVideoPublicId,
      heroMobileImageUrl: DEFAULT_SITE_SETTINGS.heroMobileImageUrl,
      heroMobileImagePublicId: DEFAULT_SITE_SETTINGS.heroMobileImagePublicId,
      heroMobilePosterUrl: DEFAULT_SITE_SETTINGS.heroMobilePosterUrl,
      heroMobilePosterPublicId: DEFAULT_SITE_SETTINGS.heroMobilePosterPublicId,
      heroMobileFocus: DEFAULT_SITE_SETTINGS.heroMobileFocus,
      heroMobileUseDesktop: DEFAULT_SITE_SETTINGS.heroMobileUseDesktop,
      heroOverlayStrength: DEFAULT_SITE_SETTINGS.heroOverlayStrength,
      heroHeadline: DEFAULT_SITE_SETTINGS.heroHeadline,
      heroButtonText: DEFAULT_SITE_SETTINGS.heroButtonText,
      heroButtonLink: DEFAULT_SITE_SETTINGS.heroButtonLink,
      updatedBy: null
    },
    update: {}
  });

  for (const p of SEED_PRODUCTS) {
    const existing = await prisma.product.findUnique({ where: { id: p.id } });
    if (!existing) {
      await prisma.product.create({
        data: {
          id: p.id,
          slug: p.id,
          title: p.title,
          category: p.category,
          color: p.color,
          price: p.price,
          specs: p.specs,
          description: p.description,
          image: p.image,
          gallery: [],
          sizes: p.sizes,
          featured: p.featured,
          published: p.published,
          createdAt: daysAgo(60),
          stockEntries: {
            create: PRODUCT_SIZES.map((size) => ({
              size,
              qty: (p.stock as Record<string, number>)[size] ?? 0
            }))
          }
        }
      });
    }
  }

  const [adminHash, customerHash] = await Promise.all([
    hashPassword("Admin@123"),
    hashPassword("Customer@123")
  ]);

  await prisma.user.upsert({
    where: { id: "admin-1" },
    create: {
      id: "admin-1",
      name: "Morris Miller Admin",
      email: "admin@morrisandmiller.com",
      mobile: "9820000001",
      passwordHash: adminHash,
      role: "admin",
      blocked: false,
      createdAt: daysAgo(90)
    },
    update: {}
  });

  for (const cust of SEED_CUSTOMERS) {
    const exists = await prisma.user.findUnique({ where: { id: cust.id } });
    if (!exists) {
      await prisma.user.create({
        data: {
          id: cust.id,
          name: cust.name,
          email: cust.email,
          mobile: cust.mobile,
          passwordHash: customerHash,
          role: "customer",
          blocked: false,
          createdAt: daysAgo(cust.daysAgo),
          addresses: {
            create: cust.address
          }
        }
      });
    }
  }

  await prisma.coupon.upsert({
    where: { code: "WELCOME10" },
    create: {
      code: "WELCOME10",
      type: "percent",
      value: 10,
      minSubtotal: 1999,
      active: true,
      usedCount: 4
    },
    update: {}
  });

  await prisma.coupon.upsert({
    where: { code: "RIDE500" },
    create: {
      code: "RIDE500",
      type: "flat",
      value: 500,
      minSubtotal: 3999,
      active: true,
      usedCount: 2
    },
    update: {}
  });

  const existingOrdersCount = await prisma.order.count();
  if (existingOrdersCount === 0) {
    const productById = new Map(SEED_PRODUCTS.map((p) => [p.id, p]));
    const custById = new Map(SEED_CUSTOMERS.map((c) => [c.id, c]));

    const mkItem = (productId: string, size: string, qty: number) => {
      const prod = productById.get(productId)!;
      return {
        productId: prod.id,
        title: prod.title,
        image: prod.image,
        size,
        qty,
        price: prod.price
      };
    };

    const specs: Array<{
      num: number;
      userId: string;
      items: ReturnType<typeof mkItem>[];
      couponCode?: string;
      discount?: number;
      paymentMethod: PaymentMethod;
      paymentStatus: PaymentStatus;
      status: OrderStatus;
      daysAgo: number;
      hoursOffset?: number;
      courier?: string;
      trackingNumber?: string;
      expectedDelivery?: string;
      note?: string;
    }> = [
      {
        num: 1,
        userId: "cust-rohan",
        items: [mkItem("alpine-olive-engineered", "32", 1)],
        paymentMethod: "UPI",
        paymentStatus: "paid",
        status: "delivered",
        daysAgo: 42,
        courier: "Blue Dart",
        trackingNumber: "BD88920114",
        expectedDelivery: daysAgo(38).toISOString().slice(0, 10)
      },
      {
        num: 2,
        userId: "cust-ananya",
        items: [mkItem("sandstone-lightweight-cargo", "30", 1)],
        paymentMethod: "CARD",
        paymentStatus: "paid",
        status: "delivered",
        daysAgo: 35,
        courier: "Delhivery",
        trackingNumber: "DL44291033",
        expectedDelivery: daysAgo(31).toISOString().slice(0, 10)
      },
      {
        num: 3,
        userId: "cust-kabir",
        items: [
          mkItem("ladakh-khaki-engineered", "34", 1),
          mkItem("basalt-charcoal-engineered", "32", 1)
        ],
        couponCode: "RIDE500",
        discount: 500,
        paymentMethod: "UPI",
        paymentStatus: "refunded",
        status: "returned",
        daysAgo: 31,
        courier: "Blue Dart",
        trackingNumber: "BD88940221",
        note: "Returned due to waist fit; size 34 exchanged."
      },
      {
        num: 4,
        userId: "cust-meera",
        items: [mkItem("limestone-everyday-trouser", "30", 1)],
        paymentMethod: "COD",
        paymentStatus: "pending",
        status: "cancelled",
        daysAgo: 26,
        note: "Customer requested cancellation prior to dispatch."
      },
      {
        num: 5,
        userId: "cust-rohan",
        items: [mkItem("ladakh-khaki-engineered", "32", 1)],
        couponCode: "WELCOME10",
        discount: 320,
        paymentMethod: "CARD",
        paymentStatus: "paid",
        status: "delivered",
        daysAgo: 21,
        courier: "Delhivery",
        trackingNumber: "DL44318890"
      },
      {
        num: 6,
        userId: "cust-vikram",
        items: [mkItem("basalt-charcoal-engineered", "34", 2)],
        couponCode: "RIDE500",
        discount: 500,
        paymentMethod: "UPI",
        paymentStatus: "paid",
        status: "delivered",
        daysAgo: 15,
        courier: "Blue Dart",
        trackingNumber: "BD88977109"
      },
      {
        num: 7,
        userId: "cust-ananya",
        items: [mkItem("midnight-navy-lightweight", "28", 1)],
        paymentMethod: "UPI",
        paymentStatus: "paid",
        status: "return_requested",
        daysAgo: 9,
        courier: "DTDC",
        trackingNumber: "DT77120455",
        note: "Prefer waist 30 exchange."
      },
      {
        num: 8,
        userId: "cust-kabir",
        items: [mkItem("espresso-utility-trouser", "32", 1)],
        paymentMethod: "COD",
        paymentStatus: "paid",
        status: "delivered",
        daysAgo: 4,
        courier: "Delhivery",
        trackingNumber: "DL44500119"
      },
      {
        num: 9,
        userId: "cust-meera",
        items: [
          mkItem("sandstone-lightweight-cargo", "32", 1),
          mkItem("limestone-everyday-trouser", "30", 1)
        ],
        couponCode: "WELCOME10",
        discount: 500,
        paymentMethod: "CARD",
        paymentStatus: "paid",
        status: "out_for_delivery",
        daysAgo: 3,
        courier: "Blue Dart",
        trackingNumber: "BD89011245",
        expectedDelivery: futureDateIso(0)
      },
      {
        num: 10,
        userId: "cust-vikram",
        items: [mkItem("alpine-olive-engineered", "34", 1)],
        paymentMethod: "UPI",
        paymentStatus: "paid",
        status: "shipped",
        daysAgo: 2,
        courier: "Delhivery",
        trackingNumber: "DL44599210",
        expectedDelivery: futureDateIso(2)
      },
      {
        num: 11,
        userId: "cust-rohan",
        items: [mkItem("basalt-charcoal-engineered", "32", 1)],
        paymentMethod: "UPI",
        paymentStatus: "paid",
        status: "packed",
        daysAgo: 2,
        hoursOffset: 3
      },
      {
        num: 12,
        userId: "cust-ananya",
        items: [mkItem("ladakh-khaki-engineered", "32", 1)],
        paymentMethod: "COD",
        paymentStatus: "pending",
        status: "placed",
        daysAgo: 1,
        hoursOffset: 10
      },
      {
        num: 13,
        userId: "cust-kabir",
        items: [mkItem("sandstone-lightweight-cargo", "34", 1)],
        paymentMethod: "UPI",
        paymentStatus: "paid",
        status: "confirmed",
        daysAgo: 0,
        hoursOffset: 6
      },
      {
        num: 14,
        userId: "cust-meera",
        items: [mkItem("alpine-olive-engineered", "30", 1)],
        paymentMethod: "CARD",
        paymentStatus: "paid",
        status: "placed",
        daysAgo: 0,
        hoursOffset: 2
      }
    ];

    const flow: OrderStatus[] = [
      "placed",
      "confirmed",
      "packed",
      "shipped",
      "out_for_delivery",
      "delivered"
    ];

    for (const spec of specs) {
      const cust = custById.get(spec.userId)!;
      const subtotal = spec.items.reduce((s, i) => s + i.price * i.qty, 0);
      const discount = spec.discount ?? 0;
      const shipping =
        subtotal >= DEFAULT_STORE_SETTINGS.freeShippingThreshold
          ? 0
          : DEFAULT_STORE_SETTINGS.shippingFee;
      const total = Math.max(0, subtotal - discount + shipping);
      const createdAt = daysAgo(spec.daysAgo, spec.hoursOffset ?? 0);

      const timeline: Array<{
        status: OrderStatus;
        at: Date;
        note?: string;
        by: "admin" | "customer";
      }> = [{ status: "placed", at: createdAt, note: "Order placed", by: "customer" }];

      const addStep = (
        status: OrderStatus,
        hrsAfter: number,
        note?: string,
        by: "admin" | "customer" = "admin"
      ) => {
        timeline.push({
          status,
          at: new Date(createdAt.getTime() + hrsAfter * 3_600_000),
          note,
          by
        });
      };

      if (spec.status === "cancelled") {
        addStep("cancelled", 2, spec.note, "customer");
      } else if (spec.status === "return_requested" || spec.status === "returned") {
        flow.slice(1).forEach((st, i) => addStep(st, (i + 1) * 14));
        addStep("return_requested", 96, spec.note, "customer");
        if (spec.status === "returned") {
          addStep("returned", 132, "Return received and inspected", "admin");
        }
      } else {
        const targetIdx = flow.indexOf(spec.status);
        for (let i = 1; i <= targetIdx; i++) {
          addStep(flow[i], i * 10);
        }
      }

      const orderId = `MC-2026-${String(spec.num).padStart(5, "0")}`;
      await prisma.order.create({
        data: {
          id: orderId,
          userId: cust.id,
          customerName: cust.name,
          customerEmail: cust.email,
          customerMobile: cust.mobile,
          subtotal,
          discount,
          shipping,
          total,
          couponCode: spec.couponCode ?? null,
          addressSnapshot: cust.address,
          paymentMethod: spec.paymentMethod,
          paymentStatus: spec.paymentStatus,
          status: spec.status,
          courier: spec.courier ?? null,
          trackingNumber: spec.trackingNumber ?? null,
          expectedDelivery: spec.expectedDelivery ?? null,
          createdAt,
          items: {
            create: spec.items
          },
          timeline: {
            create: timeline.map((t) => ({
              status: t.status,
              at: t.at,
              note: t.note ?? null,
              by: t.by
            }))
          }
        }
      });
    }

    await prisma.$executeRaw`SELECT setval('order_seq', 14, true)`;
  }

  const activityCount = await prisma.activityLog.count();
  if (activityCount === 0) {
    await prisma.activityLog.createMany({
      data: [
        {
          id: "act-seed-1",
          at: daysAgo(1, 2),
          adminId: "admin-1",
          adminName: "Morris Miller Admin",
          action: "Updated order status to shipped",
          entity: "order",
          entityId: "MC-2026-00010",
          detail: "Delhivery • DL44599210"
        },
        {
          id: "act-seed-2",
          at: daysAgo(2, 4),
          adminId: "admin-1",
          adminName: "Morris Miller Admin",
          action: "Updated inventory stock",
          entity: "product",
          entityId: "espresso-utility-trouser",
          detail: "Low stock alert noted (3 left)"
        }
      ]
    });
  }
}

export async function ensureInitialSeed(prisma: PrismaClient): Promise<boolean> {
  const userCount = await prisma.user.count();
  const productCount = await prisma.product.count();
  if (userCount > 0 || productCount > 0) {
    return false;
  }
  await seedDatabase(prisma);
  return true;
}

