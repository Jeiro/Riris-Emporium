# Redesign step four: bag, checkout, About and Contact

Riris Emporium, direction A ("Shimmer showcase"), step four. Steps one to three (home, shop, product, header, phone menu, footer) are live.

## Intent

The owner asked to "keep working till everything is done and ready for deployment and use" and to finish by checking the whole flow from login to placing an order. The pages a buyer passes through last — the bag (drawer and page) and checkout — and the two story pages (About, Contact) still have the old look. Worse, the About page makes claims that are not true for this shop ("Founded in 2009", "50K+ Happy Customers", "500+ Brand Partners", "15+ Years", "sustainable sourcing") and, like the bag page, uses stock photos. A buyer who reads those numbers may take them at face value.

Success: the last steps of buying look like the rest of the shop and are calm and clear on a phone; nothing on the site claims something the owner has not said; the way orders are saved and handed to WhatsApp is untouched.

This design was written without a question round: the owner handed over the remaining work. Every choice below is the builder's call, marked as such where it matters, for the owner to correct.

## Goals

1. **Bag drawer** (opens from the header's Bag button).
   - Title "Your bag (n)"; close button "Close bag".
   - Each line: the photo, or the cream block with the product's initial when there is no photo or it fails to load (same as the product card — never a stock or placeholder image); name (links to the product page and closes the drawer); unit price; quantity − / + (labelled "Decrease quantity of X" / "Increase quantity of X", 44px); "Remove X from bag" (44px); line total.
   - Summary: "Items total" (and subtotal/discount lines when a discount applies, as today); the note "Delivery is arranged with you on WhatsApp."; primary button "Go to checkout"; secondary "Keep shopping".
   - Empty: "Your bag is empty" + "Browse pieces" (to /shop). Signed-out: "Sign in to see your bag" + "Sign in" (as today, to /login returning to /cart). Loading and error states as today, restyled.
   - Behaviour: a labelled dialog (`aria-label="Your bag"`, `aria-modal`); focus moves to the close button on open and back to the header Bag button on close; Escape, the backdrop and the close button close it; page scroll is locked while open and restored to its previous value; slide/fade only under `motion-safe:`; closes by itself if a page change happens.
2. **Bag page** (/cart).
   - Header "Your bag" with "n pieces"; the same line layout as the drawer, roomier; summary card with "Items total", the WhatsApp delivery note and "Go to checkout"; "Keep shopping" link.
   - Empty state as in the drawer. Stock-photo fallback removed.
3. **Checkout** — look and wording only.
   - Page title "Checkout"; a short explainer card (same text as today); sections "Delivery details" (was "Shipping Information") and "Payment"; field labels readable (sentence case, 13–14px, `#5D3A1A`, required fields marked with "(required)" text rather than only "*"); order summary card with line photos/initials, "Items total" and the WhatsApp delivery note; the submit button keeps its current labels and states.
   - **Unchanged:** every field `id`/`name`, validation, the submit handler, saved-order and draft behaviour, the messages it shows, the WhatsApp link handling.
4. **About** — honest content only.
   - Hero: eyebrow "ABOUT RIRIS", heading "Jewellery chosen with care, ordered on WhatsApp.", one short paragraph: Riris Emporium is a jewellery shop in Nigeria; each piece shows whether it is in stock; every order is confirmed personally on WhatsApp and delivery is arranged with the buyer.
   - Reuse the home page's live sections: category tiles with real photos and counts, "How ordering works", and the TrustLine.
   - Removed: all statistics, "Founded in 2009", "15+ Years", brand partners, sustainability and innovation claims, stock photos, the dark patterned hero.
   - A note for the owner (not on the page): send your own story and it can be added.
5. **Contact.**
   - Hero in the cream style: "Talk to us"; WhatsApp first as the fastest way (button "Message us on WhatsApp"), then phone (from the WhatsApp number constant, formatted) and email; the existing "prepare an email" form kept as the secondary option with its exact behaviour (draft, open email app, copy draft).
6. **Leftovers from earlier steps folded in.**
   - Adding to the bag from the product page stores `''` (not `/placeholder-product.jpg`, a file that does not exist) when there is no photo; the search results use the initial block instead of the missing placeholder.

## Non-goals

- Changing cart, checkout, order-saving or WhatsApp logic, prices, stock rules or validation.
- Login/register, profile, orders, wishlist and the info pages (FAQ, Shipping, Size guide, Privacy, Terms, Cookies) — a later step.
- Writing the owner's real story (only the owner can).

## Anti-goals

- Any claim, number or date the owner has not given.
- A stock photo or a broken-image icon anywhere a buyer looks.
- A checkout that behaves differently from today.

## Constraints

- No new dependencies, no database change, no secrets.
- Palette: browns `#3B1F0A #5D3A1A #8B5A2B #A67B5B`, accent `#E2B97F`, creams `#FAF7F2 #F5F1E8 #E8DFD0 #D4C4A8`; headings Playfair Display. Small text on cream uses `#8B5A2B` or darker (`#A67B5B` on cream is below WCAG AA for small text).
- Touch targets at least 44px. Every transition/animation `motion-safe:`.
- Every `<img` keeps `loading=` and `decoding="async"`.
- WhatsApp links from `lib/whatsappCheckout.ts`; email from `lib/contact.ts`; phone via `formatNgPhone` from `lib/siteNav.ts`.
- Existing tests keep passing unchanged (the cart/checkout/contact logic lives in tested `lib/` files).

## Approaches

1. **Shared bag line + restyle in place (chosen).** One `BagLine` component used by the drawer, the page and (read-only) the checkout summary; pages restyled in place; About rebuilt from the home page's existing sections. Least new code, one look for every bag line, no logic moves.
2. **Restyle each page separately.** Simpler per file but three copies of the line markup drift apart — the reason the drawer and page differ today.
3. **Merge the drawer and the bag page into one.** Fewer screens, but it changes how the header and the "returning to /cart after sign-in" flow work — outside a visual step.

## Decided (builder's calls, for the owner to correct)

- The word "bag" everywhere a buyer sees it (header, product page and card already say "bag").
- About's copy as written above; no photo of the owner or the shop (none exists in the project).
- Contact leads with WhatsApp because orders finish there.
- *Final-review call:* About no longer says "the pieces on this site are the ones in stock" (the shop also lists sold-out pieces); it says "Each piece shows whether it is in stock."

- *Builder-check call:* the checkout explainer keeps both of today's texts, switched on the same condition (`mainStore || savedOrderConfig.enabled`); the payment card keeps its wording ("Bank transfer via WhatsApp" / "Our team sends the final total and bank account details on WhatsApp"); only its heading becomes "Payment".
- *Builder-check call:* Contact shows the number under the label "WhatsApp" (not "Call") — it is not known that the number takes voice calls.
- *Builder-check call:* the drawer returns focus to whatever element had focus when it opened (captured on open), not a shared ref.
- *Builder-check call:* the no-photo block shows `initialOf(item.name)` from `lib/productCardView.ts`.
- *Builder-check call:* About's category tiles use the home page's `categoryTiles()` over `productService.getProducts({ limit: 100 })` (the same sample the shop chips use); while loading or on failure the tiles section is simply not shown.
- *Builder-check call:* no existing test asserts on these pages' markup (checked: no test mentions their headings or files), so the new look is pinned by new source tests plus unit tests for the new `lib/` helpers.

## Left to the builder

- Spacing, sizes and icon choice within the palette and the home/shop/product look.
- How `BagLine` takes its handlers (props), as long as the drawer, page and checkout share it.
