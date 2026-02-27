# Objective
Complete the wishlist/favorites system with server-side persistence, price/availability monitoring, back-in-stock notifications, and admin panel analytics. Transform the current local-only wishlist (AsyncStorage) into a full-featured product monitoring tool for customers and a marketing/analytics tool for the admin.

**Current state:** Wishlist is local-only (AsyncStorage), stores basic product info (id, name, price, image), no server awareness, no monitoring, no notifications.

# Tasks

### T001: Database — Create wishlist tables
- **Blocked By**: []
- **Details**:
  - Create `wishlist_items` table in `server/db.ts`:
    - `id SERIAL PRIMARY KEY`
    - `customer_id INT NOT NULL` (WooCommerce customer ID)
    - `product_id INT NOT NULL`
    - `product_name TEXT`
    - `price_at_add DECIMAL(10,2)` — price when added (for tracking changes)
    - `notify_back_in_stock BOOLEAN DEFAULT FALSE` — user opted in for restock alert
    - `notified_back_in_stock BOOLEAN DEFAULT FALSE` — already sent restock notification
    - `created_at TIMESTAMP DEFAULT NOW()`
    - `UNIQUE(customer_id, product_id)`
  - Files: `server/db.ts`
  - Acceptance: Table created on app startup, migration-safe with IF NOT EXISTS

### T002: Backend — Wishlist API endpoints
- **Blocked By**: [T001]
- **Details**:
  - `GET /api/wishlist/:customerId` — get all wishlist items for a customer
  - `POST /api/wishlist` — add item (body: customerId, productId, productName, priceAtAdd, notifyBackInStock)
  - `DELETE /api/wishlist/:customerId/:productId` — remove item
  - `PATCH /api/wishlist/:customerId/:productId` — update notify preference (notifyBackInStock toggle)
  - `GET /api/wishlist/product/:productId/count` — get total wishlist count for a product (for admin & product detail)
  - `GET /api/admin/wishlist/stats` — admin endpoint: top wishlisted products with counts, requires admin auth
  - `POST /api/admin/wishlist/notify-product` — admin endpoint: send push notification to all users who wishlisted a specific product, requires admin auth
  - Files: `server/routes.ts`, `server/admin-routes.ts`
  - Acceptance: All endpoints work, proper error handling, admin endpoints require auth

### T003: Backend — Back-in-stock checker (periodic job)
- **Blocked By**: [T001, T002]
- **Details**:
  - Create a periodic check (runs every 30 minutes via setInterval) in the server:
    1. Queries all wishlist items where `notify_back_in_stock = TRUE` and `notified_back_in_stock = FALSE`
    2. Groups by product_id, fetches current stock status from WooCommerce
    3. For products now instock or onbackorder, sends push notification to the customer's push token (joined via customer_id → push_tokens)
    4. Marks `notified_back_in_stock = TRUE` after sending
  - Push notification: "🔔 {product_name} è tornato disponibile!" with deep link to the product page
  - Files: `server/routes.ts` (add setInterval after server starts)
  - Acceptance: Cron runs reliably, sends notifications only once per restock event, handles WC API failures gracefully

### T004: Frontend — Upgrade WishlistContext with server sync
- **Blocked By**: [T002]
- **Details**:
  - Update `WishlistContext.tsx` to sync with server when user is logged in:
    - On login/mount: fetch server wishlist, merge with local (server wins for duplicates)
    - On add/remove: update server AND local AsyncStorage simultaneously
    - Guest users: keep current AsyncStorage-only behavior (no server calls)
    - On logout: keep local copy but stop syncing
  - Add `stock_status` field to `WishlistItem` interface
  - Add `notifyBackInStock` boolean to WishlistItem
  - Add `toggleNotifyBackInStock(productId)` function
  - Use AuthContext to detect logged-in customer ID
  - Files: `contexts/WishlistContext.tsx`
  - Acceptance: Wishlist syncs for logged-in users, falls back to local for guests, no data loss

### T005: Frontend — Redesign wishlist screen with monitoring features
- **Blocked By**: [T004]
- **Details**:
  - Redesign `app/(tabs)/wishlist.tsx` to show monitoring info on each card:
    - Product image, name, current price
    - Price change indicator: ↓ green text if price dropped vs price_at_add, ↑ red if increased
    - Stock status badge: "Disponibile" (green), "Pre-ordine" (blue), "Esaurito" (red)
    - For out-of-stock items: toggle button "Avvisami quando disponibile" to opt-in for restock notification
  - Pull-to-refresh: re-fetch live product data from WooCommerce for all wishlisted items to show fresh prices/stock
  - Show login prompt for guests: "Accedi per sincronizzare i tuoi preferiti e ricevere avvisi"
  - Files: `app/(tabs)/wishlist.tsx`
  - Acceptance: Wishlist shows real-time price/stock data, back-in-stock toggle works, price changes visible

### T006: Frontend — Product detail page wishlist enhancements
- **Blocked By**: [T004]
- **Details**:
  - On product detail page (`app/product/[id].tsx`):
    - If product is out of stock and user adds to wishlist, show a prompt/dialog: "Vuoi essere avvisato quando torna disponibile?" with Yes/No
    - If product is already wishlisted and out of stock, show toggle for back-in-stock notification directly on the page
    - Show "X persone seguono questo prodotto" count (fetched from `/api/wishlist/product/:id/count`)
  - Files: `app/product/[id].tsx`
  - Acceptance: Back-in-stock opt-in is prominent on out-of-stock products, follower count shows

### T007: Admin Panel — Wishlist analytics and targeted notifications
- **Blocked By**: [T002]
- **Details**:
  - Add "Preferiti" section/page to the admin panel:
    - **Stats summary at top**: total wishlist items across all users, number of users watching out-of-stock products, most popular product
    - **Top wishlisted products table**: product name, wishlist count, current availability status
    - **Send notification button** per product row: opens modal to compose a custom notification (title, body) that gets sent only to customers who wishlisted that product
    - Notification types: "Tornato disponibile", "In offerta", "Messaggio personalizzato"
  - Files: `server/templates/admin.html`, `server/admin-routes.ts`
  - Acceptance: Admin can see wishlist stats table, send targeted notifications to product followers
