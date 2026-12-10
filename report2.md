# ঢাকাস্থ কিশোরগঞ্জ উপজেলা সমিতি (kusd2026) — Production (Vercel) বনাম Localhost অডিট ও সমাধান রিপোর্ট (report2.md)

## ১. সারসংক্ষেপ: কেন Localhost-এ কাজ করলেও Vercel প্রোডাকশনে সমস্যা হচ্ছিল?

1. **Read-only ফাইলসিস্টেম ও লোকাল পাথ (`404` সমস্যা):**
   - `lib/dataStore.ts`, `app/api/public/data/route.ts`, `app/admin/page.tsx` এবং `app/constitution/page.tsx`-এ ডিফল্ট বা আপলোড করা গঠনতন্ত্র PDF পাথ হিসেবে `/docs/kusd_constitution_2026.pdf` ব্যবহার করা হচ্ছিল—অথচ `public/docs/kusd_constitution_2026.pdf` ফাইলটি প্রজেক্টে ছিল না এবং Vercel-এর read-only ফাইলসিস্টেমে ব্রাউজার থেকে ফাইল সেভ করা যায় না। ফলে `iframe` প্রিভিউ ও ডাউনলোডে `404 — পাতাটি খুঁজে পাওয়া যায়নি` দেখাচ্ছিল।
2. **Next.js Static Pre-rendering ও Edge Caching:**
   - `app/layout.tsx` এবং একাধিক API রুটে (`clear-data`, `login`, `logout`, `register`, `sms/send`) `export const dynamic = "force-dynamic"` ও `revalidate = 0` না থাকায় Vercel-এ পেজগুলো স্ট্যাটিক (`○ Static`) হিসেবে বিল্ড হচ্ছিল এবং `Cache-Control: no-store` না থাকায় ডেটা পরিবর্তনের পরও পুরোনো ক্যাশ করা ডেটা দেখাত।
3. **শুধুমাত্র ব্রাউজার `localStorage` ও অ-অপেক্ষিত (Fire-and-Forget) ক্লায়েন্ট সেভ:**
   - `lib/siteStore.ts`-এর `updateSettings()` আগে সরাসরি ব্রাউজার থেকে anon key দিয়ে `updateSupabaseSettings()` এবং অ-অপেক্ষিত `syncAdminMutation()` চালাত। ফলে সাধারণ সম্পাদকের নাম, স্বাক্ষরের ছবি বা `"✕ স্বাক্ষর মুছে ফেলুন"` ক্লিক করে সেভ করলেও Supabase-এ সঠিকভাবে সেভ না হয়ে রিফ্রেশ করলে হারিয়ে যেত।
   - `clearAllData()` এবং `/api/admin/clear-data` সব টেবিল মুছলেও `site_settings`-এর `sms_balance`, `stat_members`, `stat_executive`, `stat_donors` ও ক্লায়েন্টের `PAYMENTS_KEY` রিসেট করত না।
4. **লাইভ Supabase স্কিমা ও Storage বাকেট অসামঞ্জস্যতা:**
   - লাইভ Supabase-এ `gallery_items`, `welfare_applications`, `heritage_items` টেবিল এবং `site_settings`-এর কিছু কলাম (`hero_subtitle`, `about_heading`, `about_text_1`, `about_text_2`, `stat_members`, `stat_executive`, `stat_donors`, `stat_unions`, `site_domain`) ও পাবলিক Storage বাকেট `documents` অনুপস্থিত ছিল।

---

## ২. Supabase ডেটাবেজ ও Storage অডিট চেকলিস্ট (Table-by-Table & Column-by-Column)

| টেবিল / বাকেট | স্ট্যাটাস ও প্রয়োজনীয় কলামসমূহ | সিঙ্ক ও RLS অবস্থা |
|---|---|---|
| `members` | `id`, `member_no`, `full_name`, `father_name`, `mother_name`, `date_of_birth`, `permanent_district`, `permanent_upazila`, `permanent_union`, `permanent_village`, `present_dhaka_address`, `dhaka_area`, `profession`, `workplace_designation`, `workplace_address`, `phone`, `email`, `password_hash`, `nid_no`, `blood_group`, `photo_url`, `paper_form_url`, `member_type`, `payment_method`, `trx_id`, `fee_amount`, `status`, `is_offline_entry`, `is_blocked`, `approved_at`, `created_at` | সার্ভার-সাইড `SUPABASE_SERVICE_ROLE_KEY` দিয়ে ইনসার্ট/আপডেট/ডিলিট; পাবলিক এপিআই কেবল `status = 'approved'` ফেরত দেয়। |
| `payments` | `id`, `receipt_no`, `member_id`, `member_name`, `member_no`, `fee_type`, `months_count`, `amount`, `payment_method`, `trx_id`, `sender_number`, `status`, `is_offline`, `note`, `created_at` | `POST /api/register` ও `add_offline_member`-এ তৈরি হয়; `GET /api/admin/data`-এ `pendingMembers`-এর সাথে ম্যাপ হয়। |
| `site_settings` | `id`, `site_title`, `sub_title`, `slogan`, `announcement_ticker`, `hero_headline`, `hero_subheadline`, `hero_subtitle`, `about_heading`, `about_text_1`, `about_text_2`, `contact_address`, `contact_phone`, `contact_email`, `bkash_number`, `stat_members`, `stat_executive`, `stat_donors`, `stat_unions`, `site_domain`, `sms_balance`, `general_secretary_name`, `general_secretary_signature_url`, `constitution_pdf_url`, `offline_collected_amount`, `updated_at` | `003_production_sync_and_storage.sql`-এ সব কলাম ও `id='default'` রো নিশ্চিত; `/api/admin/settings` দিয়ে সেভ হয়। |
| `notices` | `id`, `title`, `slug`, `content`, `category`, `is_pinned`, `published_date`, `status`, `created_at` | Admin CMS -> `/api/admin/data` -> `/api/public/data` |
| `events` | `id`, `title`, `date`, `time`, `venue`, `description`, `status`, `year`, `video_url`, `news_link`, `caption`, `created_at` | Admin CMS -> `/api/admin/data` -> `/api/public/data` |
| `committee_members` | `id`, `name`, `designation`, `committee_type`, `order_index`, `phone`, `email`, `union_name`, `village`, `term`, `bio`, `photo_url`, `created_at` | Admin CMS -> `/api/admin/data` -> `/api/public/data` |
| `constitution_clauses` | `id`, `clause`, `title`, `content`, `order_index` | Admin CMS -> `/api/admin/data` -> `/api/public/data` |
| `union_profiles` | `id`, `name`, `bengali_name`, `bio`, `chairman_name`, `chairman_phone`, `members_json`, `tourist_spots` | Admin CMS -> `/api/admin/data` -> `/api/public/data` |
| `blood_donors` | `id`, `name`, `blood_group`, `current_area`, `phone`, `permanent_union`, `last_donation_date`, `is_available`, `created_at` | Admin CMS -> `/api/admin/data` -> `/api/public/data` |
| `blood_requests` | `id`, `patient_name`, `blood_group`, `hospital_name`, `required_units`, `contact_phone`, `urgency`, `status`, `created_at` | Admin & Public -> `/api/admin/data` -> `/api/public/data` |
| `gallery_items` | `id`, `title`, `event_year`, `category`, `image_url`, `video_url`, `caption`, `news_link`, `date`, `created_at` | `003_production_sync_and_storage.sql`-এ নিশ্চিত |
| `heritage_items` | `id`, `title`, `union_name`, `description`, `image_url`, `video_url`, `category`, `created_at` | `003_production_sync_and_storage.sql`-এ নিশ্চিত |
| `welfare_applications` | `id`, `tracking_id`, `applicant_name`, `phone`, `union_name`, `village`, `category`, `amount_requested`, `description`, `documents_url`, `status`, `created_at` | `003_production_sync_and_storage.sql`-এ নিশ্চিত |
| `sms_logs` | `id`, `recipient_type`, `recipient_target`, `phone_count`, `sample_phone`, `message`, `status`, `sent_at` | `/api/admin/data` (`GET` ও `POST`) |
| Storage: `documents` | পাবলিক বাকেট (`public = true`); ফোল্ডার: `constitution/` (PDF) ও `signatures/` (স্বাক্ষরের ছবি) | `003_production_sync_and_storage.sql` এবং সার্ভার API থেকে অটো-ক্রিয়েট |

---

## ৩. Admin-to-Home ও Public Pages সিঙ্ক ভেরিফিকেশন চেকলিস্ট

- [x] **হোম পেজ ও ব্যানার (`app/page.tsx`, `components/home/HeroSection.tsx`, `FeaturedServices.tsx`, `ContactSection.tsx`, `NewsletterSection.tsx`, `Navbar.tsx`):** `useSiteStore()` + `/api/public/data` (`force-dynamic`, `revalidate = 0`, `Cache-Control: no-store`) থেকে লাইভ `settings`, `members`, `committee`, `donors` লোড হয়।
- [x] **সব ডেটা মুছুন (`app/api/admin/clear-data/route.ts` & `lib/siteStore.ts`):** `members`, `payments`, `notices`, `events`, `committee_members`, `blood_donors`, `blood_requests`, `union_profiles`, `constitution_clauses`, `gallery_items`, `heritage_items`, `welfare_applications`, `sms_logs` ডিলিট করার পাশাপাশি `site_settings`-এর `offline_collected_amount: 0`, `sms_balance: 0`, `announcement_ticker: ""`, `stat_members: "০ জন"`, `stat_executive: "০ জন"`, `stat_donors: "০ জন"` রিসেট করে এবং ক্লায়েন্টের `localStorage` (`PAYMENTS_KEY`-সহ) পরিষ্কার করে।
- [x] **সাধারণ সম্পাদকের নাম ও স্বাক্ষর (`app/api/admin/settings/route.ts`):** Base64 স্বাক্ষর ছবি Supabase Storage (`documents/signatures/`) বাকেট-এ আপলোড করে পাবলিক URL সেভ করে এবং `"✕ স্বাক্ষর মুছে ফেলুন"` -> `"স্বাক্ষর সেটিংস সংরক্ষণ করুন"` করলে Supabase `site_settings`-এ `""` স্থায়ীভাবে সেভ হয়।
- [x] **গঠনতন্ত্র PDF আপলোড ও প্রিভিউ (`app/api/admin/upload-constitution/route.ts`, `app/constitution/page.tsx`):** `documents` বাকেটে `constitution/gothontontro-*.pdf` আপলোড করে `constitution_pdf_url` সেভ করে; অনুপস্থিত থাকলে ভাঙা `404` iframe-এর বদলে পরিষ্কার বার্তা দেখায়।
- [x] **সদস্য তালিকা PDF ডাউনলোড (`app/admin/page.tsx`):** `সকল সদস্য (অনলাইন + অফলাইন)`, `শুধুমাত্র অনলাইন সদস্য` ও `শুধুমাত্র অফলাইন সদস্য` ফিল্টারসহ A4 প্রিন্ট-টু-PDF (৬টি নির্ধারিত কলাম: ক্রমিক নং, সদস্য আইডি নম্বর, নাম, সদস্যের ধরন ও অনলাইন/অফলাইন ব্যাজ, মোবাইল নম্বর, এনআইডি নম্বর)।
- [x] **সদস্য নিবন্ধন ও অপেক্ষমাণ যাচাই (`app/api/register/route.ts`, `app/api/admin/data/route.ts`):** নিবন্ধনের পর সরাসরি `members` (`status = 'pending'`) ও `payments`-এ সেভ হয় এবং `/admin`-এ `"অপেক্ষমাণ আবেদন ও পেমেন্ট যাচাই"` সেকশনে সাথে সাথে প্রদর্শিত হয়।

---

## ৪. পাওয়া বাগ ও প্রয়োগকৃত সমাধানসমূহ (ফাইল অনুযায়ী)

1. **`supabase/migrations/003_production_sync_and_storage.sql` (নতুন):**
   - `site_settings`-এর সকল অনুপস্থিত কলাম ও `default` রো, অনুপস্থিত টেবিল (`gallery_items`, `heritage_items`, `welfare_applications`), RLS পলিসি এবং `documents` পাবলিক Storage বাকেট তৈরি করার idempotent SQL স্ক্রিপ্ট।
2. **`app/api/admin/settings/route.ts` (নতুন):**
   - অ্যাডমিন সেশন যাচাইকৃত সার্ভার এপিআই, যা `site_settings` (`GET`/`POST`) সরাসরি `SUPABASE_SERVICE_ROLE_KEY` দিয়ে আপডেট করে এবং স্বাক্ষরের ডেটা URL-কে `documents/signatures/`-এ আপলোড করে।
3. **`app/api/admin/upload-constitution/route.ts`:**
   - ১৫MB পর্যন্ত PDF `documents` বাকেটে আপলোড করে পাবলিক URL `site_settings.constitution_pdf_url`-এ সংরক্ষণ করে; `force-dynamic` ও `revalidate = 0` যুক্ত।
4. **`app/api/admin/clear-data/route.ts`:**
   - `force-dynamic`, `revalidate = 0`, `Cache-Control: no-store` যুক্ত এবং `scope === "all"`-এ `site_settings`-এর `offline_collected_amount`, `sms_balance`, `announcement_ticker`, `stat_members`, `stat_executive`, `stat_donors` রিসেট করা হয়েছে।
5. **`app/api/admin/data/route.ts` ও `app/api/public/data/route.ts`:**
   - `revalidate = 0` ও `Cache-Control: no-store` হেডার যুক্ত; `/api/public/data`-এ ভাঙা `/docs/kusd_constitution_2026.pdf` ফলব্যাক সরানো হয়েছে; `/api/admin/data`-এ `payments` ও `pendingMembers` ম্যাপ করা হয়েছে।
6. **`app/api/admin/login/route.ts`, `app/api/admin/logout/route.ts`, `app/api/register/route.ts`, `app/api/sms/send/route.ts`, `app/layout.tsx`:**
   - সর্বত্র `export const dynamic = "force-dynamic";` ও `export const revalidate = 0;` যুক্ত করে Vercel-এ স্ট্যাটিক/ISR ক্যাশিং বন্ধ করা হয়েছে।
7. **`lib/supabaseClient.ts` ও `lib/supabaseService.ts`:**
   - Supabase ক্লায়েন্টের `global.fetch`-এ `cache: "no-store"` যোগ করা হয়েছে; `getSupabasePayments()` ও `fetchAdminDashboardData()` যুক্ত করা হয়েছে।
8. **`lib/dataStore.ts` ও `lib/siteStore.ts`:**
   - `defaultSiteSettings.constitutionPdfUrl` খালি স্ট্রিং `""` করা হয়েছে; `updateSettings` সরাসরি `/api/admin/settings`-এ `await` করে সেভ করে; `clearAllData`/`clearSectionData` `PAYMENTS_KEY`-সহ সব `localStorage` কী রিসেট করে।
9. **`app/admin/page.tsx` ও `app/constitution/page.tsx`:**
   - গঠনতন্ত্র PDF আপলোড, স্বাক্ষর সেটিংস সেভ/মুছে ফেলা, অপেক্ষমাণ পেমেন্ট যাচাই, সদস্য তালিকা PDF ডাউনলোড এবং ভাঙা `404` প্রিভিউ রোধ করা হয়েছে।

---

## ৫. বিল্ড ও টাইপ-চেক যাচাইকরণ ফলাফল

- `npx tsc --noEmit`: **Exit code 0** (শূন্য টাইপ ত্রুটি)।
- `npm run build`: **Exit code 0** (সকল পেজ ও এপিআই রুট `ƒ Dynamic` হিসেবে সফলভাবে বিল্ড হয়েছে)।

---

## ৬. প্রোডাকশন (Vercel) ডিপ্লয়মেন্ট ও ভেরিফিকেশন চেকলিস্ট

1. **ধাপ ১ — Supabase SQL Editor-এ SQL রান করুন:**
   - Supabase Dashboard → **SQL Editor → New Query**-তে `supabase/migrations/003_production_sync_and_storage.sql` ফাইলটির সম্পূর্ণ কোড পেস্ট করে **Run** করুন।
2. **ধাপ ২ — Vercel Environment Variables যাচাই করুন:**
   - Vercel Project → **Settings → Environment Variables**-এ নিশ্চিত করুন নিচের সবগুলো ভেরিয়েবল **Production** (এবং Preview)-এ সেট করা আছে:
     - `NEXT_PUBLIC_SUPABASE_URL`
     - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
     - `SUPABASE_SERVICE_ROLE_KEY`
     - `ADMIN_EMAIL`
     - `ADMIN_PASSWORD`
     - `ADMIN_SESSION_SECRET`
3. **ধাপ ৩ — Git Push করুন (`.env.local` ছাড়া):**
   ```bash
   git status
   git add .
   git commit -m "Fix Vercel production sync, Supabase storage uploads, clear-data, and dynamic caching"
   git push origin main
   ```
   *(নিশ্চিত করুন `.gitignore`-এ `.env.local` আছে এবং কোনো সিক্রেট কী গিটে পুশ হচ্ছে না।)*
4. **ধাপ ৪ — লাইভ Vercel সাইটে টেস্ট করুন:**
   - `/admin/login` থেকে লগইন করে **হোম পেজ / সাধারণ সম্পাদকের স্বাক্ষর** পরিবর্তন/মুছে সেভ করুন ও পেজ রিফ্রেশ করে স্থায়িত্ব যাচাই করুন।
   - **গঠনতন্ত্র সিএমএস** থেকে একটি PDF আপলোড করুন এবং `/constitution` পেজে প্রিভিউ ও ডাউনলোড যাচাই করুন।
   - **সদস্য তালিকা PDF ডাউনলোড** বাটনে ক্লিক করে অনলাইন + অফলাইন সদস্যদের A4 PDF যাচাই করুন।
   - প্রয়োজনে **সব ডেটা মুছুন** টেস্ট করে পেজ রিফ্রেশে সব কাউন্টার `০` থাকছে কিনা নিশ্চিত করুন।
