# HDGaming.it Mobile App

## Overview
E-commerce mobile app for HDGaming.it, connected to WooCommerce for product sync, orders, and customer accounts. Built with Expo (React Native) + Express backend.

## Architecture
- **Frontend**: Expo Router with file-based routing, React Query for data fetching, AsyncStorage for local persistence (cart, wishlist)
- **Backend**: Express server on port 5000 proxying WooCommerce REST API v3
- **WooCommerce**: Products, categories, orders, and customers managed via WC REST API
- **Auth**: Email-based customer lookup via WooCommerce API (customer identified by email)

## Design System
- **Theme**: Dark mode only, OLED-optimized
- **Colors**: Pure black (#000000), HDGaming red (#EE3124), white (#FFFFFF)
- **Font**: Inter (Google Fonts) - Regular, Medium, SemiBold, Bold
- **Style**: Minimal, clean, elegant, premium feel

## Project Structure
```
app/
  _layout.tsx           - Root layout with providers (Auth, Cart, Wishlist)
  (tabs)/
    _layout.tsx         - Tab navigation (Home, Cerca, Carrello, Preferiti, Profilo)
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
  checkout.tsx          - Checkout flow with order creation (pre-fills WC addresses)
  edit-profile.tsx      - Edit customer name
  addresses.tsx         - Manage billing/shipping addresses (synced with WooCommerce)
  notifications.tsx     - Push notification preferences (expo-notifications)
  support.tsx           - Customer support contacts and FAQ
  about.tsx             - About HDGaming.it page
  
contexts/
  AuthContext.tsx        - Customer auth state (WooCommerce customer)
  CartContext.tsx        - Cart management (AsyncStorage)
  WishlistContext.tsx    - Wishlist management (AsyncStorage)

components/
  ProductCard.tsx       - Product card with wishlist/cart actions
  SkeletonLoader.tsx    - Loading skeletons

server/
  routes.ts             - WooCommerce API proxy routes
  index.ts              - Express server setup
```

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
- GET /api/customers/:id - Get customer data
- PUT /api/customers/:id - Update customer profile/addresses

## Recent Changes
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
