# Redesign step three: header, phone menu and footer

Riris Emporium, direction A ("Shimmer showcase"), step three. Steps one (photo shrinking, home page) and two (shop and product pages) are live.

## Intent

The home, shop and product pages have the new look; the header, the phone menu and the footer still carry the old one. The owner wants the whole site to feel like one shop: the same palette and motion everywhere, plain friendly words, and a WhatsApp chat always one tap away, because every order is finished on WhatsApp.

Success: on a phone, the header is uncluttered, the menu is a pleasure to open and leads straight to the categories and to WhatsApp, and the footer reads like this shop rather than a template.

## Goals

1. **Header** (all customer pages; `Layout` → `Navbar`).
   - Phones (below `lg`): menu button on the left, logo in the middle, bag with its count on the right. Search and sign-in move into the menu.
   - Desktop (`lg` and up): logo left; Home · Shop · About · Contact in the middle with a short warm-brown (`#8B5A2B`) underline under the current page (the light gold `#E2B97F` is too faint on cream); search, wishlist, account (sign-in button when signed out, the existing account dropdown when signed in) and bag on the right.
   - Cream on every page. At the very top of a page it blends into the cream page (no line, no shadow); once scrolled past 40px it becomes `#FAF7F2` at ~90% with a blur and a thin `#E8DFD0` bottom line. (The home page's top is plain cream, not a photo, so a see-through header would look the same as a solid one; `Layout` keeps padding `main` on every page.) *Builder-check call.*
   - The account dropdown keeps its current items (name and email, My Profile, My Orders, My Wishlist, Admin Dashboard for staff, Sign Out) restyled, and now also closes on Escape.
2. **Phone menu.**
   - A cream panel sliding in from the left, full height, over a dimmed page; up to 85% of the screen width (max ~360px).
   - Contents, top to bottom: logo and a close button; a search box (opens the existing search); large Playfair links Home, Shop, About, Contact (current page marked); "Shop by category" — each real category with its count, linking to `/shop?category=<name>`; account links (signed out: Sign in, Create account; signed in: My Profile, My Orders, My Wishlist, Admin Dashboard for staff, Sign Out); at the bottom a full-width "Chat with us on WhatsApp" button.
   - Tapping the search box closes the menu first, then opens the existing search. *Builder-check call.*
   - Closes on: tapping a link, the close button, the dimmed page, Escape, or a route change. While open the page behind does not scroll; keyboard focus moves into the panel and returns to the menu button when it closes; it is a labelled dialog.
   - Categories load once per visit, the first time they are needed, from a category-only query (exact counts at any catalogue size — page through it, since Supabase returns at most 1000 rows per request). Names are trimmed, empty ones skipped, ordered by count then name (the same rules as the home tiles). *Builder-check call.* While loading or if that fails, the category block is simply not shown; nothing else in the menu waits for it.
3. **Footer.**
   - Stays dark brown (`#3B1F0A`).
   - Top band: large Playfair line "Pieces that catch the light." and an "Order on WhatsApp" button.
   - Three short columns: **Shop** — All pieces, then each real category (same data and rules as the menu); **Help** — Shipping, Size guide, FAQs, My orders; **Riris** — Our story, Contact, Privacy, Terms, Cookies.
   - Contact row: WhatsApp, phone, email. The phone number is shown from the same constant as the WhatsApp number (formatted `+234 807 210 5878`), not typed by hand.
   - Bottom line: `© <year> Riris Emporium` — the "Curated for the few" and "Exquisite collections for the modern connoisseur…" copy is removed.
   - No social links (the shop has none yet).
4. **Motion.** Only the existing motion classes and Tailwind `motion-safe:` variants; the menu slide and every hover nudge stop when the visitor turns motion off. Also wrap the step-one TrustLine "Chat with us" hover lift in `motion-safe:` (left over from step one).

## Non-goals

- Cart drawer, checkout, About, Contact, the info pages, login/register and the admin layout (later steps).
- Changing what search, sign-in, sign-out, cart or wishlist do — only where their buttons sit and how they look.
- Social links, newsletter sign-up, language or currency switchers.

## Anti-goals

- A header that covers content or jumps in height when scrolling.
- A menu that traps a phone user (no way to close it) or lets the page scroll underneath.
- Any stock photo, invented claim ("since 2009", "luxury", "24/7"), or text that sounds like a template.

## Constraints

- No new dependencies, no database change, no secrets.
- Palette: browns `#3B1F0A #5D3A1A #8B5A2B #A67B5B`, accent `#E2B97F`, creams `#FAF7F2 #F5F1E8 #E8DFD0 #D4C4A8`; headings Playfair Display.
- Header height stays 64px on phones and 80px on desktop (`Layout` pads `main` by that amount).
- Touch targets at least 44px in the header and menu.
- Every `<img` keeps `loading=` and `decoding="async"` (existing test).
- The WhatsApp link comes from `lib/whatsappCheckout.ts` (`WHATSAPP_URL`, `WHATSAPP_NUMBER`); the email from `lib/contact.ts` (`BUSINESS_EMAIL`).

## Approaches

1. **Restyle in place (chosen).** Keep `Navbar.tsx` and `Footer.tsx` as the entry points, split the phone menu into its own component, and put the category counts and the phone-number formatting in small tested helpers. Smallest change; the rest of the app keeps importing the same components.
2. **A new layout system** (shared header/footer config, a layout per page type). More flexible later, but nothing today needs it and it touches every route.
3. **A third-party menu/drawer component** (the repo ships a `ui/drawer`). It would bring its own look and focus handling, but restyling it to match costs as much as writing the small panel, and its motion would need separate reduced-motion work.

## Decided

- Everything in Goals above, as approved by the owner ("sounds right, no social accounts yet").
- Wishlist on phones lives in the menu (signed in) — the header row has only menu, logo and bag.

## Left to the builder

- Exact spacing, font sizes and icon sizes within the palette and the existing home/shop/product look.
- How the menu traps focus (a small hand-written handler is fine).
- Where the category-count helper lives and how it caches for the visit.
