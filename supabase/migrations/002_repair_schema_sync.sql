-- ====================================================================
-- ঢাকাস্থ কিশোরগঞ্জ উপজেলা সমিতি (নীলফামারী)
-- Non-Destructive Schema Synchronization & Repair Script (002)
-- Safe to run multiple times in Supabase SQL Editor (no data dropped)
-- ====================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ১. site_settings টেবিলে অনুপস্থিত কলামসমূহ নিরাপদে যুক্ত করা
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS hero_subtitle TEXT DEFAULT 'ঢাকায় বসবাসরত কিশোরগঞ্জবাসীর ঐক্য ও সেবামূলক প্ল্যাটফর্ম';
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS about_heading TEXT DEFAULT 'সমিতির পটভূমি ও লক্ষ্য';
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS about_text_1 TEXT DEFAULT '';
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS about_text_2 TEXT DEFAULT '';
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS stat_members TEXT DEFAULT '০ জন';
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS stat_executive TEXT DEFAULT '০ জন';
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS stat_donors TEXT DEFAULT '০ জন';
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS stat_unions TEXT DEFAULT '৯টি ইউনিয়ন';
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS site_domain TEXT DEFAULT '';

-- ২. অনুপস্থিত ৩টি টেবিল তৈরি করা (gallery_items, welfare_applications, heritage_items)
CREATE TABLE IF NOT EXISTS public.gallery_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title TEXT NOT NULL,
    event_year TEXT NOT NULL DEFAULT '২০২৬',
    category TEXT NOT NULL DEFAULT 'মিলনমেলা',
    image_url TEXT NOT NULL,
    video_url TEXT,
    caption TEXT,
    date TEXT,
    news_link TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.welfare_applications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tracking_id TEXT UNIQUE NOT NULL,
    applicant_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    union_name TEXT NOT NULL,
    village TEXT,
    category TEXT NOT NULL CHECK (category IN ('education', 'treatment', 'emergency')),
    amount_requested NUMERIC(10, 2) NOT NULL,
    description TEXT NOT NULL,
    documents_url TEXT,
    status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'under_review', 'approved', 'disbursed', 'rejected')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.heritage_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title TEXT NOT NULL,
    union_name TEXT NOT NULL DEFAULT 'সার্বিক',
    description TEXT NOT NULL,
    image_url TEXT NOT NULL,
    video_url TEXT,
    category TEXT NOT NULL DEFAULT 'ঐতিহাসিক নিদর্শন',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- ৩. নতুন ৩টি টেবিলে RLS ও নিরাপদ পলিসি নিশ্চিত করা
ALTER TABLE public.gallery_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.welfare_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.heritage_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public view gallery" ON public.gallery_items;
CREATE POLICY "Public view gallery" ON public.gallery_items FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admin full gallery" ON public.gallery_items;
CREATE POLICY "Admin full gallery" ON public.gallery_items USING (auth.role() = 'service_role');

DROP POLICY IF EXISTS "Public view heritage" ON public.heritage_items;
CREATE POLICY "Public view heritage" ON public.heritage_items FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admin full heritage" ON public.heritage_items;
CREATE POLICY "Admin full heritage" ON public.heritage_items USING (auth.role() = 'service_role');

DROP POLICY IF EXISTS "Public submit welfare" ON public.welfare_applications;
CREATE POLICY "Public submit welfare" ON public.welfare_applications FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Public view welfare status" ON public.welfare_applications;
CREATE POLICY "Public view welfare status" ON public.welfare_applications FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admin full welfare" ON public.welfare_applications;
CREATE POLICY "Admin full welfare" ON public.welfare_applications USING (auth.role() = 'service_role');

-- ৪. site_settings ডিফল্ট রো নিশ্চিত করা (বিদ্যমান ডেটা অক্ষুণ্ণ রেখে)
INSERT INTO public.site_settings (id, site_title, slogan, contact_address, contact_phone, contact_email, bkash_number)
VALUES ('default', 'কিশোরগঞ্জ উপজেলা সমিতি, ঢাকা', 'শেকড়ের টানে একতার বন্ধনে', 'বাড়ি-১৬, রোড-৩/১, ব্লক-এ, সেক্টর-১৬, উত্তরা, ঢাকা-১২৩০', '০১৩৫৩-৭৪৩৫৪৭', 'kishoreganjupazilasamity@gmail.com', '০১৩৫৩-৭৪৩৫৪৭')
ON CONFLICT (id) DO NOTHING;

-- ৫. Schema Cache রিফ্রেশ করা
NOTIFY pgrst, 'reload schema';
