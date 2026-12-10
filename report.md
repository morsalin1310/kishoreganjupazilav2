# kusd2026 প্রজেক্ট ও Supabase ডেটাবেজ অডিট ও মেরামত রিপোর্ট

## ১. অডিটে পাওয়া ত্রুটিসমূহ (Errors Found)

### (ক) লাইভ Supabase ডেটাবেজ স্কিমা সমস্যা (`supabase/schema.sql` বনাম লাইভ DB)
- **৩টি টেবিল লাইভ Supabase-এ অনুপস্থিত** (REST API-তে `404` schema cache error আসে):
  1. `gallery_items`
  2. `welfare_applications`
  3. `heritage_items`
- **`site_settings` টেবিলে অনুপস্থিত কলামসমূহ:**
  `hero_subtitle`, `about_heading`, `about_text_1`, `about_text_2`, `stat_members`, `stat_executive`, `stat_donors`, `stat_unions`, `site_domain`
- বাকি ১০টি টেবিল (`members`, `payments`, `committee_members`, `notices`, `events`, `union_profiles`, `blood_donors`, `blood_requests`, `constitution_clauses`, `sms_logs`) লাইভ ডেটাবেজে বিদ্যমান এবং `.env.local`-এর Supabase Key-গুলো (`200 OK`) সক্রিয় রয়েছে।

### (খ) কোডবেজে রেজিস্ট্রেশন ও অ্যাডমিন সিঙ্ক না হওয়ার কারণ
1. আগে কোনো `/api/register` সার্ভার এপিআই রুট ছিল না। `app/register/page.tsx` সরাসরি ক্লায়েন্ট-সাইড `registerMember()` (`lib/siteStore.ts`) কল করে `localStorage`-এ ডেটা রাখত এবং `insertSupabaseMember().catch(() => {})` দিয়ে Supabase এরর লুকিয়ে রেখে UI-তে ভুয়া সফলতা দেখাত।
2. `insertSupabaseMember` রেজিস্ট্রেশনের সময় `payments` টেবিলে কোনো রেকর্ড তৈরি করত না এবং PostgreSQL `UUID` কলামের বদলে `"pending-..."` ধরনের স্ট্রিং আইডি ব্যবহার করত—ফলে `approve` বা `reject` কুয়েরি ডেটাবেজে ব্যর্থ হতো।
3. `lib/siteStore.ts`-এর `refreshData()` কেবল `allMembers.length > 0` হলেই স্টেট আপডেট করত, এবং `app/admin/page.tsx`-এ `comm-...`, `not-...`, `ev-...`, `her-...`, `gal-...` ধরনের নন-UUID আইডি তৈরি হতো।
4. `lib/supabaseService.ts`-এর `getSupabaseSettings()`-এ হার্ডকোডেড স্ট্যাটস/ব্যালেন্স ফলব্যাক ছিল এবং `site_settings`-এ নতুন কলামগুলো না থাকা অবস্থায় সেভ করলে পুরো আপডেট ব্যর্থ হতো।

---

## ২. প্রয়োগকৃত সমাধানসমূহ (Fixes Applied)

1. **`app/api/register/route.ts` (নতুন সার্ভার-সাইড রেজিস্ট্রেশন এপিআই):**
   - `getSupabaseAdminClient()` (`SUPABASE_SERVICE_ROLE_KEY`) ব্যবহার করে সরাসরি সার্ভার থেকে ডেটাবেজে ইনসার্ট করা হয়েছে।
   - বাংলা তারিখের অঙ্ক `YYYY-MM-DD` ফরম্যাটে নরমালাইজ করা হয়েছে।
   - ডুপ্লিকেট মোবাইল নম্বরের জন্য `409` চেক যোগ করা হয়েছে।
   - `members` টেবিলে `status: "pending"` ও `PND-...` নম্বরসহ ইনসার্ট এবং `payments` টেবিলে সংশ্লিষ্ট `pending` পেমেন্ট রেকর্ড তৈরি করা হয়েছে। ডেটাবেজ ব্যর্থ হলে আসল এরর মেসেজ রিটার্ন করা হয়েছে।
2. **`app/register/page.tsx`:**
   - `handleSubmit`-এ `await registerMember(...)` এবং `submitting` স্টেট যোগ করা হয়েছে যাতে কেবল সার্ভার থেকে নিশ্চিত সফলতা পেলেই পরবর্তী ধাপ দেখায়; ডুপ্লিকেট `sendSms()` কল সরানো হয়েছে।
3. **`app/api/admin/data/route.ts` ও `app/api/public/data/route.ts`:**
   - `GET /api/admin/data`-এ `payments` ডেটা যুক্ত করা হয়েছে এবং `password: password_hash` ও তারিখ নরমালাইজ করা হয়েছে।
   - `POST /api/admin/data`-এ `add_offline_member` এবং `approve_member` অ্যাটমিক অ্যাকশন যোগ করা হয়েছে এবং `site_settings` আপডেটে `CORE_SITE_SETTINGS_KEYS` ফলব্যাক যুক্ত করা হয়েছে।
   - `/api/public/data` কেবল `status = 'approved'` সদস্যদের ডেটা (`password_hash` ও `nid_no` বাদ দিয়ে) সরবরাহ করে।
4. **`lib/siteStore.ts`, `app/admin/page.tsx` ও `lib/supabaseService.ts`:**
   - `lib/siteStore.ts`-এ `generateUuid()` যুক্ত করে `registerMember` ও `addOfflineMember`-কে `async` করা হয়েছে এবং `refreshData()` খালি অ্যারেও (`Array.isArray(...)`) সিঙ্ক করে।
   - `app/admin/page.tsx`-এ `handleAddOfflineMember` ও `handleApprove` `async` করা হয়েছে (ব্যর্থ হলে মোডালে এরর দেখায়), আইডি তৈরিতে `generateUuid()` ব্যবহার করা হয়েছে এবং ইভেন্ট স্ট্যাটাস টগলে `updateEvents(updated, ev.id)` কল করা হয়েছে।
   - `lib/supabaseService.ts`-এর `getSupabaseSettings()` থেকে হার্ডকোডেড ফলব্যাক সরানো হয়েছে।
5. **`supabase/migrations/002_repair_schema_sync.sql`:**
   - নন-ডেস্ট্রাক্টিভ `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` ও `CREATE TABLE IF NOT EXISTS` দিয়ে অনুপস্থিত কলাম, ৩টি অনুপস্থিত টেবিল, RLS পলিসি ও `NOTIFY pgrst, 'reload schema'` যুক্ত করা হয়েছে।

---

## ৩. যাচাইকরণ ও টেস্ট ফলাফল (Verification Results)

- `npx tsc --noEmit`: Exit code `0` (কোনো TypeScript ত্রুটি নেই)।
- `npm run build`: Exit code `0` (২৬টি রুট ও `/api/register` সফলভাবে বিল্ড হয়েছে)।
- **লাইভ E2E টেস্ট (`next start -p 3103` + লাইভ Supabase):**
  1. `POST /api/register` দিয়ে টেস্ট সদস্য নিবন্ধন -> `200 OK` ও UUID সহ `status: "pending"` তৈরি।
  2. সরাসরি Supabase `members` ও `payments` টেবিলে `pending` রেকর্ড ও নরমালাইজড তারিখ (`1995-05-10`) যাচাই।
  3. `/api/admin/login` ও `GET /api/admin/data` দিয়ে অপেক্ষমাণ তালিকায় সদস্য ও পেমেন্ট পাওয়া গেছে।
  4. `approve_member` দিয়ে `status: "approved"` ও `member_no: "KSD-999"` আপডেট যাচাই।
  5. টেস্ট শেষে কেবল ওই টেস্ট রেকর্ডটি ডিলিট করে ডেটাবেজ পরিষ্কার রাখা হয়েছে (`members: 0`, `payments: 0`)।

---

## ৪. বাকি থাকা একমাত্র ধাপ (Supabase SQL Editor)

**Supabase Dashboard → SQL Editor → New Query**-তে গিয়ে `supabase/migrations/002_repair_schema_sync.sql` ফাইলটির সম্পূর্ণ SQL কোড একবার **Run** করতে হবে, যাতে `gallery_items`, `welfare_applications`, `heritage_items` টেবিল ও `site_settings`-এর নতুন কলামগুলো লাইভ ডেটাবেজে যুক্ত হয়।
