# QUẢNG NGÃI TRAVELLING

Website du lịch tỉnh Quảng Ngãi mới (sáp nhập Kon Tum từ 01/07/2025) —
biển đảo phía Đông, đại ngàn phía Tây. SPA thuần HTML/CSS/JS, hash routing,
Supabase Auth, MapLibre GL, chatbot AI qua proxy server. Từ Phase 1 là
Progressive Web App cài được, có offline fallback.

> Thương hiệu/logo hiện là TEMP. Ảnh địa điểm đang hotlink từ nguồn công khai
> (có chú thích minh họa); sẽ thay bằng tư liệu chính thức.

## 1. Công nghệ

- Vanilla JS ES6+ (classic scripts, KHÔNG framework, KHÔNG build step)
- Supabase (Auth PKCE + profiles + Storage avatars) qua CDN UMD
- MapLibre GL 4.7.1 (unpkg) + OpenFreeMap Liberty tiles + OpenRouteService
- Gemini qua Vercel Serverless Function `/api/chat` (key chỉ ở server)
- Web3Forms (liên hệ + đơn hàng), VietQR (QR chuyển khoản), GTranslate
- PWA: manifest + Service Worker vanilla (không Workbox)

## 2. Cấu trúc

- `index.html` — entry duy nhất, nạp css/_ và js/_ theo thứ tự
- `js/` — core (app, app-config, navigation/router, events, store, ui),
  auth (auth, auth-ui, account), map (map-_), AI (ai-_, assistant\*),
  commerce (cart, checkout, contact), pages (home/explore/shop/...)
- `css/` — 33 file theo trách nhiệm; token ở variables.css
- `data/` — core/destinations/itineraries/culture/products (.json)
- `api/config.js` — phát cấu hình PUBLIC (không chứa secret)
- `api/chat.js` — proxy Gemini (giữ key server-side)
- `sw.js`, `manifest.webmanifest`, `offline.html`, `icons/` — PWA
- `script.js`, `style.css`, `data.json` — DI SẢN, không được nạp (chờ duyệt xóa)

## 3. Chạy local

Không cần npm install. Cần máy chủ tĩnh (fetch JSON không chạy qua file://):
npx serve . # hoặc: python -m http.server 8080
Lưu ý: `/api/config` và `/api/chat` là Vercel Functions — chạy local thuần tĩnh
sẽ không có key/cấu hình. Để test đầy đủ: `npx vercel dev`.
Service Worker chỉ hoạt động trên HTTPS hoặc localhost.

## 4. Biến môi trường (Vercel → Settings → Environment Variables)

- SUPABASE_URL, SUPABASE_ANON_KEY (public, phát qua /api/config)
- ORS_API_KEY, WEB3FORMS_ACCESS_KEY (public theo mô hình dịch vụ)
- GEMINI_API_KEY (BÍ MẬT — chỉ api/chat.js đọc)
- GEMINI_MODEL (tùy chọn, mặc định gemini-3.1-flash-lite)
- CHAT_ALLOWED_ORIGINS (tùy chọn, CSV origin phụ cho /api/chat)
  Không commit .env / config.js thật (đã .gitignore). Xem config.example.js.

## 5. Deploy Vercel

Import repo → preset "Other" (không build command, output thư mục gốc).
Hash routing nên KHÔNG cần rewrite SPA. Thư mục api/ tự thành Functions.
Đặt đủ env trước khi deploy.

## 6. PWA & Service Worker

- Manifest: manifest.webmanifest (standalone, icon 192/512/maskable).
- SW đăng ký trong js/pwa.js SAU sự kiện qn:app-ready, chỉ secure context,
  không đăng ký trong Capacitor (guard window.Capacitor).
- Cài đặt: nút riêng và banner dùng beforeinstallprompt; iOS dùng hướng dẫn
  Safari → Share → Add to Home Screen. Trạng thái đóng được nhớ 7 ngày.
- Cập nhật: SW mới chờ tabs đóng; banner cho phép người dùng cập nhật chủ động.
- Phiên bản cache: hằng số VERSION trong sw.js — NGUỒN DUY NHẤT.
  Mỗi lần phát hành thay đổi asset, TĂNG VERSION để dọn cache cũ.
- Cache: precache (offline.html, manifest, icon) · runtime (CSS/JS,
  stale-while-revalidate) · images (cache-first, giới hạn 60) ·
  data JSON (network-first + fallback, giới hạn 10) · HTML (network-first).
- KHÔNG cache: POST, /api/\*, Supabase, Gemini, ORS, Web3Forms, VietQR,
  map tiles, mọi request cross-origin (CDN, fonts, ảnh remote).
- Cập nhật: SW mới chờ tabs đóng (không ép reload); có bản mới → toast
  "tải lại khi thuận tiện" (1 lần/phiên). Không vòng lặp reload.

## 7. Offline

- Lần đầu cần mạng. Sau đó: mở lại app offline dùng HTML/assets/data đã cache;
  mất mạng khi chưa cache gì → offline.html.
- GIỚI HẠN: bản đồ KHÔNG offline đầy đủ (tiles không cache hàng loạt —
  điều khoản nhà cung cấp + dung lượng). Chỉ đường ORS, đăng nhập, chatbot,
  đặt hàng, dịch GTranslate cần mạng. Offline map thật sự để Phase 4 (PMTiles).

## 8. Gemini backend

Frontend (js/ai-api.js + nhánh buildOwn của assistant-patch.js) → POST /api/chat
→ Gemini. Body giữ shape generateContent (contents/systemInstruction/
generationConfig); server whitelist trường, giới hạn 64KB, rate-limit theo IP
(best-effort per-instance), timeout 25s, không log key/nội dung, không trả
stack trace. Response passthrough shape Gemini để UI không đổi.

## 9. Kiểm thử PWA

DevTools → Application: Manifest (installable), Service Workers (activated),
Cache Storage (qnt-pwa-\*). Lighthouse chế độ Incognito + PWA.
Network tab: chatbot chỉ gọi /api/chat, KHÔNG còn generativelanguage.googleapis.com.
Offline: DevTools → Network → Offline → reload.
Xóa cache khi dev: Application → Clear storage → Clear site data, hoặc
tăng VERSION trong sw.js. KHÔNG sửa cache thủ công trong code.

## 10. Chuẩn bị Capacitor (Phase 2)

SW tự tắt khi window.Capacitor tồn tại. Hash routing + đường dẫn tương đối
đã sẵn sàng cho WebView. Việc còn lại Phase 2: adapter nạp config (thay
/api/config tuyệt đối), OAuth Google qua Browser plugin + deep link,
vendor CDN local, GPS/Share/back-button native. KHÔNG tích hợp trong Phase 1.

## 11. Mobile app experience (Phase 2)

- Bottom navigation đồng bộ active-state và route detail.
- Safe area cho màn hình, modal, map route và drawer.
- Modal mobile dùng bottom-sheet; drawer giỏ hàng có focus trap và
  `aria-hidden`/`inert`.
- Bottom sheet bản đồ đồng bộ `aria-expanded`, ẩn bottom navigation khi sheet
  hoặc route panel đang mở.
- Map stage dùng dynamic viewport trên mobile; touch target tối thiểu 44px.
- `mobile-app.js` đồng bộ route và trạng thái sheet, không thay đổi router.
