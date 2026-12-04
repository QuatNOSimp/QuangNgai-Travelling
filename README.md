# QUẢNG NGÃI TOURISM - Giai đoạn 1: Nền tảng giao diện

Website quảng bá du lịch **tỉnh Quảng Ngãi mới** (bao gồm khu vực Kon Tum trước đây,
sau sắp xếp đơn vị hành chính 2025). Giai đoạn 1 hoàn thiện **trang chủ 9 section**,
**SPA router**, **design system**, **hệ thống animation** và **responsive** -
nền tảng để phát triển Google Maps, Supabase Auth, cửa hàng đặc sản và Gemini AI
ở các giai đoạn sau mà không phải viết lại.

> Thương hiệu "QUẢNG NGÃI TOURISM" và logo là **TEMP** (tạm thời).
> Hình ảnh hiện dùng URL Unsplash **có chú thích "ảnh minh họa"** - không khẳng định
> chụp đúng địa danh; sẽ thay bằng tư liệu chính thức. Ảnh lỗi tự động fallback
> về placeholder SVG thiết kế riêng.

## 1. Công nghệ & thư viện

| Thư viện                | Phiên bản | Vai trò                                                          |
| ----------------------- | --------- | ---------------------------------------------------------------- |
| Vanilla JS (ES Modules) | -         | Toàn bộ giao diện, không framework                               |
| Vite                    | ^5.4.8    | Dev server + build (không phải framework UI)                     |
| anime.js                | ^3.2.2    | Chữ hero, stagger, menu, modal, toast, page transition           |
| three.js                | ^0.160.0  | Visual 3D trang trí hero (lazy-load, tự tắt trên mobile/máy yếu) |
| Font Awesome Free       | ^6.5.2    | Icon (self-host qua npm, không CDN)                              |
| Google Fonts            | -         | Playfair Display + Be Vietnam Pro (đủ dấu tiếng Việt)            |

## 2. Cài đặt & chạy local

```bash
npm install
npm run dev        # http://localhost:5173
```

Build & xem thử bản production:

```bash
npm run build      # xuất ra dist/
npm run preview    # http://localhost:4173 (SPA fallback hoạt động như production)
```

Yêu cầu: Node.js >= 18.

## 3. Deploy Vercel

**Cách 1 - Dashboard:** Import repo → Framework preset: **Vite** →
Build command `npm run build`, Output `dist` → Deploy.

**Cách 2 - CLI:**

```bash
npm i -g vercel
vercel        # preview
vercel --prod # production
```

`vercel.json` đã cấu hình:

- Rewrite `"/((?!api/).*)"` → `/index.html`: mọi route SPA (`/explore`, `/map`, …)
  refresh/deep-link đều hoạt động.
- **Loại trừ `/api/*`** khỏi rewrite - serverless functions tương lai không bị
  nuốt nhầm về index.html.
- Cache immutable 1 năm cho `/assets/*` (file build đã hash).

## 4. Cấu trúc & kiến trúc

- **Một file HTML duy nhất** `index.html`. Mọi trang render bằng JS module.
- `core/router.js`: History API, lazy-load từng page (`import()`), token chống đua,
  page transition, khôi phục cuộn khi back/forward, 404 riêng, cập nhật title/meta.
- **Vòng đời page:** mỗi page export `{ title, description, render(ctx), mount(root, ctx) }`;
  `mount` trả về hàm dispose - router gọi trước khi thay DOM để dọn sạch
  listener / observer / animation / WebGL (không rò rỉ bộ nhớ).
- `core/state.js`: store pub/sub tối giản + cấu hình thương hiệu; nội dung trang chủ
  tách riêng ở `data/homepage.json` (sau này thay bằng Supabase rất dễ).
- `components/*`: navbar, footer, modal (focus trap), toast, các card tái sử dụng.
- `animations/*`: page-transition, scroll reveal + parallax + counter, three-scene.
- CSS tách 8 file theo trách nhiệm; token màu/typography ở `variables.css`.
- Alias import: `@js`, `@css`, `@img`, `@data` (khai báo trong `vite.config.js`).

### Thêm một route mới (giai đoạn sau)

1. Tạo `assets/js/pages/ten-trang.js` export `{ title, render, mount }`.
2. Đăng ký trong `ROUTES` của `core/router.js`.
3. (Tuỳ chọn) thêm vào `NAV_LINKS` trong `core/state.js`.

## 5. Hình ảnh

- Nguồn ảnh: Unsplash CDN, khai báo tập trung trong `data/homepage.json`
  (`image.id` hoặc `image.src`). Mỗi ảnh có alt tiếng Việt + nhãn "ảnh minh họa".
- Thay ảnh thật: đưa file vào `assets/images/...`, đổi `id` → `src` trong JSON
  (helper `imgTag` hỗ trợ cả hai), hoặc import để Vite hash & tối ưu.
- Ảnh tải lỗi → tự thay bằng `assets/images/placeholder.svg` (thiết kế riêng).

## 6. Hiệu năng & truy cập

- Preload + `fetchpriority="high"` ảnh hero; `loading="lazy"` mọi ảnh dưới fold;
  srcset 3 cỡ; `auto=format` (WebP/AVIF theo trình duyệt).
- three.js là **chunk lazy riêng**, chỉ khởi động sau first paint qua
  `requestIdleCallback`, DPR ≤ 1.75, tạm dừng khi khuất/ẩn tab, dispose đầy đủ;
  mobile / máy yếu / `prefers-reduced-motion` → bỏ qua, nền CSS vẫn đẹp.
- Skip-link, focus-visible, aria-current, focus trap modal/menu, toast aria-live,
  nút cảm ứng ≥ 44px, tương phản chữ/nền được kiểm soát bằng token.
- `prefers-reduced-motion` được tôn trọng ở cả CSS lẫn JS.

## 7. Phạm vi giai đoạn

**Đã hoàn thành (GĐ1):** trang chủ 9 section đầy đủ nội dung; navbar trong suốt →
blur + mobile menu; SPA 8 route + 404 + back/forward + deep link; lọc Đông/Tây +
tìm kiếm ở Khám phá; lọc nhóm ở Đặc sản; modal chi tiết điểm đến & lịch trình theo
ngày; modal đăng nhập (giao diện); toast; scroll reveal / parallax / counter /
marquee / page transition; responsive 360 → 1440+.

**Để dành giai đoạn sau (KHÔNG triển khai ở GĐ1):** Google Maps API & marker thật
(GĐ2), Supabase Auth / đăng nhập Google thật (GĐ2), lưu địa điểm & lịch trình (GĐ2),
database, giỏ hàng / giá / thanh toán (GĐ3), Web3Forms (GĐ3), Gemini chatbot thật
(GĐ4), QR chuyển khoản, hệ thống dịch thuật Anh-Việt đầy đủ.

Các chức năng chưa mở đều có **trạng thái placeholder trung thực** và phản hồi
toast rõ ràng - không mô phỏng giao dịch, không nút chết, không `href="#"`.

## 8. Biến môi trường

Xem `.env.example`. GĐ1 không cần `.env`. Tuyệt đối không đưa API key bí mật
(Gemini) vào frontend - key đó chỉ dùng phía server `/api` ở GĐ4.
