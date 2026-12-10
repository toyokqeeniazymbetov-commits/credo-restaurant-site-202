# Структура проекта (этапы 1–2)

```
credo-restaurant/
├─ migrations/001_init.sql      схема БД (25 таблиц)
├─ db/seed/
│  ├─ menu.json                 13 категорий, 75 блюд (включая черновики)
│  ├─ packages.json             3 банкета, 2 садақа, 2 зала
│  └─ base.json                 этажи/балкон, 12 галерей, контакты
├─ scripts/
│  ├─ migrate.mjs  seed.mjs  create-owner.mjs  verify-seed.mjs
├─ src/
│  ├─ app/ (layout.tsx с Manrope, globals.css с палитрой, page.tsx — временная)
│  └─ lib/ (db.ts, env.ts)
└─ package.json, tsconfig.json, next.config.ts, postcss.config.mjs, .env.example, .gitignore
```
Следующие этапы добавят `src/app/(site)`, `src/app/admin`, `src/app/api`, `src/components`.

## Этап 3 (дизайн и главная)
- `src/app/(site)/layout.tsx`, `page.tsx` — публичный сайт, данные из БД (динамически).
- `src/components/site/` — Header, Hero, HeroTitle (Anime.js), PopularDishes, MenuCategories, About, PackageCards, PhotoGrid, Contacts, Footer, Section, SmartImage, Logo.
- `src/lib/` — queries.ts (запросы с безопасной обработкой ошибок), nav.ts, contact.ts, format.ts.
- Новые ключи настроек (seed): hero_title, hero_text, hero_image_url, about_text, logo_light_url, logo_dark_url.

## Этап 4 (меню)
- `migrations/002_whatsapp_number.sql` — номер WhatsApp (не затирает уже заданное значение).
- `src/app/(site)/menu/page.tsx` — страница меню; `src/components/menu/` — MenuBrowser (поиск, чипы категорий, подсветка раздела), DishCard, DishDialog (галерея фото, состав), AddToCartSlot (заглушка под корзину, этап 8).
- `src/lib/menu.ts` — публичный запрос (только published); `src/lib/menu-logic.ts` — чистая логика и типы; `scripts/test-menu.mjs` — тесты (`npm run test:menu`).

## Этап 4.5 (авторизация и основа админ-панели)
- `migrations/003_auth.sql` — журнал попыток входа.
- `src/lib/auth/` — permissions (роли), tokens, password(+policy), throttle, redirect (safeNext), session, guard (requireUser/requirePermission/actionUser), audit, actions (login/logout).
- `src/middleware.ts` — быстрый редирект без cookie (не защита). Реальная проверка: в каждой странице и действии.
- `src/lib/admin-nav.ts` — единый реестр разделов админки (ready / soon). Новые функции подключаются сюда.
- `src/app/admin/login` — вход; `src/app/admin/(panel)/` — защищённая часть: layout с AdminShell, dashboard, `[section]` (заглушки «В разработке»), users, account.
- `scripts/test-auth.mjs` — тесты (`npm run test:auth`).

## Этапы 5–6 (категории и блюда в админ-панели)
- Страницы: `admin/(panel)/categories` (список, new, [id], [id]/delete), `admin/(panel)/menu` (список с фильтрами и массовыми действиями, new, [id]), `admin/(panel)/preview/{category,dish}/[id]`.
- Действия (все проверяют роль на сервере): `categories/actions.ts`, `menu/actions.ts`.
- `src/lib/admin/`: parse (проверка форм), util, flash, menu-db (запросы и предпросмотр). `src/lib/slug.ts`, `src/lib/restricted.ts` (алкоголь: онлайн-заказ запрещён).
- Тесты: `scripts/test-admin.mjs` (`npm run test:admin`). Общий запуск: `npm test`.
- Новых миграций нет: используется схема этапа 2.

## Этап 7 (фотографии и запрет 18+)
- `migrations/004_age_restriction.sql` — защищённый признак `is_age_restricted` (категории, блюда), триггеры, блокировка в `order_items`.
- `src/lib/photo-rules.ts`, `orderable.ts`, `image-client.ts`; `src/lib/admin/photo-actions.ts`, `media.ts`.
- `src/app/api/admin/photos/upload/route.ts` — выдача токена загрузки в Vercel Blob.
- `src/components/admin/PhotoManager.tsx`; страницы блюда/категории (фото/обложка), `admin/(panel)/dish-photos`.
- Тесты: `scripts/test-photo.mjs`.

## Этап 8 (корзина и заказы)
- `src/lib/orders/` — parse, pricing (расчёт только по БД), status, whatsapp (сообщение из сохранённого заказа), db (создание заказа в транзакции), actions (placeOrder/quoteCart/markWhatsappOpened).
- `src/lib/cart-logic.ts`, `src/components/cart/` (CartProvider с сохранением в браузере, CartView, CartLink, WhatsappButton), `AddToCartSlot`.
- Страницы: `/cart`, `/order/[id]`; админка: `orders`, `orders/[id]`, `order-history`.
- Тесты: `scripts/test-orders.mjs`. Новых миграций нет.

## Этапы 9–19 (завершение проекта)
- Настройки сайта: `src/lib/admin/settings-parse.ts`, `settings-actions.ts`; страницы `contacts`, `whatsapp`, `settings`, `hours`, `design`, `brand`.
- Общая система фото: `src/lib/photo-rules.ts`, `src/lib/admin/photo-config.ts`, `photo-actions.ts`, `photos-db.ts`, `PhotoManager`.
- Бронирования: `src/lib/bookings/*`, страницы `/booking`, `/events`, статусы `/booking/[id]`, `/events/[id]`; админка: этажи, кабинки, бронирования, календарь, банкеты, садақа, предложения.
- Telegram: `src/lib/telegram.ts`, `src/lib/notify-text.ts`, раздел «Telegram».
- Галереи: `/gallery`, раздел «Галереи». Dashboard: заказы, выручка, популярные блюда, график.
- Проверки: `scripts/check-imports.mjs`, `scripts/test-venue.mjs`.
