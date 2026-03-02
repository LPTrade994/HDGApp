# Objective
Fix the checkout flow: remove the misleading Express Checkout section (it doesn't provide true one-tap Apple Pay — WooCommerce always redirects to its payment page), fix the Express badge overlap in the payment methods list, and streamline the checkout for returning users with saved data.

# Tasks

### T001: Remove the Express Checkout section
- **Blocked By**: []
- **Details**:
  - Remove the entire "Checkout Express" section at the top of the checkout page (lines 649-769) and the "oppure compila manualmente" divider (lines 771-777)
  - Remove `handleExpressCheckout` function, `EXPRESS_GATEWAY_IDS`, `EXPRESS_GATEWAY_LABELS`, `canExpressCheckout`, `hasCompleteBilling`, `expressGateways` variables
  - Remove the express section styles: `expressSection`, `expressSectionHeader`, `expressSectionTitle`, `expressReadyInfo`, `expressReadyTitle`, `expressChecks`, `expressCheckRow`, `expressCheckText`, `expressButtons`, `expressBtn`, `expressBtnText`, `expressNote`, `expressUnavailable`, `expressUnavailableText`, `expressLoginBtn`, `expressLoginBtnText`, `expressMissingList`, `expressMissingRow`, `expressMissingText`, `expressDivider`, `expressDividerLine`, `expressDividerText`
  - Keep `PAYMENT_ICONS` and `getPaymentIcon`
  - Files: `app/checkout.tsx`
  - Acceptance: Checkout page no longer shows Express Checkout section at the top

### T002: Fix Express badge in payment methods list
- **Blocked By**: [T001]
- **Details**:
  - Remove the "Express" badge from the payment methods list (lines 945-949) since we removed the express checkout concept
  - Remove `expressBadge` and `expressBadgeText` styles
  - Remove `paymentTitleRow` wrapper — title doesn't need a row container anymore
  - Clean up the `isExpress` and `expressInfo` variables from the payment list rendering
  - Keep the sublabel text for `revolut_payment_request` as a description (e.g., "Apple Pay / Google Pay") using the normal `paymentDesc` style
  - Files: `app/checkout.tsx`
  - Acceptance: Payment method list renders clean without any badge overlap, wallet gateway shows a helpful description

### T003: Streamline checkout for returning users with saved data
- **Blocked By**: [T002]
- **Details**:
  - When a logged-in user has complete saved billing data, show the billing form pre-filled but collapsed into a compact summary card (name, address, email) with an "Modifica" (Edit) button to expand
  - This gives returning users a quick checkout experience without the misleading "one-tap" promise
  - Add a state variable `editingBilling` (default: false for users with saved data, true for guests/new users)
  - When collapsed: show a card with checkmarks listing name/email, address, phone
  - When expanded: show the normal billing form
  - Same approach for shipping if `sameAsShipping` is unchecked and shipping data exists
  - Files: `app/checkout.tsx`
  - Acceptance: Returning users see a compact summary of their data with option to edit, reducing scroll and form fatigue. New users see the normal forms.

### T004: Test and verify checkout flow
- **Blocked By**: [T003]
- **Details**:
  - Review the complete checkout page visually via screenshot
  - Verify payment methods list renders correctly without overlaps
  - Verify the billing summary card shows correctly for pre-filled data
  - Verify the order creation flow still works (validate, create order, open payment URL)
  - Run code review on all changes
  - Files: `app/checkout.tsx`
  - Acceptance: Checkout page is clean, functional, and provides a streamlined experience
