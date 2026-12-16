import { sqliteTable, text, integer, real, index } from 'drizzle-orm/sqlite-core';

// 1. ADMINISTRATIVE LOCATIONS (3-LEVEL: PROVINCE -> DISTRICT -> WARD)
export const provinces = sqliteTable('provinces', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
});

export const districts = sqliteTable(
  'districts',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    provinceId: integer('province_id')
      .notNull()
      .references(() => provinces.id, { onDelete: 'cascade' }),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
  },
  (table) => [index('idx_districts_province_id').on(table.provinceId)]
);

export const wards = sqliteTable(
  'wards',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    districtId: integer('district_id')
      .notNull()
      .references(() => districts.id, { onDelete: 'cascade' }),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    latitude: real('latitude').default(21.1408),
    longitude: real('longitude').default(105.8475),
  },
  (table) => [index('idx_wards_district_id').on(table.districtId)]
);

// 2. USERS & AUTH (V2: DRIVER, STAFF, LOYALTY POINTS & DAILY CHECK-IN)
export const users = sqliteTable(
  'users',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    email: text('email').notNull().unique(),
    passwordHash: text('password_hash'),
    fullName: text('full_name').notNull(),
    phone: text('phone'),
    avatarUrl: text('avatar_url'),
    role: text('role', { enum: ['USER', 'VENDOR', 'ADMIN', 'DRIVER', 'STAFF', 'SUB_ADMIN'] })
      .notNull()
      .default('USER'),
    provinceId: integer('province_id').references(() => provinces.id),
    districtId: integer('district_id').references(() => districts.id),
    wardId: integer('ward_id').references(() => wards.id),
    addressDetail: text('address_detail'),
    gender: text('gender').default('OTHER'),
    birthday: text('birthday').default(''),
    latitude: real('latitude'),
    longitude: real('longitude'),
    authProvider: text('auth_provider', { enum: ['LOCAL', 'GOOGLE', 'FACEBOOK'] })
      .notNull()
      .default('LOCAL'),
    googleId: text('google_id').unique(),
    facebookId: text('facebook_id').unique(),
    emailVerified: integer('email_verified').notNull().default(0),
    loyaltyPoints: integer('loyalty_points').notNull().default(0),
    checkinStreak: integer('checkin_streak').notNull().default(0),
    lastCheckinAt: integer('last_checkin_at'),
    driverStatus: text('driver_status', { enum: ['NONE', 'PENDING', 'APPROVED'] })
      .notNull()
      .default('NONE'),
    isActive: integer('is_active').notNull().default(1),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [
    index('idx_users_role').on(table.role),
    index('idx_users_ward_id').on(table.wardId),
  ]
);

// 3. SUBSCRIPTION PLANS (V2: broadcast_credits)
export const subscriptionPlans = sqliteTable('subscription_plans', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  priceMonthly: integer('price_monthly').notNull().default(0),
  maxProducts: integer('max_products').notNull().default(10),
  boostCreditsIncluded: integer('boost_credits_included').notNull().default(0),
  broadcastCreditsIncluded: integer('broadcast_credits_included').notNull().default(0),
  tierLevel: integer('tier_level').notNull().default(0),
  autoPinTop: integer('auto_pin_top').notNull().default(0),
  includesHomeBanner: integer('includes_home_banner').notNull().default(0),
  freeFlashSale: integer('free_flash_sale').notNull().default(0),
  badgeText: text('badge_text'),
  isActive: integer('is_active').notNull().default(1),
  createdAt: integer('created_at').notNull(),
});

// 4. SHOPS (V2: broadcast_credits, wallet_balance)
export const shops = sqliteTable(
  'shops',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    ownerId: integer('owner_id')
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    description: text('description').default(''),
    phone: text('phone').notNull(),
    logoUrl: text('logo_url'),
    coverUrl: text('cover_url'),
    provinceId: integer('province_id')
      .notNull()
      .references(() => provinces.id),
    districtId: integer('district_id')
      .notNull()
      .references(() => districts.id),
    wardId: integer('ward_id')
      .notNull()
      .references(() => wards.id),
    addressDetail: text('address_detail').notNull(),
    planId: integer('plan_id')
      .notNull()
      .references(() => subscriptionPlans.id),
    planExpiresAt: integer('plan_expires_at'),
    maxProducts: integer('max_products').notNull().default(10),
    boostCredits: integer('boost_credits').notNull().default(0),
    broadcastCredits: integer('broadcast_credits').notNull().default(0),
    walletBalance: integer('wallet_balance').notNull().default(500000),
    packageTier: integer('package_tier').notNull().default(0),
    isPinned: integer('is_pinned').notNull().default(0),
    badgeText: text('badge_text'),
    shippingFeeWard: integer('shipping_fee_ward').notNull().default(10000),
    shippingFeeDistrict: integer('shipping_fee_district').notNull().default(20000),
    responseRate: integer('response_rate').notNull().default(98),
    ratingAvg: real('rating_avg').notNull().default(5.0),
    kycStatus: text('kyc_status', { enum: ['PENDING', 'APPROVED', 'REJECTED', 'LOCKED'] })
      .notNull()
      .default('APPROVED'),
    bankId: text('bank_id').default('MB'),
    bankAccount: text('bank_account').default(''),
    bankAccountName: text('bank_account_name').default(''),
    partnerId: integer('partner_id'),
    qrScansCount: integer('qr_scans_count').notNull().default(0),
    qrOrdersCount: integer('qr_orders_count').notNull().default(0),
    legalAcceptedAt: integer('legal_accepted_at'),
    latitude: real('latitude').default(21.1408),
    longitude: real('longitude').default(105.8475),
    fullAddress: text('full_address').default(''),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [
    index('idx_shops_ward_id').on(table.wardId),
    index('idx_shops_district_id').on(table.districtId),
    index('idx_shops_kyc_status').on(table.kycStatus),
    index('idx_shops_lat_lng').on(table.latitude, table.longitude),
  ]
);

// 5. PLAN & AD TRANSACTIONS (V2: BROADCAST_PACK, WALLET_TOPUP, PAID status)
export const planTransactions = sqliteTable(
  'plan_transactions',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    shopId: integer('shop_id').references(() => shops.id, { onDelete: 'cascade' }),
    serviceId: integer('service_id'),
    txType: text('tx_type', {
      enum: [
        'SUBSCRIPTION',
        'BOOST_PACK',
        'BANNER_AD',
        'BROADCAST_PACK',
        'WALLET_TOPUP',
        'SERVICE_PRO',
      ],
    }).notNull(),
    planId: integer('plan_id').references(() => subscriptionPlans.id),
    boostQuantity: integer('boost_quantity').notNull().default(0),
    broadcastQuantity: integer('broadcast_quantity').notNull().default(0),
    durationDays: integer('duration_days').notNull().default(30),
    amount: integer('amount').notNull(),
    transferContent: text('transfer_content').notNull(),
    receiptImageUrl: text('receipt_image_url'),
    status: text('status', { enum: ['PENDING', 'APPROVED', 'PAID', 'REJECTED'] })
      .notNull()
      .default('PENDING'),
    adminNote: text('admin_note'),
    createdAt: integer('created_at').notNull(),
    approvedAt: integer('approved_at'),
  },
  (table) => [
    index('idx_plan_tx_shop_id').on(table.shopId),
    index('idx_plan_tx_status').on(table.status),
  ]
);

// 6. BANNERS
export const banners = sqliteTable(
  'banners',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    shopId: integer('shop_id').references(() => shops.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    subtitle: text('subtitle'),
    imageUrl: text('image_url').notNull(),
    linkUrl: text('link_url').default('/'),
    provinceId: integer('province_id').references(() => provinces.id),
    districtId: integer('district_id').references(() => districts.id),
    wardId: integer('ward_id').references(() => wards.id),
    status: text('status', { enum: ['PENDING', 'ACTIVE', 'EXPIRED', 'REJECTED'] })
      .notNull()
      .default('ACTIVE'),
    sortOrder: integer('sort_order').notNull().default(0),
    startsAt: integer('starts_at'),
    endsAt: integer('ends_at'),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [
    index('idx_banners_district_id').on(table.districtId),
    index('idx_banners_ward_id').on(table.wardId),
    index('idx_banners_status').on(table.status),
  ]
);

// 7. CATEGORIES
export const categories = sqliteTable('categories', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  icon: text('icon').notNull().default('ShoppingBag'),
  imageUrl: text('image_url'),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: integer('is_active').notNull().default(1),
});

// 8. PRODUCTS (V2: barcode, group_buy_min_qty, group_buy_price)
export const products = sqliteTable(
  'products',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    shopId: integer('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    categoryId: integer('category_id')
      .notNull()
      .references(() => categories.id),
    provinceId: integer('province_id')
      .notNull()
      .references(() => provinces.id),
    districtId: integer('district_id')
      .notNull()
      .references(() => districts.id),
    wardId: integer('ward_id')
      .notNull()
      .references(() => wards.id),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    barcode: text('barcode'),
    description: text('description').notNull().default(''),
    imagesJson: text('images_json').notNull().default('[]'),
    price: integer('price').notNull(),
    originalPrice: integer('original_price'),
    groupBuyMinQty: integer('group_buy_min_qty').default(0),
    groupBuyPrice: integer('group_buy_price'),
    stock: integer('stock').notNull().default(0),
    salesCount: integer('sales_count').notNull().default(0),
    ratingAvg: real('rating_avg').notNull().default(5.0),
    ratingCount: integer('rating_count').notNull().default(0),
    isFlashSale: integer('is_flash_sale').notNull().default(0),
    flashSalePrice: integer('flash_sale_price'),
    flashSaleEndsAt: integer('flash_sale_ends_at'),
    isPinned: integer('is_pinned').notNull().default(0),
    boostLevel: integer('boost_level').notNull().default(0),
    boostExpiresAt: integer('boost_expires_at'),
    packageTier: integer('package_tier').notNull().default(0),
    seoScore: integer('seo_score').notNull().default(0),
    syncSource: text('sync_source'),
    syncExternalUrl: text('sync_external_url'),
    externalPlatform: text('external_platform'),
    externalItemId: text('external_item_id'),
    lastSyncedAt: integer('last_synced_at'),
    syncStatus: text('sync_status'),
    isActive: integer('is_active').notNull().default(1),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [
    index('idx_products_ward_id').on(table.wardId),
    index('idx_products_district_id').on(table.districtId),
    index('idx_products_seo_score').on(table.seoScore),
    index('idx_products_shop_id').on(table.shopId),
    index('idx_products_category_id').on(table.categoryId),
    index('idx_products_flash_sale').on(table.isFlashSale),
    index('idx_products_ext_item').on(table.shopId, table.externalPlatform, table.externalItemId),
  ]
);

// 9. PRODUCT VARIANTS
export const productVariants = sqliteTable(
  'product_variants',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    sku: text('sku').notNull(),
    price: integer('price').notNull(),
    stock: integer('stock').notNull().default(0),
    imageUrl: text('image_url'),
    externalModelId: text('external_model_id'),
    lastSyncedAt: integer('last_synced_at'),
  },
  (table) => [index('idx_variants_product_id').on(table.productId)]
);

// 10. CARTS & CART ITEMS
export const carts = sqliteTable('carts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id')
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: 'cascade' }),
  updatedAt: integer('updated_at').notNull(),
});

export const cartItems = sqliteTable(
  'cart_items',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    cartId: integer('cart_id')
      .notNull()
      .references(() => carts.id, { onDelete: 'cascade' }),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    variantId: integer('variant_id').references(() => productVariants.id, { onDelete: 'set null' }),
    shopId: integer('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    quantity: integer('quantity').notNull().default(1),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [
    index('idx_cart_items_cart_id').on(table.cartId),
    index('idx_cart_items_shop_id').on(table.shopId),
  ]
);

// 11. VOUCHERS
export const vouchers = sqliteTable(
  'vouchers',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    code: text('code').notNull().unique(),
    title: text('title').notNull(),
    scope: text('scope', { enum: ['SHOP', 'PLATFORM'] }).notNull(),
    shopId: integer('shop_id').references(() => shops.id, { onDelete: 'cascade' }),
    provinceId: integer('province_id').references(() => provinces.id),
    districtId: integer('district_id').references(() => districts.id),
    discountType: text('discount_type', { enum: ['FIXED', 'PERCENT'] }).notNull(),
    discountValue: integer('discount_value').notNull(),
    maxDiscount: integer('max_discount'),
    minOrderValue: integer('min_order_value').notNull().default(0),
    usageLimit: integer('usage_limit').notNull().default(100),
    usedCount: integer('used_count').notNull().default(0),
    startsAt: integer('starts_at').notNull(),
    endsAt: integer('ends_at').notNull(),
    isActive: integer('is_active').notNull().default(1),
  },
  (table) => [
    index('idx_vouchers_shop_id').on(table.shopId),
    index('idx_vouchers_district_id').on(table.districtId),
  ]
);

// 12. ORDERS & ORDER ITEMS (V2: CREDIT_BOOK, 3 Delivery Methods, Driver, Bus Station, Pickup, Loyalty Points)
export const orders = sqliteTable(
  'orders',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    orderCode: text('order_code').notNull().unique(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id),
    shopId: integer('shop_id')
      .notNull()
      .references(() => shops.id),
    driverId: integer('driver_id').references(() => users.id),
    status: text('status', {
      enum: ['PENDING', 'PREPARING', 'WAITING_DRIVER', 'SHIPPING', 'COMPLETED', 'CANCELLED', 'DISPUTED'],
    })
      .notNull()
      .default('PENDING'),
    deliveryMethod: text('delivery_method', {
      enum: ['LOCAL_DRIVER', 'BUS_STATION', 'PICKUP'],
    })
      .notNull()
      .default('LOCAL_DRIVER'),
    pickupSlot: text('pickup_slot'),
    busInfoJson: text('bus_info_json'), // { busName, licensePlate, phone, departureTime }
    paymentMethod: text('payment_method', { enum: ['COD', 'VIETQR', 'CREDIT_BOOK'] })
      .notNull()
      .default('COD'),
    paymentStatus: text('payment_status', { enum: ['UNPAID', 'PAID'] })
      .notNull()
      .default('UNPAID'),
    subtotal: integer('subtotal').notNull(),
    shippingFee: integer('shipping_fee').notNull().default(0),
    shopVoucherDiscount: integer('shop_voucher_discount').notNull().default(0),
    platformVoucherDiscount: integer('platform_voucher_discount').notNull().default(0),
    loyaltyPointsUsed: integer('loyalty_points_used').notNull().default(0),
    totalAmount: integer('total_amount').notNull(),
    receiverName: text('receiver_name').notNull(),
    receiverPhone: text('receiver_phone').notNull(),
    provinceId: integer('province_id')
      .notNull()
      .references(() => provinces.id),
    districtId: integer('district_id')
      .notNull()
      .references(() => districts.id),
    wardId: integer('ward_id')
      .notNull()
      .references(() => wards.id),
    addressDetail: text('address_detail').notNull(),
    note: text('note'),
    referralSource: text('referral_source'),
    disputeReason: text('dispute_reason'),
    disputeResolution: text('dispute_resolution'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [
    index('idx_orders_user_id').on(table.userId),
    index('idx_orders_shop_id').on(table.shopId),
    index('idx_orders_driver_id').on(table.driverId),
    index('idx_orders_ward_id').on(table.wardId),
    index('idx_orders_district_id').on(table.districtId),
    index('idx_orders_status').on(table.status),
  ]
);

export const orderItems = sqliteTable(
  'order_items',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    orderId: integer('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id),
    variantId: integer('variant_id').references(() => productVariants.id, { onDelete: 'set null' }),
    productName: text('product_name').notNull(),
    variantName: text('variant_name'),
    imageUrl: text('image_url'),
    unitPrice: integer('unit_price').notNull(),
    quantity: integer('quantity').notNull(),
  },
  (table) => [index('idx_order_items_order_id').on(table.orderId)]
);

// 13. REVIEWS
export const reviews = sqliteTable(
  'reviews',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    orderId: integer('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    rating: integer('rating').notNull(),
    comment: text('comment').notNull().default(''),
    imagesJson: text('images_json').notNull().default('[]'),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [index('idx_reviews_product_id').on(table.productId)]
);

// 14. 2-WAY CHAT (V2: VOICE, DRAFT_ORDER, DEBT_QR)
export const conversations = sqliteTable(
  'conversations',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    type: text('type', { enum: ['USER_VENDOR', 'VENDOR_ADMIN'] }).notNull(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
    shopId: integer('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    adminId: integer('admin_id').references(() => users.id, { onDelete: 'set null' }),
    userUnreadCount: integer('user_unread_count').notNull().default(0),
    vendorUnreadCount: integer('vendor_unread_count').notNull().default(0),
    adminUnreadCount: integer('admin_unread_count').notNull().default(0),
    lastMessageText: text('last_message_text').default(''),
    lastMessageAt: integer('last_message_at').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [
    index('idx_conversations_user_id').on(table.userId),
    index('idx_conversations_shop_id').on(table.shopId),
    index('idx_conversations_type').on(table.type),
  ]
);

export const messages = sqliteTable(
  'messages',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    conversationId: integer('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    senderId: integer('sender_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    senderRole: text('sender_role', {
      enum: ['USER', 'VENDOR', 'ADMIN', 'DRIVER', 'STAFF', 'SUB_ADMIN'],
    }).notNull(),
    messageType: text('message_type', {
      enum: [
        'TEXT',
        'IMAGE',
        'VOICE',
        'PRODUCT_CARD',
        'ORDER_CARD',
        'PLAN_CARD',
        'DRAFT_ORDER',
        'DEBT_QR',
      ],
    })
      .notNull()
      .default('TEXT'),
    content: text('content').notNull().default(''),
    attachmentUrl: text('attachment_url'),
    metadataJson: text('metadata_json'),
    isRead: integer('is_read').notNull().default(0),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [
    index('idx_messages_conversation_id').on(table.conversationId),
    index('idx_messages_created_at').on(table.createdAt),
  ]
);

// ==================== V2 NEW TABLES ====================

// 15. NOTIFICATIONS (LOCAL BROADCAST & SYSTEM ALERTS)
export const notifications = sqliteTable(
  'notifications',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    shopId: integer('shop_id').references(() => shops.id, { onDelete: 'set null' }),
    type: text('type', { enum: ['BROADCAST', 'ORDER', 'LOYALTY', 'SYSTEM'] })
      .notNull()
      .default('BROADCAST'),
    title: text('title').notNull(),
    body: text('body').notNull(),
    imageUrl: text('image_url'),
    linkUrl: text('link_url').default('/'),
    isRead: integer('is_read').notNull().default(0),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [
    index('idx_notifications_user_id').on(table.userId),
    index('idx_notifications_is_read').on(table.isRead),
  ]
);

// 16. LOCAL KEYWORD ADS (AUCTION / BIDDING)
export const keywordBids = sqliteTable(
  'keyword_bids',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    keyword: text('keyword').notNull(),
    shopId: integer('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    wardId: integer('ward_id')
      .notNull()
      .references(() => wards.id, { onDelete: 'cascade' }),
    bidAmount: integer('bid_amount').notNull(),
    expiresAt: integer('expires_at').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [
    index('idx_keyword_bids_ward_kw').on(table.wardId, table.keyword),
    index('idx_keyword_bids_expires').on(table.expiresAt),
  ]
);

// 17. B2B WHOLESALE MARKETPLACE (TỔNG KHO -> TẠP HÓA)
export const wholesaleProducts = sqliteTable('wholesale_products', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  supplierName: text('supplier_name').notNull(),
  name: text('name').notNull(),
  unitLabel: text('unit_label').notNull().default('Thùng'),
  minQty: integer('min_qty').notNull().default(5),
  wholesalePrice: integer('wholesale_price').notNull(),
  retailSuggestedPrice: integer('retail_suggested_price').notNull(),
  commissionRate: real('commission_rate').notNull().default(0.03), // 3% platform commission
  stock: integer('stock').notNull().default(100),
  imageUrl: text('image_url'),
  description: text('description').default(''),
  isActive: integer('is_active').notNull().default(1),
  createdAt: integer('created_at').notNull(),
});

export const wholesaleOrders = sqliteTable(
  'wholesale_orders',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    orderCode: text('order_code').notNull().unique(),
    shopId: integer('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    wholesaleProductId: integer('wholesale_product_id')
      .notNull()
      .references(() => wholesaleProducts.id),
    productName: text('product_name').notNull(),
    quantity: integer('quantity').notNull(),
    unitPrice: integer('unit_price').notNull(),
    totalAmount: integer('total_amount').notNull(),
    commissionAmount: integer('commission_amount').notNull().default(0),
    status: text('status', { enum: ['PENDING', 'CONFIRMED', 'DELIVERED', 'CANCELLED'] })
      .notNull()
      .default('PENDING'),
    note: text('note'),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [index('idx_wholesale_orders_shop').on(table.shopId)]
);

// 18. MULTI-STAFF ACCOUNTS (SHOP_STAFFS)
export const shopStaffs = sqliteTable(
  'shop_staffs',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    shopId: integer('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    userId: integer('user_id')
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),
    permissionsJson: text('permissions_json').notNull().default('["ORDER","CHAT"]'),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [index('idx_shop_staffs_shop').on(table.shopId)]
);

// 19. LOCAL CREDIT BOOK (SỔ GHI NỢ KHÁCH QUEN)
export const shopCreditCustomers = sqliteTable(
  'shop_credit_customers',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    shopId: integer('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    customerId: integer('customer_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    creditLimit: integer('credit_limit').notNull().default(2000000),
    isEnabled: integer('is_enabled').notNull().default(1),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [index('idx_credit_cust_shop').on(table.shopId, table.customerId)]
);

export const debtRecords = sqliteTable(
  'debt_records',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    shopId: integer('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    customerId: integer('customer_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    orderId: integer('order_id').references(() => orders.id, { onDelete: 'set null' }),
    amount: integer('amount').notNull(),
    status: text('status', { enum: ['UNPAID', 'PAID'] })
      .notNull()
      .default('UNPAID'),
    dueDate: integer('due_date'),
    note: text('note').default(''),
    createdAt: integer('created_at').notNull(),
    paidAt: integer('paid_at'),
  },
  (table) => [
    index('idx_debt_shop_id').on(table.shopId),
    index('idx_debt_customer_id').on(table.customerId),
  ]
);

// 20. GROUP BUY (MUA CHUNG THEO XÓM / THÔN)
export const groupBuys = sqliteTable(
  'group_buys',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    shopId: integer('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    creatorId: integer('creator_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    wardId: integer('ward_id')
      .notNull()
      .references(() => wards.id),
    hamletName: text('hamlet_name').notNull().default('Xóm 1'),
    targetQty: integer('target_qty').notNull().default(5),
    currentQty: integer('current_qty').notNull().default(1),
    groupPrice: integer('group_price').notNull(),
    status: text('status', { enum: ['OPEN', 'COMPLETED', 'EXPIRED'] })
      .notNull()
      .default('OPEN'),
    expiresAt: integer('expires_at').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [
    index('idx_group_buys_ward').on(table.wardId),
    index('idx_group_buys_status').on(table.status),
  ]
);

export const groupBuyParticipants = sqliteTable(
  'group_buy_participants',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    groupBuyId: integer('group_buy_id')
      .notNull()
      .references(() => groupBuys.id, { onDelete: 'cascade' }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    quantity: integer('quantity').notNull().default(1),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [index('idx_gb_part_group').on(table.groupBuyId)]
);

// 21. MASTER CATALOG (BARCODE SCANNER PRODUCT DATABASE)
export const masterCatalog = sqliteTable('master_catalog', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  barcode: text('barcode').notNull().unique(),
  name: text('name').notNull(),
  categoryId: integer('category_id').references(() => categories.id),
  imageUrl: text('image_url').notNull(),
  description: text('description').notNull().default(''),
  suggestedPrice: integer('suggested_price').notNull().default(0),
});

// 22. COMMUNITY FEED (CHỢ QUÊ / RAO VẶT XÃ)
export const communityPosts = sqliteTable(
  'community_posts',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    authorId: integer('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    shopId: integer('shop_id').references(() => shops.id, { onDelete: 'set null' }),
    productId: integer('product_id').references(() => products.id, { onDelete: 'set null' }),
    provinceId: integer('province_id')
      .notNull()
      .references(() => provinces.id),
    districtId: integer('district_id')
      .notNull()
      .references(() => districts.id),
    wardId: integer('ward_id')
      .notNull()
      .references(() => wards.id),
    postType: text('post_type', { enum: ['RAO_VAT', 'HANG_MOI_VE', 'TIM_DO'] })
      .notNull()
      .default('RAO_VAT'),
    title: text('title').notNull(),
    content: text('content').notNull(),
    imageUrl: text('image_url'),
    status: text('status', { enum: ['APPROVED', 'HIDDEN'] })
      .notNull()
      .default('APPROVED'),
    likesCount: integer('likes_count').notNull().default(0),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [
    index('idx_community_ward').on(table.wardId),
    index('idx_community_district').on(table.districtId),
  ]
);

// 23. SHOP LOYALTY (TÍCH ĐIỂM / ĐỔI VỎ THEO TỪNG ĐẠI LÝ)
export const shopLoyalty = sqliteTable(
  'shop_loyalty',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    shopId: integer('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    ordersCount: integer('orders_count').notNull().default(0),
    totalSpent: integer('total_spent').notNull().default(0),
    rewardVoucherCode: text('reward_voucher_code'),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [index('idx_shop_loyalty_pair').on(table.shopId, table.userId)]
);

// ==================== V3 NEW TABLES ====================

// 24. REGIONAL PARTNERS (TRƯỞNG TRẠM XÃ / GIÁM ĐỐC VÙNG HUYỆN - SUB_ADMIN)
export const regionalPartners = sqliteTable(
  'regional_partners',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    userId: integer('user_id')
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),
    provinceId: integer('province_id')
      .notNull()
      .references(() => provinces.id),
    districtId: integer('district_id').references(() => districts.id),
    wardId: integer('ward_id').references(() => wards.id),
    commissionRate: real('commission_rate').notNull().default(0.4), // 40% default
    walletBalance: integer('wallet_balance').notNull().default(0),
    bankInfo: text('bank_info').default(''),
    status: text('status', { enum: ['ACTIVE', 'LOCKED'] })
      .notNull()
      .default('ACTIVE'),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [
    index('idx_regional_partners_district').on(table.districtId),
    index('idx_regional_partners_ward').on(table.wardId),
  ]
);

// 25. PARTNER COMMISSIONS
export const partnerCommissions = sqliteTable(
  'partner_commissions',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    partnerId: integer('partner_id')
      .notNull()
      .references(() => regionalPartners.id, { onDelete: 'cascade' }),
    shopId: integer('shop_id').references(() => shops.id, { onDelete: 'set null' }),
    transactionId: integer('transaction_id')
      .notNull()
      .references(() => planTransactions.id, { onDelete: 'cascade' }),
    grossAmount: integer('gross_amount').notNull(),
    commissionAmount: integer('commission_amount').notNull(),
    status: text('status', { enum: ['PENDING', 'SETTLED'] })
      .notNull()
      .default('SETTLED'),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [index('idx_partner_commissions_partner').on(table.partnerId)]
);

// 26. PARTNER PAYOUTS
export const partnerPayouts = sqliteTable(
  'partner_payouts',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    partnerId: integer('partner_id')
      .notNull()
      .references(() => regionalPartners.id, { onDelete: 'cascade' }),
    amount: integer('amount').notNull(),
    bankInfo: text('bank_info').default(''),
    status: text('status', { enum: ['REQUESTED', 'PAID', 'REJECTED'] })
      .notNull()
      .default('REQUESTED'),
    proofImage: text('proof_image'),
    createdAt: integer('created_at').notNull(),
    paidAt: integer('paid_at'),
  },
  (table) => [index('idx_partner_payouts_partner').on(table.partnerId)]
);

// 27. LOCAL SERVICES ("GỌI THỢ XÃ")
export const localServices = sqliteTable(
  'local_services',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    providerId: integer('provider_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    provinceId: integer('province_id')
      .notNull()
      .references(() => provinces.id),
    districtId: integer('district_id')
      .notNull()
      .references(() => districts.id),
    wardId: integer('ward_id')
      .notNull()
      .references(() => wards.id),
    category: text('category', {
      enum: [
        'SUA_DIEN_NUOC',
        'DIEN_LANH',
        'XE_TAI_CHO_HANG',
        'NAU_CO',
        'HUT_HAM_CAU',
        'SUA_XE',
        'KHAC',
      ],
    }).notNull(),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    priceFrom: integer('price_from').notNull().default(100000),
    phone: text('phone').notNull(),
    imagesJson: text('images_json').notNull().default('[]'),
    isVerifiedPro: integer('is_verified_pro').notNull().default(0),
    planExpiresAt: integer('plan_expires_at'),
    rating: real('rating').notNull().default(5.0),
    callCount: integer('call_count').notNull().default(0),
    latitude: real('latitude').default(21.1408),
    longitude: real('longitude').default(105.8475),
    fullAddress: text('full_address').default(''),
    status: text('status', { enum: ['ACTIVE', 'HIDDEN'] })
      .notNull()
      .default('ACTIVE'),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [
    index('idx_local_services_ward').on(table.wardId),
    index('idx_local_services_district').on(table.districtId),
    index('idx_local_services_pro').on(table.isVerifiedPro),
    index('idx_local_services_lat_lng').on(table.latitude, table.longitude),
  ]
);

// ==================== V4 NEW TABLES ====================

// 28. MARKET PLATFORMS (MULTI-MARKET SYNC CONFIG & ADMIN TOGGLE)
export const marketPlatforms = sqliteTable('market_platforms', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  code: text('code', { enum: ['SHOPEE', 'TIKTOK', 'LAZADA', 'ZALO_SHOP'] })
    .notNull()
    .unique(),
  name: text('name').notNull(),
  iconUrl: text('icon_url').default(''),
  isEnabled: integer('is_enabled').notNull().default(1),
  requiresProPlan: integer('requires_pro_plan').notNull().default(0),
  syncMode: text('sync_mode', { enum: ['LINK_PARSER', 'CSV_IMPORT', 'OFFICIAL_API'] })
    .notNull()
    .default('LINK_PARSER'),
  apiConfigJson: text('api_config_json').default('{}'),
  updatedAt: integer('updated_at').notNull(),
});

// 29. MARKET SYNC LOGS
export const marketSyncLogs = sqliteTable(
  'market_sync_logs',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    shopId: integer('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    platformCode: text('platform_code').notNull(),
    sourceUrl: text('source_url').default(''),
    importedCount: integer('imported_count').notNull().default(0),
    status: text('status', { enum: ['SUCCESS', 'FAILED'] })
      .notNull()
      .default('SUCCESS'),
    errorMessage: text('error_message'),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [
    index('idx_sync_logs_shop').on(table.shopId),
    index('idx_sync_logs_platform').on(table.platformCode),
  ]
);

// ==================== V5 BUYER ACCOUNT CENTER ====================

// 30. USER ADDRESSES (SỔ ĐỊA CHỈ NHẬN HÀNG 3 CẤP + GPS)
export const userAddresses = sqliteTable(
  'user_addresses',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    recipientName: text('recipient_name').notNull(),
    phone: text('phone').notNull(),
    provinceId: integer('province_id')
      .notNull()
      .references(() => provinces.id),
    districtId: integer('district_id')
      .notNull()
      .references(() => districts.id),
    wardId: integer('ward_id')
      .notNull()
      .references(() => wards.id),
    streetDetail: text('street_detail').notNull(),
    latitude: real('latitude'),
    longitude: real('longitude'),
    isDefault: integer('is_default').notNull().default(0),
    label: text('label', { enum: ['NHA_RIENG', 'CO_QUAN'] })
      .notNull()
      .default('NHA_RIENG'),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [index('idx_user_addresses_user_id').on(table.userId)]
);

// 31. COIN TRANSACTIONS (LỊCH SỬ CỘNG / TRỪ XU)
export const coinTransactions = sqliteTable(
  'coin_transactions',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    amount: integer('amount').notNull(),
    type: text('type', { enum: ['CHECKIN', 'ORDER_REWARD', 'ORDER_SPEND', 'REFUND'] }).notNull(),
    description: text('description').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [index('idx_coin_tx_user_id').on(table.userId)]
);

// ==================== V6 SHOPEE OPEN PLATFORM OAUTH CONNECTIONS ====================

// 32. SHOP MARKETPLACE CONNECTIONS (OAUTH TOKENS & AUTO STOCK SYNC)
export const shopMarketplaceConnections = sqliteTable(
  'shop_marketplace_connections',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    shopId: integer('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    platformCode: text('platform_code', { enum: ['SHOPEE', 'TIKTOK', 'LAZADA'] })
      .notNull()
      .default('SHOPEE'),
    externalShopId: text('external_shop_id').notNull(),
    externalShopName: text('external_shop_name').notNull().default(''),
    externalShopUrl: text('external_shop_url').notNull().default(''),
    accessToken: text('access_token').notNull().default(''),
    refreshToken: text('refresh_token').notNull().default(''),
    tokenExpiresAt: integer('token_expires_at').notNull().default(0),
    autoSyncStock: integer('auto_sync_stock').notNull().default(1),
    lastSyncedAt: integer('last_synced_at'),
    status: text('status', { enum: ['CONNECTED', 'EXPIRED', 'DISCONNECTED'] })
      .notNull()
      .default('CONNECTED'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [
    index('idx_smc_shop_platform').on(table.shopId, table.platformCode),
    index('idx_smc_status').on(table.status),
  ]
);
