# Skyflame Store

Static, multi-page Skyflame storefront + private admin panel (no build step). The public site shows the catalogue and sends order/quote details to WhatsApp. The admin panel manages products, photos, prices, stock, warranties, orders, enquiries and storefront settings.

## Run locally

Serve the folder over HTTP (do not open files as `file://`):

```powershell
cd C:\Users\abdul\Documents\skyflame-store
npx serve . -l 4173
# or: python -m http.server 4173
```

Open `http://127.0.0.1:4173/`.

## Pages

- `index.html` — home (hero, categories, featured carousel, brand sections)
- `shop.html` — catalogue with category/search/sort filters
- `product.html?id=...` — product detail page
- `contact.html` — contact channels, FAQ, quote/order help
- `admin.html` — private back office (hidden, `noindex,nofollow`)

## Admin sign-in (Supabase Auth only)

- Admin login uses **Supabase Auth email + password** only. There is no local/fallback password in site files.
- Sign in with the Supabase Auth user for this project (owner account: `info@skyflame.com`, password managed in Supabase).
- Change password from **Admin → Settings → Security** (updates the Supabase account for every device), or from the Supabase Dashboard (**Authentication → Users**).
- Session is stored in `sessionStorage` (tab session) with idle/expiry protection; sign-out clears the Supabase session.

## Supabase setup (required for real cloud sync)

Frontend config is in `supabase-config.js` (URL + publishable/anon key). The database/storage rules are in `supabase-schema.sql`.

1. In Supabase Dashboard, open **SQL Editor** and run the full contents of [`supabase-schema.sql`](./supabase-schema.sql).
   - Creates tables: `products`, `orders`, `inquiries`, `settings`.
   - Enables RLS and recreates policies.
   - Public visitors can read active products/settings and can **insert** website orders/enquiries (limited by RLS checks). Public visitors cannot read/update/delete orders or enquiries.
   - Authenticated admin users (Supabase Auth) can manage products/orders/enquiries/settings.
   - Creates the public `product-images` storage bucket and admin upload/update/delete policies.
2. In **Authentication → Users**, create/confirm the admin user (email + password).
3. Reload the site. Admin should show **“Synced with cloud”** when connected.

> Important: if `supabase-schema.sql` has not been run, the live DB may reject public order/enquiry inserts with RLS error `42501`. The storefront will still open WhatsApp and keep a local fallback copy, but the order/enquiry will not be stored in Supabase until RLS is fixed.

## How data works

- **Products/settings**: loaded from Supabase when configured; localStorage is used as cache/fallback. Admin edits save to Supabase (and update local cache).
- **Orders/enquiries (admin)**: authenticated admin reads/updates/deletes via Supabase (RLS-protected).
- **Orders/enquiries (storefront visitors)**: submitted as insert-only cloud records (public RLS) and also cached locally as a fallback. WhatsApp message is always generated.
- **Home hero / navbar featured product**: controlled by `settings.heroProductId` (Admin → Settings, or the star button on a product row). The selected product appears in the home hero and the “featured” navbar/footer link.

## Product/photo features

- Per-product fields: name, model, category, price/quote-only, stock, warranty, features/specs, badge, active/featured, image/art.
- Warranty is stored per product (`specs` includes `Warranty`) and shown on cards, quick view and product page.
- Photo upload: images are resized/compressed client-side (max upload size 10 MB) and uploaded to the Supabase `product-images` bucket.
- Photo library: admin can reuse an already uploaded product photo without re-uploading, or delete a photo (removes from bucket when possible and unlinks it from products).

## Orders & enquiries

- Storefront cart checkout creates an order summary and opens WhatsApp to `923278467464` (number comes from settings).
- Custom quote / contact enquiry creates an enquiry record and opens WhatsApp.
- Admin can review orders/enquiries, change status/payment, add internal notes, export CSV, and record manual phone orders.

## Backups

- Admin → Settings → Backup & data can export/import JSON backups.
- Backups contain local admin-side data (products/orders/enquiries/settings as stored locally). Treat backup files as sensitive.
- Reset/import/erase actions affect local browser data; cloud data remains authoritative for synced records unless you explicitly delete/change them in admin.

## Deploy

- This is a static site: deploy the whole `skyflame-store` folder.
- **GitHub Pages:** works for static files (`.nojekyll` included). GitHub Pages does **not** support custom security headers; use Cloudflare/Netlify/Vercel in front if you need CSP/headers.
- **Netlify:** `_headers` is included.
- **Vercel:** `vercel.json` headers are included.
- After deploy, confirm Supabase Auth URL/config allows your production domain if needed.

## Static-site limits (honest)

- This is a static frontend (HTML/CSS/JS). There is no custom server-side API.
- Security depends on Supabase Auth + RLS + storage policies. Never put service-role keys in frontend files.
- Public insert policies for orders/enquiries are intentionally narrow (`pending/unpaid/website` for orders, `new/website` for enquiries) but still public by design so visitors can submit.
- LocalStorage is browser-specific; clearing site data removes local cache/fallback copies.
- WhatsApp sending is a `wa.me` link handoff (the user sends the message in WhatsApp).

## Files of interest

- `config.js` — default catalogue/settings seed
- `store.js` — local store + cloud sync/cache logic
- `cloud.js` — Supabase client, Auth, storage, table CRUD
- `app.js` — storefront UI/cart/checkout/search
- `admin.js` / `admin.html` — admin UI
- `supabase-schema.sql` — DB tables + RLS + storage policies
- `supabase-config.js` — Supabase URL/publishable key
