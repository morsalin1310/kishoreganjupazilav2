-- ============================================================================
-- Migration 003: Production Sync, Site Settings Columns & Storage Bucket
-- Safe & Idempotent for Live Supabase (Non-Destructive)
-- ============================================================================

-- 1. Ensure all columns exist in site_settings
ALTER TABLE public.site_settings
  ADD COLUMN IF NOT EXISTS site_title TEXT DEFAULT 'কিশোরগঞ্জ উপজেলা সমিতি, ঢাকা',
  ADD COLUMN IF NOT EXISTS sub_title TEXT DEFAULT 'কিশোরগঞ্জ উপজেলা, জেলা: নীলফামারী',
  ADD COLUMN IF NOT EXISTS slogan TEXT DEFAULT 'শেকড়ের টানে একতার বন্ধনে',
  ADD COLUMN IF NOT EXISTS announcement_ticker TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS hero_headline TEXT DEFAULT 'কিশোরগঞ্জ উপজেলা সমিতি, ঢাকা',
  ADD COLUMN IF NOT EXISTS hero_subheadline TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS hero_subtitle TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS about_heading TEXT DEFAULT 'শেকড়ের টানে একতার বন্ধনে',
  ADD COLUMN IF NOT EXISTS about_text_1 TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS about_text_2 TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS contact_address TEXT DEFAULT 'বাড়ি-১৬, রোড-৩/১, ব্লক-এ, সেক্টর-১৬, উত্তরা, ঢাকা-১২৩০',
  ADD COLUMN IF NOT EXISTS contact_phone TEXT DEFAULT '০১৩৫৩-৭৪৩৫৪৭',
  ADD COLUMN IF NOT EXISTS contact_email TEXT DEFAULT 'kishoreganjupazilasamity@gmail.com',
  ADD COLUMN IF NOT EXISTS bkash_number TEXT DEFAULT '০১৩৫৩-৭৪৩৫৪৭',
  ADD COLUMN IF NOT EXISTS stat_members TEXT DEFAULT '০ জন',
  ADD COLUMN IF NOT EXISTS stat_executive TEXT DEFAULT '০ জন',
  ADD COLUMN IF NOT EXISTS stat_donors TEXT DEFAULT '০ জন',
  ADD COLUMN IF NOT EXISTS stat_unions TEXT DEFAULT '৯টি ইউনিয়ন',
  ADD COLUMN IF NOT EXISTS site_domain TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS sms_balance INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS general_secretary_name TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS general_secretary_signature_url TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS constitution_pdf_url TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS offline_collected_amount NUMERIC DEFAULT 0,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- Ensure default settings row exists
INSERT INTO public.site_settings (id)
VALUES ('default')
ON CONFLICT (id) DO NOTHING;

-- 2. Ensure missing tables from earlier schemas exist safely
CREATE TABLE IF NOT EXISTS public.gallery_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  event_year TEXT DEFAULT '২০২৬',
  category TEXT DEFAULT 'অনুষ্ঠান',
  image_url TEXT NOT NULL,
  video_url TEXT,
  caption TEXT,
  news_link TEXT,
  date TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.heritage_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  union_name TEXT DEFAULT 'সার্বিক',
  description TEXT,
  image_url TEXT DEFAULT '/logo.png',
  video_url TEXT,
  category TEXT DEFAULT 'ঐতিহাসিক নিদর্শন',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.welfare_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tracking_id TEXT UNIQUE,
  applicant_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  union_name TEXT NOT NULL,
  village TEXT,
  category TEXT DEFAULT 'education',
  amount_requested NUMERIC DEFAULT 0,
  description TEXT,
  documents_url TEXT,
  status TEXT DEFAULT 'submitted',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Ensure RLS is enabled and public read policies exist (service_role bypasses RLS automatically)
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'site_settings', 'notices', 'events', 'committee_members',
    'union_profiles', 'blood_donors', 'blood_requests',
    'constitution_clauses', 'gallery_items', 'heritage_items',
    'welfare_applications'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "Public read %s" ON public.%I;', tbl, tbl);
    EXECUTE format('CREATE POLICY "Public read %s" ON public.%I FOR SELECT USING (true);', tbl, tbl);
  END LOOP;
END $$;

-- 4. Ensure public Supabase Storage bucket `documents` exists with public read access
INSERT INTO storage.buckets (id, name, public)
VALUES ('documents', 'documents', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "Public read documents bucket" ON storage.objects;
CREATE POLICY "Public read documents bucket"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'documents');

-- 5. Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
