# HDGaming.it Mobile App

## Overview
E-commerce mobile app for HDGaming.it, connected to WooCommerce for product sync, orders, and customer accounts. Built with Expo (React Native) + Express backend.

## Architecture
- **Frontend**: Expo Router with file-based routing, React Query for data fetching, AsyncStorage for local persistence (cart, wishlist)
- **Backend**: Express server on port 5000 proxying WooCommerce REST API v3
- **WooCommerce**: Products, categories, orders, and customers managed via WC REST API
- **Auth**: Email + password authentication. Passwords hashed with bcrypt and stored in PostgreSQL `customer_passwords` table. Google OAuth login via expo-auth-session (finds or creates WooCommerce customer by email). Customer data synced from WooCommerce API.

## Design System
- **Theme**: Dark mode only, OLED-optimized
- **Colors**: Pure black (#000000), HDGaming red (#EE3124), white (#FFFFFF)
- **Font**: Inter (Google Fonts) - Regular, Medium, SemiBold, Bold
- **Style**: Minimal, clean, elegant, premium feel

## Project Structure
```
app/
  _layout.tsx           - Root layout with providers (Auth, Notification, Cart, Wishlist)
  (tabs)/
    _layout.tsx         - Tab navigation (Home, Profilo, Carrello, Preferiti)
    index.tsx           - Home screen (hero, categories, new/sale/popular products)
    search.tsx          - Search & browse with filters
    cart.tsx             - Shopping cart
    wishlist.tsx         - Saved favorites
    profile.tsx          - User profile & menu
  product/[id].tsx      - Product detail
  (auth)/
    _layout.tsx         - Auth modal flow
    login.tsx           - Email login
    register.tsx        - Registration
  orders.tsx            - Order history (navigates to order-detail)
  order-detail.tsx      - Full order detail (products, totals, addresses, status)
  checkout.tsx          - Full checkout (addresses, payment methods, guest/logged-in, order notes)
  payment-methods.tsx   - Available payment methods info page
  edit-profile.tsx      - Edit customer name
  addresses.tsx         - Manage billing/shipping addresses (synced with WooCommerce)
  notifications.tsx     - Push notification preferences (uses NotificationContext)
  support.tsx           - Customer support contacts and FAQ
  about.tsx             - About HDGaming.it page
  
contexts/
  AuthContext.tsx        - Customer auth state (WooCommerce customer)
  CartContext.tsx        - Cart management (AsyncStorage)
  WishlistContext.tsx    - Wishlist management (AsyncStorage)
  NotificationContext.tsx - Push notification management (token registration, preferences, deep-linking)

components/
  ProductCard.tsx       - Product card with wishlist/cart actions
  SkeletonLoader.tsx    - Loading skeletons

server/
  routes.ts             - WooCommerce API proxy routes
  admin-routes.ts       - Admin panel API routes (CRUD banners, categories, FAQ, settings, notifications)
  db.ts                 - PostgreSQL database connection and initialization
  index.ts              - Express server setup
  templates/
    admin.html          - Admin panel web interface (single-page app)
    landing-page.html   - Expo landing page
```

## Admin Panel
- **URL**: /admin on port 5000
- **Default credentials**: admin / admin (changeable from settings)
- **Database**: PostgreSQL with tables: admin_users, app_settings, slider_banners, featured_categories, faq_items, push_notifications_log, push_tokens
- **Features**:
  - Dashboard with stats overview
  - Slider/banner management (create, edit, delete, reorder)
  - Featured categories selector (link to WooCommerce category IDs)
  - FAQ editor (create, edit, delete, reorder)
  - Push notification sender via Expo Push Notification service
  - Settings: about text, contact info, social links, shipping threshold, password change
- **Public API**: GET /api/app-config returns all dynamic content for the mobile app
- **Mobile integration**: Homepage banners, support FAQ, about page, and contact info are loaded dynamically from the admin panel

## Key Environment Variables
- `WC_CONSUMER_KEY` - WooCommerce API consumer key (secret)
- `WC_CONSUMER_SECRET` - WooCommerce API consumer secret (secret)
- `WC_STORE_URL` - WooCommerce store URL (https://hdgaming.it)

## API Endpoints (Backend)
- GET /api/products - List products (pagination, search, category filters)
- GET /api/products/:id - Single product detail
- GET /api/categories - Product categories
- POST /api/auth/login - Customer login by email
- POST /api/auth/register - Customer registration
- GET /api/orders - Customer orders
- GET /api/orders/:id - Single order detail
- POST /api/orders - Create order
- GET /api/payment-gateways - Available payment methods from WooCommerce
- GET /api/customers/:id - Get customer data
- PUT /api/customers/:id - Update customer profile/addresses
- GET /api/app-config - Public dynamic config (banners, FAQ, settings, featured categories)
- POST /api/push-token - Register push notification token (with platform and customer_id)
- POST /api/push-token/prefs - Update notification preferences for a token
- POST /api/admin/login - Admin login
- GET/POST/PUT/DELETE /api/admin/banners - Banner CRUD (auth required)
- GET/POST/PUT/DELETE /api/admin/featured-categories - Featured categories CRUD (auth required)
- GET/POST/PUT/DELETE /api/admin/faq - FAQ CRUD (auth required)
- GET/PUT /api/admin/settings/:key - Settings read/write (auth required)
- GET /api/admin/notifications - Notification history (auth required)
- POST /api/admin/notifications/send - Send push notification (auth required)
- POST /api/admin/change-password - Change admin password (auth required)
- GET /api/admin/stats - Dashboard stats (auth required)
- GET/PUT /api/admin/hidden-categories - Manage hidden category IDs (auth required)

## Recent Changes
- 2026-02-26: Complete push notification system
  - NotificationContext: auto-registers Expo push tokens with backend, syncs customer_id on login
  - Notification tap deep-linking: tapping a notification opens the relevant screen (order detail, product, orders, search)
  - User preferences (orders/promotions/news) synced to backend via POST /api/push-token/prefs
  - Backend: category-based notification sending — admin can target orders/promotions/news/all users
  - Backend: filters tokens by user preferences when sending category-specific notifications
  - Backend: auto-cleans invalid/expired push tokens (DeviceNotRegistered) on send
  - Admin panel: category selector, deep-link screen picker, category badges in notification history
  - Database: push_tokens table extended with prefs JSONB and updated_at; push_notifications_log has category column
- 2026-02-25: Order funnel refinements — cart images, payment methods cleanup, address UX
  - Cart product images changed from cover to contain (show full image without cropping)
  - Payment gateways: filtered blank/duplicate entries, removed hidden gateways (Revolut Pay, separate Apple/Google Pay plugins)
  - Payment order: Carta di Credito, Digital Wallet, PayPal, Scalapay, Klarna, Bonifico, Contrassegno, Ritiro in sede
  - WooCommerce "cheque" gateway repurposed as "Ritiro in sede" with storefront icon
  - Fixed PAYMENT_ICONS mapping for all active gateways (revolut_payment_request for Digital Wallet)
  - Each payment method creates correct WooCommerce order (pending for online, on-hold for bacs, cheque for pickup)
- 2026-02-25: UX improvements batch — pull-to-refresh, smart addresses, haptics, admin category management
  - Pull-to-refresh on orders list (FlatList RefreshControl) and order detail (ScrollView RefreshControl)
  - Smart address selection in checkout: saved addresses shown as compact cards with "Modifica" button, auto-collapsed when pre-filled from profile
  - Haptic feedback: Light impact on add-to-cart and wishlist toggle (ProductCard), Medium impact on cart add (context), Warning notification on cart remove, Success notification on order completion
  - Scale animations on ProductCard cart and wishlist buttons (0.8x bounce)
  - Admin panel: category hiding system — toggle categories on/off, hidden categories filtered from /api/categories
  - Admin panel: expanded icon library (80+ Ionicons) with visual grid picker and live preview for featured categories
  - Hidden categories stored in app_settings as JSON array, filtered server-side with include_hidden=1 bypass for admin
- 2026-02-25: Complete checkout flow, payment methods, guest checkout, persistent header
  - Redesigned checkout with full billing/shipping address forms with auto-fill from profile
  - Dynamic payment methods fetched from WooCommerce (Revolut CC, PayPal, Apple Pay, Google Pay, Scalapay, Klarna, bank transfer, COD, in-store pickup)
  - Guest checkout support (order as guest without registration)
  - Separate shipping address toggle
  - Order notes field
  - Payment-specific success messages (online payment instructions, bank transfer details, pickup info)
  - Payment methods info page accessible from profile
  - Persistent sticky header on homepage with animated logo-to-search-bar transition on scroll
  - Cart badge with item count in header
  - Tab bar: Home, Cerca, Carrello, Preferiti, Profilo (5 tabs with search restored)
  - Registration fix: WooCommerce requires username+password fields for customer creation
  - Existing WooCommerce accounts can now register on the app (links account + sets app password)
- 2026-02-25: Advanced filter system, ProductCard refinements, UI improvements
  - Search screen: full filter modal with sort (popularity default, date, price asc/desc, rating/più venduti), price range (min/max), availability (all/in-stock/on-sale), category selection
  - Default sort: Più popolari (popularity) — shows best-selling products first
  - Active filter count badge on filter icon
  - ProductCard: shows green "Disponibile" for in-stock, red "Non disponibile" for out-of-stock
  - Cards now have subtle border and darker background (#141414) for better separation from pure black
  - Increased spacing between product cards (16px gaps)
  - Notification bell icon added to homepage header
  - Fixed Dynamic Island overlap on iPhone 15 Pro Max (increased top padding)
  - Backend: added stock_status query param support for WooCommerce API
- 2026-02-23: Secure password authentication and UI fixes
  - Login and register now require password (bcrypt hashed, stored in PostgreSQL)
  - Password field with show/hide toggle on login screen
  - Password + confirm password fields on register screen
  - Backend validates password presence, minimum length (6 chars), and hash comparison
  - Fixed white header bar with double back button on all profile sub-pages
  - All sub-pages (orders, order-detail, addresses, edit-profile, notifications, support, about) now use custom dark headers only
- 2026-02-26: Homepage design refinement and category management
  - Redesigned homepage with polished spacing, typography, and visual hierarchy
  - Added free shipping info strip below header
  - Category chips redesigned: rounded square containers with border styling
  - Category chips support custom images/logos (image_url) in addition to Ionicons
  - Added "NEW" badge to Novità section, trending-up icon to Più venduti
  - "Vedi tutto" links now have chevron arrows for better affordance
  - Offerte section has subtle red-tinted background for visual distinction
  - Categories modal shows product counts per category and per subcategory
  - Featured categories auto-populated with 12 categories on first run (PS5, PS4, Xbox, Switch, Consoles, Accessori, Controllers, Informatica, Trading Card, Merchandising, Prossime Uscite, Collector's Edition)
  - Database: featured_categories table extended with image_url column
  - Admin panel: category modal now includes image URL field with live preview
  - Admin panel: category table shows logo image when available, falls back to icon
  - App displays category custom image when set, falls back to Ionicon
- 2026-02-22: Added web admin panel for managing dynamic app content
  - Admin panel at /admin with dark theme matching app design
  - PostgreSQL database for storing app configuration
  - Slider/banner management (dynamic homepage carousel)
  - Featured categories management (link to WooCommerce categories)
  - FAQ management (dynamic support page content)
  - Push notification sending via Expo Push Notifications
  - Settings: about text, contacts, social links, shipping threshold
  - Mobile app now loads banners, FAQ, about text, contacts dynamically
  - Admin authentication with session management
- 2026-02-22: Added complete profile management and account features
  - Edit profile (name) synced to WooCommerce
  - Billing & shipping address management with WooCommerce sync
  - Order detail page with products, totals, addresses, status
  - Notifications preferences with expo-notifications
  - Support page with contacts and FAQ
  - About HDGaming.it page
  - Checkout pre-fills addresses from WooCommerce customer data
  - AuthContext syncs customer data from WooCommerce on login
- 2026-02-22: Initial build - Full e-commerce app with WooCommerce integration
  - 5-tab navigation (Home, Search, Cart, Wishlist, Profile)
  - Product browsing with categories, search, and filters
  - Product detail with image gallery, pricing, add to cart
  - Shopping cart with quantity management
  - Wishlist functionality
  - Customer auth (login/register via WooCommerce)
  - Order history
  - Checkout with order creation
  - Dark mode OLED design with red accents

## User Preferences
- Language: Italian (UI in Italian)
- Design: Minimal, clean, elegant, dark mode
- Colors: Black (#000000), Red (#EE3124), White
- No web design inspiration - app should be completely modern and redesigned
