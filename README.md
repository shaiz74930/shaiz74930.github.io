# Image to Text Tool Site — Launch README

Static, deploy-ready tool website. No build step, no server code, no database.
All conversions run in the visitor's browser (Tesseract.js OCR + PDF.js),
so hosting can be any static host and user files are never uploaded.

## Pages
- `/` — Image to Text Converter (primary keyword: image to text, USA)
- `/jpg-to-word/` — JPG to Word / image to word, editable .docx download
- `/png-to-text/` — PNG to Text, paste screenshots with Ctrl+V, transparent PNG handling
- `/pdf-to-text/` — PDF to Text with text-layer extraction + OCR fallback for scanned pages
- `/about/`, `/contact/`, `/privacy-policy/`, `/terms/`, `/disclaimer/` — trust pages
- `404.html`, `sitemap.xml`, `robots.txt`, `favicon.svg`, `manifest.webmanifest`

Phase 2 (intentionally NOT launched yet): handwritten-to-text (needs AI OCR,
basic OCR reads handwriting poorly) and ocr-online (broader head term, add after
the core cluster gains authority). Screenshot-to-text is clustered on the
homepage/PNG page for now.

## BEFORE LAUNCH — replace these placeholders
1. **Brand name:** `PixText` is a placeholder. Replace it everywhere
   (search-and-replace across all files) with the final brand, and swap
   `favicon.svg` for the real logo if desired.
2. **Domain:** `https://example.com` is a placeholder used in canonical tags,
   Open Graph URLs, JSON-LD, `sitemap.xml` and `robots.txt`.
   Replace every occurrence with the real domain (no trailing slash), e.g.
   `https://yourbrand.com`.
3. **Contact email:** `hello@example.com` on `/contact/` and
   `/privacy-policy/` is a placeholder. Replace with a real, monitored inbox.
4. Re-read `/privacy-policy/`, `/terms/` and `/disclaimer/` and adjust for the
   final hosting/analytics/advertising setup (e.g. if AdSense or analytics
   are added, the privacy policy must disclose them).

Quick check after replacing: search all files for `example.com` and `PixText`;
there should be zero matches left.

## Hosting upload
Upload the CONTENTS of this folder (not the folder itself) to the web root:
- Shared hosting (Hostinger etc.): use File Manager or FTP, upload into
  `public_html/`, keeping the folder structure (`jpg-to-word/index.html` etc.).
- Static hosts (Netlify, Vercel, Cloudflare Pages, GitHub Pages): drag-and-drop
  the folder or connect the repo; no build command, publish directory = root.
- Make sure HTTPS is enabled and http:// redirects to https://.
- Confirm clean URLs work: `/jpg-to-word/` should load without `index.html`
  in the address bar (default on all hosts above).
- Set `404.html` as the custom error page if the host does not do it automatically.

## After launch — Google Search Console
1. Create/use a dedicated Google account for this site.
2. Add the property in Search Console (Domain property preferred; verify via
   DNS TXT record at the domain registrar/host).
3. Submit the sitemap: `https://yourdomain.com/sitemap.xml`.
4. Use URL Inspection on `/`, `/jpg-to-word/`, `/png-to-text/`,
   `/pdf-to-text/` and click "Request indexing" for each.
5. Check the Pages report after a few days for indexing errors, and the
   Core Web Vitals report once data appears.
6. Weekly: review Performance report queries/impressions; build the next
   pages around queries the site already appears for.

## SEO notes
- One primary keyword per page with variants clustered on the same page
  (see `~/workspace/seo/keyword-grouping-jpgtotext.csv`). Do not create
  separate pages for near-identical variants (cannibalization).
- December 2026 Google core update rollout runs until ~2026-12-23:
  re-check competitor rankings/positions after it finishes before locking
  any further keyword mapping. Rankings are never guaranteed; first goal is
  entering the top 10 for the homepage cluster, then climbing with the
  supporting pages and genuine editorial links (no PBNs, paid links, or
  profile/comment blasts).
- First ~30 days: publish/maintain consistently, weekly Search Console
  review, fix any indexing/speed issues. Link building after month 1 via
  genuinely useful tools, resource pages and digital PR.

## Technical notes
- OCR: Tesseract.js v5 via jsDelivr CDN; language data downloads on first
  use per language, so first conversion is slower than later ones.
- PDF: PDF.js 3.11.174 via cdnjs; text layer first, OCR fallback per
  scanned page. Limits: 50 pages / 25 MB per PDF; images 5 files / 15 MB each.
- Word export: docx library via jsDelivr, with an editable .doc fallback.
- If a CDN is ever blocked, self-host those three library files and update
  the `<script src>` URLs in the tool pages.

## Language OCR fix (2026-12-17)
- Shared `assets/ocr.js`: one reusable worker per language, visible status
  for every stage including first-time language-data download, automatic
  retry via a fallback language-data CDN, and a timeout with a clear error
  instead of an apparent hang.
- Small images are upscaled and padded before OCR; result box uses
  `dir="auto"` for Urdu/Arabic RTL text; Word export marks RTL paragraphs.
- Tested in Node with Tesseract.js v5: English, Spanish, Hindi and Arabic
  extracted exactly; Urdu in clear Naskh style extracted exactly, while
  Nastaliq-style Urdu remains weak in standard OCR (known limitation).
