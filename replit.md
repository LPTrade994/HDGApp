# HDGaming.it Mobile App

## Overview
The HDGaming.it Mobile App is an e-commerce platform designed to provide a premium shopping experience for HDGaming.it customers. It integrates directly with WooCommerce for product synchronization, order management, and customer accounts. The app aims to offer a modern, clean, and elegant interface with a focus on ease of use and a visually appealing dark mode aesthetic. Key capabilities include product browsing, search with advanced filtering, shopping cart and wishlist management, secure customer authentication (including Google OAuth), comprehensive order history, and a streamlined checkout process. The project also includes an administrative panel for dynamic content management and push notification capabilities, enhancing user engagement and providing a robust platform for future growth in the gaming e-commerce market.

## User Preferences
- Language: Italian (UI in Italian)
- Design: Minimal, clean, elegant, dark mode
- Colors: Black (#000000), Red (#EE3124), White
- No web design inspiration - app should be completely modern and redesigned

## System Architecture
The application is built with Expo (React Native) for the frontend and an Express.js backend.

**Frontend (Expo React Native):**
- **Navigation:** Expo Router with file-based routing.
- **Data Management:** React Query for efficient data fetching and caching.
- **Local Persistence:** AsyncStorage manages client-side data such as cart contents and wishlists.
- **UI/UX:**
    - **Theme:** Supports both dark mode (default) and light mode. Theme is toggled from the Profile screen and persisted via AsyncStorage (`hdgaming_theme` key). Implemented via `ThemeContext` (`contexts/ThemeContext.tsx`) with `useTheme()` hook returning `{ colors, isDark, toggleTheme }`. All screens and components use `makeStyles(colors)` pattern with `useMemo`.
    - **Color Palette:** Dark: pure black (`#000000`), HDGaming red (`#EE3124`), white. Light: light gray (`#F4F4F4`), gaming red (`#CC0000`), near-black text.
    - **Typography:** Uses the Inter font family (Regular, Medium, SemiBold, Bold).
    - **Aesthetics:** Minimalist, clean, elegant, and premium design language.
    - **Interactive Elements:** Features like pull-to-refresh, smart address selection, haptic feedback, and subtle scale animations on interactive buttons enhance user experience. Add-to-cart shows a floating toast notification with product thumbnail. Cart items support swipe-to-delete gesture. All interactive buttons have scale-down press animations. Product cards have a subtle 0.97 scale press effect. Cart and wishlist item removals use LayoutAnimation for smooth transitions.
    - **Dynamic Content:** Homepage banners, support FAQs, and "About" page content are loaded dynamically from the admin panel.
    - **Checkout Flow:** Redesigned with full billing/shipping address forms, dynamic payment methods, dynamic shipping methods (synced from WooCommerce shipping zones with VAT-inclusive pricing), guest checkout support, address save to profile, and order notes. Online payment methods (Revolut, PayPal, Scalapay, Klarna) open WooCommerce's hosted payment page in an in-app browser via `expo-web-browser`; after returning, the app checks order status and shows paid/pending state with retry options. Returning users with saved billing data see a compact address summary card with "Modifica" (Edit) button instead of empty forms, streamlining repeat purchases. Wallet gateways (Apple Pay/Google Pay) show descriptive subtitle in payment list. Server-side fix: online payment orders are created as guest (customer_id=0) to avoid WooCommerce login requirement on payment pages; actual customer_id stored in `_app_customer_id` meta and re-associated when order is confirmed (processing/completed).
    - **Cart Shipping:** Cart page fetches real shipping costs from `/api/shipping-methods` API instead of hardcoded values; displays dynamic free shipping threshold hint.
    - **Sales-Boosting Features:** Product detail page shows "Potrebbe piacerti anche" (related products via WC `related_ids`) and "Acquistati spesso insieme" (upsell/cross-sell via WC `upsell_ids`/`cross_sell_ids`). Cart page shows "Potrebbe interessarti" cross-sell suggestions. Post-purchase success screen shows "Ti potrebbe piacere" related products. Recently viewed products tracked in `RecentlyViewedContext` with AsyncStorage persistence, displayed on home page as "Visti di recente" section.
    - **Product Display:** Product cards show stock status and feature refined spacing and darker backgrounds.
    - **Advanced Filtering:** Search screen includes a comprehensive filter modal with sorting options, platform filter (PS5/PS4/Xbox/Switch), product type filter (Videogiochi/Console/Accessori/Informatica/Trading Card/Merchandising), price range, and availability. Quick-access category chips remain at the top for fast browsing.

**Backend (Express.js):**
- **WooCommerce Proxy:** An Express server proxies WooCommerce REST API v3 requests, serving as an intermediary between the mobile app and WooCommerce.
- **Authentication:** Handles email and password authentication. Passwords are hashed using bcrypt and stored in a PostgreSQL database. Supports Google OAuth via server-side authorization code flow (`/api/auth/google/start` → Google → `/api/auth/google/callback` → one-time token → `/api/auth/google/exchange`), syncing customer data with WooCommerce. Requires `GOOGLE_CLIENT_SECRET` env var.
- **Profile & Settings Screens:** Full profile section with edit profile, addresses (card summary view with modal edit form for billing/shipping + invoice data P.IVA/SDI/PEC integrated in billing form, half-width field pairs, focus states, "Copy from billing" for shipping, Google Places address autocomplete), payment methods (grouped by category: cards, wallets, installments, other), notification preferences, order history with detail view, support/FAQ page, and about page. Wishlist link removed from profile (dedicated tab in bottom bar). Logout requires confirmation.
- **Google Places Autocomplete:** Address autocomplete in both Indirizzi and Checkout via `/api/places/autocomplete` and `/api/places/details` backend proxy endpoints. Uses `GOOGLE_PLACES_API_KEY` env var. AddressAutocomplete component in `components/AddressAutocomplete.tsx` with debounced search, dropdown predictions, and automatic field population (address_1, city, state, postcode, country).
- **Auth Screens:** Login and register use custom headers (headerShown: false in auth layout). Login has a centered X close button. Register has a visible drag indicator bar and back arrow for clear navigation. Both manage safe area insets internally.
- **Checkout Invoice Request:** Toggle "Richiedi fattura" in checkout allows customers to request electronic invoice (fattura elettronica). Fields: Partita IVA (11 digits), Codice Destinatario SDI (7 alphanumeric), PEC (optional). Pre-fills from saved customer meta_data. Invoice data saved as order meta_data (billing_vat_number, billing_sdi_code, billing_pec, requires_invoice).
- **Database:** PostgreSQL is used for storing specific app data such as admin users, app settings, slider banners, featured categories, FAQ items, push notification logs, and push tokens.

**Admin Panel:**
- **Access:** Accessible via `/admin` on the Express.js server (port 5000).
- **Features:** Provides a web interface for managing dynamic app content, including:
    - Dashboard with statistics.
    - CRUD operations for slider banners, featured categories, and FAQ items.
    - Push notification sender via Expo Push Notification service, with category-based targeting and preference filtering.
    - System settings management (about text, contact info, social links, shipping threshold).
    - Category hiding system and expanded icon library for visual customization.
    - **Home Sections Management:** Admin can reorder and toggle visibility of home page sections (Novità, Offerte, Pre-ordini, In arrivo, Più venduti, Visti di recente) via `/api/admin/home-sections`. Config stored in `app_settings` as `home_sections` JSON.
- **Public API:** Exposes `/api/app-config` for the mobile app to fetch dynamic content including `home_sections` configuration.

## Recent Changes
- **Ticketing System**: Internal customer support ticketing system. DB: `support_tickets` (id, customer_id, customer_email, customer_name, subject, category, status, priority) + `ticket_messages` (id, ticket_id, sender_type, sender_name, message). User API: `POST /api/tickets`, `GET /api/tickets`, `GET /api/tickets/:id`, `POST /api/tickets/:id/messages`. Admin API (protected): `GET /api/admin/tickets/stats`, `GET /api/admin/tickets`, `GET /api/admin/tickets/:id`, `PUT /api/admin/tickets/:id/status`, `POST /api/admin/tickets/:id/messages`. App screens: `app/my-tickets.tsx` (list), `app/new-ticket.tsx` (create form), `app/ticket/[id].tsx` (chat-style thread). `app/support.tsx` updated with two ticket action cards at top. Admin panel: "Ticket Assistenza" section with stats, filterable table, and chat-style reply modal; badge shows open count. Push notification sent to user when admin replies.
- **T001 Wishlist**: Fixed `contentFit="cover"` → `"contain"` (image zoom); fixed `colors.isDark` bug in `makeStyles` (now passes `isDark` as second param); `cardImageWrap` background now correctly dark/light.
- **T002 Profile**: Guest users now see login card at top + Impostazioni (theme toggle) + Informazioni always visible below. Removed early return pattern. Acquisti + Logout sections only shown when logged in.
- **T003 Logo light mode**: `assets/images/logo-light.jpg` (converted to standard JFIF JPEG from attached asset). In `app/(tabs)/index.tsx`, logo conditionally uses `logo.png` (dark) or `logo-light.jpg` (light) based on `isDark`.
- **T004 Home gradient colors**: Bumped section gradient opacity from ~0.10 to ~0.22 and border opacity from ~0.15 to ~0.35 for more pronounced gaming aesthetic across all 5 product sections.
- **T005 Admin home sections**: Backend GET/PUT `/api/admin/home-sections`, `app-config` includes `home_sections`. Admin HTML "Sezioni Home" page with up/down reorder + visibility toggle. Frontend renders sections dynamically from API config.
- **T006 Order Tracking**: Full order tracking system. Backend: `GET /api/orders/:id/tracking` (reads WC Shipment Tracking plugin API with meta_data fallback), `POST/DELETE /api/admin/orders/:id/tracking` (admin only, with fallback to meta_data if plugin API unavailable). Frontend `app/order-detail.tsx`: 4-step progress bar (Ricevuto → In lavorazione → Spedito → Consegnato) driven by order status + tracking presence; tracking card shows corriere, codice (copiabile), data spedizione, bottone "Traccia spedizione". Admin panel: new "Tracking Ordini" nav page — cerca per ID ordine, vedi tracking esistenti, aggiungi nuovo (corriere dropdown con 10 corrieri italiani, codice, data, link), elimina. Compatible with WooCommerce Shipment Tracking plugin.
- **T007 Stripe Native Payments**: In-app Stripe Payment Sheet for card/Apple Pay/Google Pay. Backend: `GET /api/stripe/config` (returns publishable key), `POST /api/stripe/payment-intent` (creates WC order with status 'pending' + Stripe PaymentIntent, stores PI ID in WC meta), `POST /api/stripe/webhook` (handles payment_intent.succeeded/payment_intent.payment_failed → updates WC order status). Frontend: `StripeProvider` wraps app in `_layout.tsx` (key fetched from `/api/stripe/config` at startup); Stripe option shown first in payment list ("Carta / Apple Pay / Google Pay"); `handleStripePayment` calls `/api/stripe/payment-intent`, then `initPaymentSheet`+`presentPaymentSheet`; success screen shows green confirmation for Stripe orders. `stubs/stripe-react-native.web.js` stubs the native package on web via Metro resolver in `metro.config.js`. Env: `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY` (secrets).

## External Dependencies
- **WooCommerce REST API v3:** Core integration for product, category, order, and customer management.
- **Expo (React Native Framework):** Powers the mobile application development.
- **Express.js:** Backend framework for API proxy and custom logic.
- **React Query:** Used for data fetching, caching, and state management in the frontend.
- **AsyncStorage:** Local data persistence for cart and wishlist functionality.
- **bcrypt:** Password hashing library for secure authentication.
- **PostgreSQL:** Primary database for the Express backend, storing app-specific configurations and user data not directly managed by WooCommerce.
- **expo-web-browser:** Enables Google OAuth integration for user authentication (via in-app browser + custom callback page).
- **Expo Push Notification service:** Utilized for sending and managing push notifications to app users.
- **Google Fonts (Inter):** Provides the custom typeface for the application.