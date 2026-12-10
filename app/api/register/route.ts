import { NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function normalizeDateForPg(input: unknown): string | null {
  if (typeof input !== "string" || !input.trim()) return null;
  const banglaDigits: Record<string, string> = {
    "০": "0", "১": "1", "২": "2", "৩": "3", "৪": "4",
    "৫": "5", "৬": "6", "৭": "7", "৮": "8", "৯": "9",
  };
  const ascii = input
    .trim()
    .replace(/[০-৯]/g, (d) => banglaDigits[d] || d);
  if (/^\d{4}-\d{2}-\d{2}$/.test(ascii)) {
    return ascii;
  }
  return null;
}

export async function POST(request: Request) {
  try {
    const client = getSupabaseAdminClient();
    if (!client) {
      return NextResponse.json(
        {
          success: false,
          message: "ডাটাবেজ সার্ভার কনফিগার করা নেই। অনুগ্রহ করে অ্যাডমিনের সাথে যোগাযোগ করুন।",
        },
        { status: 500 }
      );
    }

    let body: Record<string, any>;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, message: "অনুরোধের তথ্য সঠিক নয়।" },
        { status: 400 }
      );
    }

    const fullName = String(body.full_name || "").trim();
    const phone = String(body.phone || "").trim();
    const permanentUnion = String(body.permanent_union || "").trim();
    const bloodGroup = String(body.blood_group || "").trim();
    const memberType = String(body.member_type || "general").trim();
    const trxId = String(body.trx_id || "").trim();
    const password = String(body.password || "");

    if (!fullName || !phone || !permanentUnion || !bloodGroup || !trxId || !password) {
      return NextResponse.json(
        {
          success: false,
          message: "অনুগ্রহ করে নাম, মোবাইল নম্বর, ইউনিয়ন, রক্তের গ্রুপ, পাসওয়ার্ড ও TrxID পূরণ করুন।",
        },
        { status: 400 }
      );
    }

    // Check duplicate phone cleanly
    const { data: existingPhone, error: checkErr } = await client
      .from("members")
      .select("id, status")
      .eq("phone", phone)
      .maybeSingle();

    if (checkErr) {
      return NextResponse.json(
        {
          success: false,
          message: `ডাটাবেজ যাচাই ব্যর্থ হয়েছে: ${checkErr.message}`,
        },
        { status: 500 }
      );
    }

    if (existingPhone) {
      return NextResponse.json(
        {
          success: false,
          message:
            existingPhone.status === "pending"
              ? "এই মোবাইল নম্বর দিয়ে ইতিমধ্যেই একটি আবেদন অপেক্ষমাণ রয়েছে।"
              : "এই মোবাইল নম্বর দিয়ে ইতিমধ্যেই একজন সদস্য নিবন্ধিত আছেন।",
        },
        { status: 409 }
      );
    }

    const tempMemberNo = `PND-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 89)}`;
    const feeAmount =
      Number(body.fee_amount) ||
      (memberType === "lifetime" ? 10000 : memberType === "donor" ? 50000 : 500);

    const insertPayload = {
      member_no: tempMemberNo,
      full_name: fullName,
      father_name: body.father_name ? String(body.father_name).trim() : null,
      mother_name: body.mother_name ? String(body.mother_name).trim() : null,
      date_of_birth: normalizeDateForPg(body.date_of_birth),
      permanent_district: String(body.permanent_district || "নীলফামারী").trim(),
      permanent_upazila: String(body.permanent_upazila || "কিশোরগঞ্জ").trim(),
      permanent_union: permanentUnion,
      permanent_village: body.permanent_village ? String(body.permanent_village).trim() : null,
      present_dhaka_address: body.present_dhaka_address ? String(body.present_dhaka_address).trim() : null,
      dhaka_area: body.dhaka_area ? String(body.dhaka_area).trim() : null,
      profession: body.profession ? String(body.profession).trim() : null,
      workplace_designation: body.workplace_designation ? String(body.workplace_designation).trim() : null,
      workplace_address: body.workplace_address ? String(body.workplace_address).trim() : null,
      phone,
      email: body.email ? String(body.email).trim() : null,
      password_hash: password,
      nid_no: body.nid_no ? String(body.nid_no).trim() : null,
      blood_group: bloodGroup,
      photo_url: body.photo_url ? String(body.photo_url) : null,
      paper_form_url: body.paper_form_url ? String(body.paper_form_url) : null,
      member_type: ["general", "lifetime", "donor"].includes(memberType)
        ? memberType
        : "general",
      payment_method: String(body.payment_method || "bkash").trim(),
      trx_id: trxId,
      fee_amount: feeAmount,
      status: "pending",
      is_offline_entry: false,
      is_blocked: false,
    };

    const { data: insertedMember, error: insertError } = await client
      .from("members")
      .insert([insertPayload])
      .select("*")
      .single();

    if (insertError || !insertedMember) {
      return NextResponse.json(
        {
          success: false,
          message: `নিবন্ধন সংরক্ষণ ব্যর্থ হয়েছে: ${insertError?.message || "Unknown DB error"}`,
        },
        { status: 400 }
      );
    }

    // Insert corresponding pending payment audit record
    const receiptNo = `REC-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 89)}`;
    const { error: paymentError } = await client.from("payments").insert([
      {
        receipt_no: receiptNo,
        member_id: insertedMember.id,
        member_name: fullName,
        member_no: insertedMember.member_no,
        fee_type: "registration",
        months_count: 1,
        amount: feeAmount,
        payment_method: insertPayload.payment_method,
        trx_id: trxId,
        sender_number: phone,
        status: "pending",
        is_offline: false,
        note: `অনলাইন সদস্য নিবন্ধন (${insertPayload.member_type})`,
      },
    ]);

    if (paymentError) {
      console.warn("Payment log warning during registration:", paymentError.message);
    }

    return NextResponse.json({
      success: true,
      receipt_no: receiptNo,
      member: {
        ...insertedMember,
        password: insertedMember.password_hash,
      },
    });
  } catch (error: any) {
    console.error("Registration API error:", error);
    return NextResponse.json(
      {
        success: false,
        message: error?.message || "নিবন্ধন প্রক্রিয়ায় সার্ভার ত্রুটি ঘটেছে।",
      },
      { status: 500 }
    );
  }
}
