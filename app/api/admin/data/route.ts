import { NextResponse } from "next/server";
import { isAdminRequestAuthenticated } from "@/lib/adminAuth";
import {
  getSupabaseAdminClient,
  getSupabaseAnonServerClient,
} from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function getClient() {
  return getSupabaseAdminClient() || getSupabaseAnonServerClient();
}

function normalizeDateForPg(input: unknown): string | null {
  if (typeof input !== "string" || !input.trim()) return null;
  const banglaDigits: Record<string, string> = {
    "০": "0", "১": "1", "২": "2", "৩": "3", "৪": "4",
    "৫": "5", "৬": "6", "৭": "7", "৮": "8", "৯": "9",
  };
  const ascii = input.trim().replace(/[০-৯]/g, (d) => banglaDigits[d] || d);
  return /^\d{4}-\d{2}-\d{2}$/.test(ascii) ? ascii : null;
}

function isValidUuid(id: unknown): id is string {
  return (
    typeof id === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      id
    )
  );
}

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

export async function GET(request: Request) {
  const isAdmin = await isAdminRequestAuthenticated(request);
  if (!isAdmin) {
    return NextResponse.json(
      { success: false, message: "অননুমোদিত প্রবেশ!" },
      { status: 401 }
    );
  }

  const client = getClient();
  if (!client) {
    return NextResponse.json({ success: true, configured: false });
  }

  try {
    const [membersRes, smsRes, paymentsRes] = await Promise.all([
      client
        .from("members")
        .select("*")
        .order("created_at", { ascending: false }),
      client
        .from("sms_logs")
        .select("*")
        .order("sent_at", { ascending: false }),
      client
        .from("payments")
        .select("*")
        .order("created_at", { ascending: false }),
    ]);

    const rawPayments = paymentsRes.error ? null : paymentsRes.data || [];
    const paymentByMemberId = new Map<string, any>();
    if (Array.isArray(rawPayments)) {
      for (const p of rawPayments) {
        if (p?.member_id && !paymentByMemberId.has(p.member_id)) {
          paymentByMemberId.set(p.member_id, p);
        }
      }
    }

    const normalizedMembers = membersRes.error
      ? null
      : (membersRes.data || []).map((m: any) => {
          const linkedPayment = paymentByMemberId.get(m.id);
          return {
            ...m,
            password: m.password_hash || "",
            payment_method: m.payment_method || linkedPayment?.method || "bkash",
            trx_id: m.trx_id || linkedPayment?.trx_id || "",
            fee_amount: Number(m.fee_amount ?? linkedPayment?.amount ?? 500),
            created_at:
              typeof m.created_at === "string"
                ? m.created_at.slice(0, 10)
                : new Date().toISOString().slice(0, 10),
            approved_at:
              typeof m.approved_at === "string" ? m.approved_at.slice(0, 10) : undefined,
          };
        });

    const normalizedPayments = Array.isArray(rawPayments)
      ? rawPayments.map((p: any) => ({
          ...p,
          payment_method: p.payment_method || p.method || "bkash",
          amount: Number(p.amount || 0),
          created_at:
            typeof p.created_at === "string"
              ? p.created_at.slice(0, 10)
              : new Date().toISOString().slice(0, 10),
        }))
      : null;

    return NextResponse.json(
      {
        success: true,
        configured: true,
        allMembers: normalizedMembers,
        smsLogs: smsRes.error ? null : smsRes.data || [],
        payments: normalizedPayments,
      },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
        },
      }
    );
  } catch {
    return NextResponse.json({ success: true, configured: false });
  }
}

export async function POST(request: Request) {
  const isAdmin = await isAdminRequestAuthenticated(request);
  if (!isAdmin) {
    return NextResponse.json(
      { success: false, message: "অননুমোদিত প্রবেশ!" },
      { status: 401 }
    );
  }

  try {
    const body = await request.json();
    const { action, table, payload, id } = body;

    const client = getClient();
    if (!client) {
      return NextResponse.json({ success: true, skipped: true });
    }

    // Specialized action: Add offline member + payment record
    if (action === "add_offline_member" && payload) {
      const insertPayload = {
        member_no: payload.member_no,
        full_name: payload.full_name,
        father_name: payload.father_name || null,
        mother_name: payload.mother_name || null,
        date_of_birth: normalizeDateForPg(payload.date_of_birth),
        permanent_district: payload.permanent_district || "নীলফামারী",
        permanent_upazila: payload.permanent_upazila || "কিশোরগঞ্জ",
        permanent_union: payload.permanent_union,
        permanent_village: payload.permanent_village || null,
        present_dhaka_address: payload.present_dhaka_address || null,
        dhaka_area: payload.dhaka_area || "উত্তরা",
        profession: payload.profession || null,
        workplace_designation: payload.workplace_designation || null,
        workplace_address: payload.workplace_address || null,
        phone: payload.phone,
        email: payload.email || null,
        password_hash: payload.password || "kusd1234",
        nid_no: payload.nid_no || null,
        blood_group: payload.blood_group || "B+",
        photo_url: payload.photo_url || null,
        paper_form_url: payload.paper_form_url || null,
        member_type: payload.member_type || "general",
        payment_method: payload.payment_method || "cash",
        trx_id: payload.trx_id || `CASH-${Date.now().toString().slice(-6)}`,
        fee_amount: Number(payload.fee_amount || 500),
        status: "approved",
        is_offline_entry: true,
        is_blocked: false,
        approved_at: new Date().toISOString(),
      };

      const { data: inserted, error } = await client
        .from("members")
        .insert([insertPayload])
        .select("*")
        .single();

      if (error) {
        return NextResponse.json(
          { success: false, message: error.message },
          { status: 400 }
        );
      }

      await client.from("payments").insert([
        {
          receipt_no: `REC-OFF-${Date.now().toString().slice(-6)}`,
          member_id: inserted.id,
          member_name: inserted.full_name,
          member_no: inserted.member_no,
          fee_type: "registration",
          months_count: 1,
          amount: inserted.fee_amount,
          payment_method: inserted.payment_method,
          trx_id: inserted.trx_id || "CASH",
          sender_number: inserted.phone,
          status: "verified",
          is_offline: true,
          note: "অফলাইন সদস্য নিবন্ধন",
        },
      ]);

      return NextResponse.json({
        success: true,
        data: { ...inserted, password: inserted.password_hash },
      });
    }

    // Specialized action: Approve pending member + verify payment
    if (action === "approve_member" && id && payload) {
      if (!isValidUuid(id)) {
        return NextResponse.json(
          { success: false, message: "অবৈধ সদস্য আইডি (UUID প্রয়োজন)।" },
          { status: 400 }
        );
      }

      const { data: updated, error } = await client
        .from("members")
        .update({
          member_no: payload.member_no,
          status: "approved",
          is_blocked: false,
          approved_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", id)
        .select("*")
        .single();

      if (error) {
        return NextResponse.json(
          { success: false, message: error.message },
          { status: 400 }
        );
      }

      await client
        .from("payments")
        .update({ status: "verified", member_no: payload.member_no })
        .eq("member_id", id);

      return NextResponse.json({ success: true, data: updated });
    }

    // Strip undefined fields from payload
    const cleanPayload =
      payload && typeof payload === "object"
        ? Object.fromEntries(
            Object.entries(payload).filter(([, v]) => v !== undefined)
          )
        : payload;

    if (action === "upsert" && table && cleanPayload) {
      let { data, error } = await client
        .from(table)
        .upsert(cleanPayload)
        .select()
        .maybeSingle();

      // Graceful fallback if site_settings has optional columns not yet added via migration 002
      if (
        error &&
        table === "site_settings" &&
        error.message.includes("Could not find the")
      ) {
        const coreOnly = Object.fromEntries(
          Object.entries(cleanPayload).filter(([k]) =>
            CORE_SITE_SETTINGS_KEYS.has(k)
          )
        );
        const retry = await client
          .from(table)
          .upsert(coreOnly)
          .select()
          .maybeSingle();
        data = retry.data;
        error = retry.error;
      }

      if (error) {
        return NextResponse.json({
          success: false,
          warning: error.message,
        });
      }
      return NextResponse.json({ success: true, data });
    }

    if (action === "insert" && table && cleanPayload) {
      const { data, error } = await client
        .from(table)
        .insert(cleanPayload)
        .select()
        .maybeSingle();
      if (error) {
        return NextResponse.json({
          success: false,
          warning: error.message,
        });
      }
      return NextResponse.json({ success: true, data });
    }

    if (action === "update" && table && cleanPayload && id) {
      const { data, error } = await client
        .from(table)
        .update(cleanPayload)
        .eq("id", id)
        .select()
        .maybeSingle();
      if (error) {
        return NextResponse.json({
          success: false,
          warning: error.message,
        });
      }
      return NextResponse.json({ success: true, data });
    }

    if (action === "delete" && table && id) {
      const { error } = await client.from(table).delete().eq("id", id);
      if (error) {
        return NextResponse.json({
          success: false,
          warning: error.message,
        });
      }
      return NextResponse.json({ success: true });
    }

    return NextResponse.json(
      { success: false, message: "অবৈধ অনুরোধ।" },
      { status: 400 }
    );
  } catch (error: any) {
    return NextResponse.json(
      { success: false, message: error?.message || "সার্ভার ত্রুটি।" },
      { status: 500 }
    );
  }
}
