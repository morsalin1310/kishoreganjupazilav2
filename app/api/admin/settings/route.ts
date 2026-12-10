import { NextResponse } from "next/server";
import { isAdminRequestAuthenticated } from "@/lib/adminAuth";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const BUCKET_NAME = "documents";

const CORE_SITE_SETTINGS_KEYS = new Set([
  "id",
  "site_title",
  "sub_title",
  "slogan",
  "announcement_ticker",
  "hero_headline",
  "hero_subheadline",
  "contact_address",
  "contact_phone",
  "contact_email",
  "bkash_number",
  "sms_balance",
  "general_secretary_name",
  "general_secretary_signature_url",
  "constitution_pdf_url",
  "offline_collected_amount",
  "updated_at",
]);

async function uploadDataUrlSignatureIfNeeded(
  adminClient: NonNullable<ReturnType<typeof getSupabaseAdminClient>>,
  signatureUrl: unknown
): Promise<string | undefined> {
  if (typeof signatureUrl !== "string") return undefined;
  const trimmed = signatureUrl.trim();
  if (!trimmed) return "";

  const match = trimmed.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!match) return trimmed;

  const rawExt = match[1].toLowerCase();
  const ext = rawExt === "jpeg" ? "jpg" : rawExt.replace(/[^a-z0-9]/g, "") || "png";
  const base64Data = match[2];
  const buffer = Buffer.from(base64Data, "base64");

  const { data: buckets } = await adminClient.storage.listBuckets();
  const exists = (buckets || []).some((b) => b.name === BUCKET_NAME);
  if (!exists) {
    await adminClient.storage.createBucket(BUCKET_NAME, { public: true });
  }

  const objectPath = `signatures/gs-signature-${Date.now()}.${ext}`;
  const { error: uploadError } = await adminClient.storage
    .from(BUCKET_NAME)
    .upload(objectPath, buffer, {
      contentType: `image/${rawExt}`,
      upsert: false,
    });

  if (uploadError) {
    // Fallback to storing data URL directly if storage upload is unavailable
    return trimmed;
  }

  const { data: publicData } = adminClient.storage
    .from(BUCKET_NAME)
    .getPublicUrl(objectPath);

  return publicData.publicUrl;
}

export async function GET(request: Request) {
  const isAdmin = await isAdminRequestAuthenticated(request);
  if (!isAdmin) {
    return NextResponse.json(
      { success: false, message: "অননুমোদিত প্রবেশ!" },
      { status: 401 }
    );
  }

  const adminClient = getSupabaseAdminClient();
  if (!adminClient) {
    return NextResponse.json(
      { success: false, message: "Supabase সার্ভিস রোল কী কনফিগার করা নেই।" },
      { status: 500 }
    );
  }

  const { data, error } = await adminClient
    .from("site_settings")
    .select("*")
    .eq("id", "default")
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { success: false, message: error.message },
      { status: 500 }
    );
  }

  return NextResponse.json(
    { success: true, data },
    { headers: { "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0" } }
  );
}

export async function POST(request: Request) {
  const isAdmin = await isAdminRequestAuthenticated(request);
  if (!isAdmin) {
    return NextResponse.json(
      { success: false, message: "অননুমোদিত প্রবেশ!" },
      { status: 401 }
    );
  }

  const adminClient = getSupabaseAdminClient();
  if (!adminClient) {
    return NextResponse.json(
      { success: false, message: "Supabase সার্ভিস রোল কী কনফিগার করা নেই।" },
      { status: 500 }
    );
  }

  try {
    const body = await request.json();

    const mappedSignatureUrl = await uploadDataUrlSignatureIfNeeded(
      adminClient,
      body.generalSecretarySignatureUrl ?? body.general_secretary_signature_url
    );

    const rawPayload: Record<string, unknown> = {
      id: "default",
      site_title: body.siteTitle ?? body.site_title,
      sub_title: body.subTitle ?? body.sub_title,
      slogan: body.slogan,
      announcement_ticker: body.announcementTicker ?? body.announcement_ticker,
      hero_headline: body.heroHeadline ?? body.hero_headline,
      hero_subheadline: body.heroSubheadline ?? body.hero_subheadline,
      about_heading: body.aboutHeading ?? body.about_heading,
      about_text_1: body.aboutText1 ?? body.about_text_1,
      about_text_2: body.aboutText2 ?? body.about_text_2,
      contact_address: body.contactAddress ?? body.contact_address,
      contact_phone: body.contactPhone ?? body.contact_phone,
      contact_email: body.contactEmail ?? body.contact_email,
      bkash_number: body.bkashNumber ?? body.bkash_number,
      stat_members: body.statMembers ?? body.stat_members,
      stat_executive: body.statExecutive ?? body.stat_executive,
      stat_donors: body.statDonors ?? body.stat_donors,
      stat_unions: body.statUnions ?? body.stat_unions,
      sms_balance: body.smsBalance ?? body.sms_balance,
      general_secretary_name:
        body.generalSecretaryName ?? body.general_secretary_name,
      general_secretary_signature_url: mappedSignatureUrl,
      constitution_pdf_url:
        body.constitutionPdfUrl ?? body.constitution_pdf_url,
      offline_collected_amount:
        body.offlineCollectedAmount ?? body.offline_collected_amount,
      updated_at: new Date().toISOString(),
    };

    const cleanPayload = Object.fromEntries(
      Object.entries(rawPayload).filter(([, v]) => v !== undefined)
    );

    let { data, error } = await adminClient
      .from("site_settings")
      .upsert(cleanPayload, { onConflict: "id" })
      .select("*")
      .maybeSingle();

    if (error && error.message.includes("Could not find the")) {
      const coreOnly = Object.fromEntries(
        Object.entries(cleanPayload).filter(([k]) =>
          CORE_SITE_SETTINGS_KEYS.has(k)
        )
      );
      const retry = await adminClient
        .from("site_settings")
        .upsert(coreOnly, { onConflict: "id" })
        .select("*")
        .maybeSingle();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        data,
        signatureUrl:
          data?.general_secretary_signature_url ?? mappedSignatureUrl ?? "",
      },
      { headers: { "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0" } }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err?.message || "সেটিংস সংরক্ষণ ব্যর্থ হয়েছে।" },
      { status: 500 }
    );
  }
}
