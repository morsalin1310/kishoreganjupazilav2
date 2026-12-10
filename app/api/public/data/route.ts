import { NextResponse } from "next/server";
import {
  getSupabaseAdminClient,
  getSupabaseAnonServerClient,
} from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";
export const revalidate = 0;

async function safeSelect(
  client: NonNullable<ReturnType<typeof getSupabaseAnonServerClient>>,
  table: string,
  orderBy?: string,
  ascending: boolean = false
) {
  try {
    let query = client.from(table).select("*");
    if (orderBy) {
      query = query.order(orderBy, { ascending });
    }
    const { data, error } = await query;
    if (error) {
      return { ok: false, data: [] as any[], error: error.message };
    }
    return { ok: true, data: data || [], error: null };
  } catch (err: any) {
    return { ok: false, data: [] as any[], error: err?.message || "Fetch error" };
  }
}

export async function GET() {
  const client = getSupabaseAdminClient() || getSupabaseAnonServerClient();
  if (!client) {
    return NextResponse.json({ configured: false });
  }

  const [
    settingsRes,
    membersRes,
    noticesRes,
    eventsRes,
    committeeRes,
    unionsRes,
    donorsRes,
    bloodReqRes,
    clausesRes,
    galleryRes,
    heritageRes,
    welfareRes,
  ] = await Promise.all([
    client.from("site_settings").select("*").eq("id", "default").maybeSingle(),
    client
      .from("members")
      .select(
        "id,member_no,full_name,father_name,mother_name,date_of_birth,permanent_district,permanent_upazila,permanent_union,permanent_village,present_dhaka_address,dhaka_area,profession,workplace_designation,workplace_address,phone,email,blood_group,photo_url,member_type,payment_method,trx_id,fee_amount,status,is_offline_entry,is_blocked,approved_at,created_at"
      )
      .eq("status", "approved")
      .order("created_at", { ascending: false }),
    safeSelect(client, "notices", "published_date", false),
    safeSelect(client, "events", "created_at", false),
    safeSelect(client, "committee_members", "order_index", true),
    safeSelect(client, "union_profiles", "id", true),
    safeSelect(client, "blood_donors", "created_at", false),
    safeSelect(client, "blood_requests", "created_at", false),
    safeSelect(client, "constitution_clauses", "order_index", true),
    safeSelect(client, "gallery_items", "created_at", false),
    safeSelect(client, "heritage_items", "created_at", false),
    safeSelect(client, "welfare_applications", "created_at", false),
  ]);

  const rawSettings = settingsRes.data;
  const settings = rawSettings
    ? {
        siteTitle: rawSettings.site_title || "কিশোরগঞ্জ উপজেলা সমিতি, ঢাকা",
        subTitle: rawSettings.sub_title || "কিশোরগঞ্জ উপজেলা, জেলা: নীলফামারী",
        slogan: rawSettings.slogan || "শেকড়ের টানে একতার বন্ধনে",
        announcementTicker: rawSettings.announcement_ticker || "",
        heroHeadline: rawSettings.hero_headline || rawSettings.site_title || "কিশোরগঞ্জ উপজেলা সমিতি, ঢাকা",
        heroSubheadline:
          rawSettings.hero_subheadline ||
          "নীলফামারী জেলার ঐতিহ্যবাহী কিশোরগঞ্জ উপজেলাবাসীর রাজধানী ঢাকায় একতার ঐক্যমঞ্চ — শেকড়ের বন্ধনে আবদ্ধ এক পরিবার।",
        aboutHeading: rawSettings.about_heading || "শেকড়ের টানে একতার বন্ধনে",
        aboutText1: rawSettings.about_text_1 || "",
        aboutText2: rawSettings.about_text_2 || "",
        contactAddress: rawSettings.contact_address || "",
        contactPhone: rawSettings.contact_phone || "",
        contactEmail: rawSettings.contact_email || "",
        bkashNumber: rawSettings.bkash_number || "",
        statMembers: rawSettings.stat_members || "০ জন",
        statExecutive: rawSettings.stat_executive || "০ জন",
        statDonors: rawSettings.stat_donors || "০ জন",
        statUnions: rawSettings.stat_unions || "৯টি ইউনিয়ন",
        constitutionPdfUrl: rawSettings.constitution_pdf_url || "",
        smsBalance: rawSettings.sms_balance ?? 0,
        generalSecretaryName: rawSettings.general_secretary_name || "",
        generalSecretarySignatureUrl: rawSettings.general_secretary_signature_url || "",
        offlineCollectedAmount: Number(rawSettings.offline_collected_amount || 0),
      }
    : null;

  const committee = committeeRes.ok
    ? committeeRes.data.map((c: any) => ({
        id: c.id,
        name: c.name,
        designation: c.designation,
        committee_type: c.committee_type,
        order_index: c.order_index || 1,
        phone: c.phone || "",
        email: c.email || "",
        union: c.union_name || "কিশোরগঞ্জ সদর",
        village: c.village || "",
        term: c.term || "২০২৬-২০২৮",
        bio: c.bio || "",
        photo_url: c.photo_url || "",
      }))
    : null;

  const unionProfiles = unionsRes.ok
    ? unionsRes.data.map((u: any) => ({
        id: u.id,
        name: u.bengali_name || u.name,
        description: u.bio || "",
        chairman_name: u.chairman_name || "",
        chairman_phone: u.chairman_phone || "",
        ward_members: Array.isArray(u.members_json) ? u.members_json : [],
        tourist_spots: Array.isArray(u.tourist_spots) ? u.tourist_spots : [],
      }))
    : null;

  const donors = donorsRes.ok
    ? donorsRes.data.map((d: any) => ({
        id: d.id,
        name: d.name,
        blood_group: d.blood_group,
        dhaka_area: d.current_area || "",
        phone: d.phone,
        union: d.permanent_union || "কিশোরগঞ্জ সদর",
        last_donation_date: d.last_donation_date || "",
        is_available: d.is_available !== false,
      }))
    : null;

  const bloodRequests = bloodReqRes.ok
    ? bloodReqRes.data.map((r: any) => ({
        id: r.id,
        patient_name: r.patient_name,
        blood_group: r.blood_group,
        hospital: r.hospital_name || "",
        units_needed: r.required_units || 1,
        contact_phone: r.contact_phone,
        date_needed: r.urgency || "আজই জরুরি",
        status:
          r.status === "fulfilled"
            ? "managed"
            : r.status === "cancelled"
            ? "closed"
            : "urgent",
        created_at: r.created_at || "",
      }))
    : null;

  const heritageItems = heritageRes.ok
    ? heritageRes.data.map((h: any) => ({
        id: h.id,
        title: h.title,
        union: h.union_name || "সার্বিক",
        description: h.description || "",
        image_url: h.image_url || "/logo.png",
        video_url: h.video_url || undefined,
        category: h.category || "ঐতিহাসিক নিদর্শন",
      }))
    : null;

  const welfareApplications = welfareRes.ok
    ? welfareRes.data.map((w: any) => ({
        id: w.tracking_id || w.id,
        applicant_name: w.applicant_name,
        phone: w.phone,
        union: w.union_name || "কিশোরগঞ্জ সদর",
        village: w.village || "",
        category: w.category || "education",
        amount_requested: Number(w.amount_requested || 0),
        description: w.description || "",
        documents_url: w.documents_url || undefined,
        status: w.status || "submitted",
        created_at: w.created_at || "",
      }))
    : null;

  return NextResponse.json(
    {
      configured: true,
      settings,
      members: membersRes.error ? null : membersRes.data || [],
      notices: noticesRes.ok ? noticesRes.data : null,
      events: eventsRes.ok ? eventsRes.data : null,
      committee,
      unionProfiles,
      donors,
      bloodRequests,
      clauses: clausesRes.ok ? clausesRes.data : null,
      gallery: galleryRes.ok ? galleryRes.data : null,
      heritageItems,
      welfareApplications,
    },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      },
    }
  );
}

