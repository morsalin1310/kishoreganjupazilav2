import { NextResponse } from "next/server";
import { isAdminRequestAuthenticated } from "@/lib/adminAuth";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const MAX_PDF_BYTES = 15 * 1024 * 1024; // 15MB
const BUCKET_NAME = "documents";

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
      {
        success: false,
        message: "Supabase সার্ভিস রোল কী (.env.local) কনফিগার করা নেই।",
      },
      { status: 500 }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { success: false, message: "অনুগ্রহ করে একটি PDF ফাইল নির্বাচন করুন।" },
        { status: 400 }
      );
    }

    const isPdf =
      file.type === "application/pdf" ||
      file.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      return NextResponse.json(
        { success: false, message: "শুধুমাত্র PDF (.pdf) ফাইল আপলোড করা যাবে।" },
        { status: 400 }
      );
    }

    if (file.size > MAX_PDF_BYTES) {
      return NextResponse.json(
        {
          success: false,
          message: "ফাইলের আকার সর্বোচ্চ ১৫ মেগাবাইট (15MB) হতে পারবে।",
        },
        { status: 400 }
      );
    }

    // Ensure public `documents` bucket exists
    const { data: buckets, error: listBucketsError } =
      await adminClient.storage.listBuckets();

    if (listBucketsError) {
      return NextResponse.json(
        {
          success: false,
          message: `Storage বাকেট যাচাই ব্যর্থ: ${listBucketsError.message}`,
        },
        { status: 500 }
      );
    }

    const bucketExists = (buckets || []).some((b) => b.name === BUCKET_NAME);
    if (!bucketExists) {
      const { error: createBucketError } =
        await adminClient.storage.createBucket(BUCKET_NAME, {
          public: true,
          fileSizeLimit: MAX_PDF_BYTES,
          allowedMimeTypes: ["application/pdf"],
        });

      if (createBucketError) {
        return NextResponse.json(
          {
            success: false,
            message: `Storage বাকেট তৈরি ব্যর্থ: ${createBucketError.message}`,
          },
          { status: 500 }
        );
      }
    }

    const objectPath = `constitution/gothontontro-${Date.now()}.pdf`;
    const buffer = Buffer.from(await file.arrayBuffer());

    const { error: uploadError } = await adminClient.storage
      .from(BUCKET_NAME)
      .upload(objectPath, buffer, {
        contentType: "application/pdf",
        upsert: false,
      });

    if (uploadError) {
      return NextResponse.json(
        {
          success: false,
          message: `PDF আপলোড ব্যর্থ হয়েছে: ${uploadError.message}`,
        },
        { status: 500 }
      );
    }

    const { data: publicData } = adminClient.storage
      .from(BUCKET_NAME)
      .getPublicUrl(objectPath);

    const url = publicData.publicUrl;

    // Persist URL in site_settings
    const { error: settingsError } = await adminClient
      .from("site_settings")
      .upsert(
        {
          id: "default",
          constitution_pdf_url: url,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "id" }
      );

    if (settingsError) {
      return NextResponse.json(
        {
          success: false,
          message: `PDF আপলোড হয়েছে কিন্তু site_settings সেভ ব্যর্থ: ${settingsError.message}`,
          url,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      url,
      message: "গঠনতন্ত্রের PDF সফলভাবে আপলোড ও সংরক্ষণ করা হয়েছে!",
    });
  } catch (err: any) {
    return NextResponse.json(
      {
        success: false,
        message: err?.message || "PDF আপলোডের সময় অপ্রত্যাশিত ত্রুটি হয়েছে।",
      },
      { status: 500 }
    );
  }
}
