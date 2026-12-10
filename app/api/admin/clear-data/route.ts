import { NextResponse } from "next/server";
import { isAdminRequestAuthenticated } from "@/lib/adminAuth";
import {
  getSupabaseAdminClient,
  getSupabaseAnonServerClient,
} from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export type ClearScope =
  | "all"
  | "notices"
  | "events"
  | "committee"
  | "donors"
  | "blood_requests"
  | "members"
  | "pending_members"
  | "payments"
  | "unions"
  | "constitution"
  | "gallery"
  | "heritage"
  | "welfare"
  | "sms_logs";

const SCOPE_TABLE_MAP: Record<Exclude<ClearScope, "all">, string[]> = {
  payments: ["payments"],
  members: ["payments", "members"],
  pending_members: ["members"],
  notices: ["notices"],
  events: ["events"],
  committee: ["committee_members"],
  donors: ["blood_donors"],
  blood_requests: ["blood_requests"],
  unions: ["union_profiles"],
  constitution: ["constitution_clauses"],
  gallery: ["gallery_items"],
  heritage: ["heritage_items"],
  welfare: ["welfare_applications"],
  sms_logs: ["sms_logs"],
};

const ALL_TABLES_IN_DELETE_ORDER = [
  "payments",
  "notices",
  "events",
  "committee_members",
  "blood_donors",
  "blood_requests",
  "union_profiles",
  "constitution_clauses",
  "gallery_items",
  "heritage_items",
  "welfare_applications",
  "sms_logs",
  "members",
];

async function deleteAllFromTable(table: string, scope?: ClearScope) {
  const adminClient = getSupabaseAdminClient();
  const anonClient = getSupabaseAnonServerClient();
  const clients = [adminClient, anonClient].filter(Boolean);

  if (clients.length === 0) {
    return { table, status: "skipped", reason: "Supabase not configured" };
  }

  for (const client of clients) {
    if (!client) continue;
    let query = client.from(table).delete();

    if (table === "members" && scope === "pending_members") {
      query = query.eq("status", "pending");
    } else {
      query = query.not("id", "is", null);
    }

    const { error } = await query;
    if (!error) {
      return { table, status: "cleared" };
    }

    const msg = error.message || "";
    if (
      msg.includes("Could not find the table") ||
      msg.includes("does not exist")
    ) {
      return { table, status: "skipped", reason: "Table not created" };
    }

    // If service key failed as unregistered, retry with anon client
    if (msg.includes("Unregistered API key") || msg.includes("Invalid API key")) {
      continue;
    }

    return { table, status: "error", reason: msg };
  }

  return {
    table,
    status: "error",
    reason: "Supabase authorization failed (check SUPABASE_SERVICE_ROLE_KEY)",
  };
}

export async function POST(request: Request) {
  const isAdmin = await isAdminRequestAuthenticated(request);
  if (!isAdmin) {
    return NextResponse.json(
      { success: false, message: "অননুমোদিত প্রবেশ! অনুগ্রহ করে অ্যাডমিন লগইন করুন।" },
      { status: 401 }
    );
  }

  try {
    const body = await request.json().catch(() => ({}));
    const scope: ClearScope = body.scope || "all";

    const tablesToClear =
      scope === "all"
        ? ALL_TABLES_IN_DELETE_ORDER
        : SCOPE_TABLE_MAP[scope as Exclude<ClearScope, "all">];

    if (!tablesToClear) {
      return NextResponse.json(
        { success: false, message: "অবৈধ ডেটা রিসেট স্কোপ।" },
        { status: 400 }
      );
    }

    const results = [];
    for (const table of tablesToClear) {
      const res = await deleteAllFromTable(table, scope);
      results.push(res);
    }

    // Reset site_settings counters & ticker on full clear
    if (scope === "all") {
      const adminClient = getSupabaseAdminClient() || getSupabaseAnonServerClient();
      if (adminClient) {
        const { error: resetErr } = await adminClient
          .from("site_settings")
          .upsert(
            {
              id: "default",
              announcement_ticker: "",
              offline_collected_amount: 0,
              sms_balance: 0,
              stat_members: "০ জন",
              stat_executive: "০ জন",
              stat_donors: "০ জন",
              updated_at: new Date().toISOString(),
            },
            { onConflict: "id" }
          );

        if (resetErr && resetErr.message.includes("Could not find the")) {
          await adminClient
            .from("site_settings")
            .upsert(
              {
                id: "default",
                announcement_ticker: "",
                offline_collected_amount: 0,
                sms_balance: 0,
                updated_at: new Date().toISOString(),
              },
              { onConflict: "id" }
            );
        }
      }
    }

    return NextResponse.json(
      {
        success: true,
        scope,
        results,
      },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
        },
      }
    );
  } catch (error: any) {
    console.error("Clear data error:", error);
    return NextResponse.json(
      {
        success: false,
        message: error?.message || "ডেটা মুছে ফেলতে সমস্যা হয়েছে।",
      },
      { status: 500 }
    );
  }
}

