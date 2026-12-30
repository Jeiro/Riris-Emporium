# Engraving text with live preview — what I need to decide with the owner

Status: investigated, not built. The live preview is easy; carrying the text safely through
the order is not, and three answers change what gets built.

## What the shopper would see
On an engravable product: a text box ("Name to engrave", letter counter), the text drawn live
over the product photo in a script font, the text repeated in the cart, at checkout, in the
WhatsApp message and on the staff order screen.

## Why it is more than a text box
Orders are saved by `riris_create_pending_order`, which is deliberately strict:
- each item line may only contain `productId` and `quantity` (anything else is refused);
- lines for the same product are merged into one line (`group by productId`);
- `order_commit_check` refuses an order whose item list differs from its `order_items` rows.

So two engraved necklaces with different names would be merged into one line and the names
lost. Engraving needs: a new optional `engraving` field per line, lines keyed by product
**and** engraving, an `engraving` column on `order_items`, the integrity check and the order
receipt updated, the cart keyed the same way, and staff/WhatsApp text showing it. All of it
can be built and tested on the local copy of the database first, like the cancel feature.

## Questions for the owner
1. **Which products can be engraved?** (Proposal: a per-product setting "Engraving: off /
   up to N letters" on the staff product form; today only the engraved necklace.)
2. **Limits:** how many letters, and which characters? (Proposal: up to 12, letters, numbers,
   spaces, `& . ' -`, no emoji.)
3. **Price:** is engraving included in the product price, or an extra charge?
4. **One name per piece?** If someone orders 2 engraved necklaces, can each have a different
   name? (Proposal: yes; each different name becomes its own order line.)
5. **Preview font:** match the real engraving style? A photo of a finished piece would help
   me pick the closest font.
