"use client";

import { useState, useEffect } from "react";
import { defaultSiteSettings } from "./dataStore";
import {
  SiteSettings,
  NoticeItem,
  CommitteeMember,
  MemberProfile,
  BloodDonor,
  BloodRequest,
  ConstitutionClause,
  UnionProfile,
  HeritageItem,
  EventItem,
  GalleryItem,
  SmsLog,
  WelfareApplication,
  PaymentRecord,
} from "./types";
import {
  isSupabaseConfigured,
  updateSupabaseSettings,
} from "./supabaseService";
import { supabase } from "./supabaseClient";

const SETTINGS_KEY = "kusd_site_settings_v4";
const NOTICES_KEY = "kusd_notices_v4";
const COMMITTEE_KEY = "kusd_committee_v4";
const MEMBERS_KEY = "kusd_members_v4";
const PENDING_MEMBERS_KEY = "kusd_pending_members_v4";
const DONORS_KEY = "kusd_donors_v4";
const CLAUSES_KEY = "kusd_clauses_v4";
const UNIONS_KEY = "kusd_unions_v4";
const HERITAGE_KEY = "kusd_heritage_v4";
const EVENTS_KEY = "kusd_events_v4";
const GALLERY_KEY = "kusd_gallery_v4";
const SMS_LOGS_KEY = "kusd_sms_logs_v4";
const BLOOD_REQ_KEY = "kusd_blood_req_v4";
const CURRENT_USER_KEY = "kusd_current_user_v4";
const WELFARE_KEY = "kusd_welfare_v4";
const PAYMENTS_KEY = "kusd_payments_v4";

export function generateUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function isValidUuid(id: unknown): id is string {
  return (
    typeof id === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      id
    )
  );
}

function safeReadLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw) as T;
  } catch {
    // Ignore storage read errors
  }
  return fallback;
}

function safeWriteLocal(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage write errors
  }
}

async function syncAdminMutation(
  action:
    | "upsert"
    | "insert"
    | "update"
    | "delete"
    | "approve_member"
    | "add_offline_member",
  table: string,
  payload?: unknown,
  id?: string
): Promise<{ success: boolean; data?: any; message?: string }> {
  if (typeof window === "undefined") return { success: false };
  try {
    const res = await fetch("/api/admin/data", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, table, payload, id }),
    });
    const data = await res.json().catch(() => ({}));
    return {
      success: Boolean(res.ok && data.success),
      data: data.data,
      message: data.message || data.warning,
    };
  } catch {
    return { success: false };
  }
}

export function useSiteStore() {
  const [settings, setSettingsState] = useState<SiteSettings>(defaultSiteSettings);
  const [notices, setNoticesState] = useState<NoticeItem[]>([]);
  const [committee, setCommitteeState] = useState<CommitteeMember[]>([]);
  const [members, setMembersState] = useState<MemberProfile[]>([]);
  const [pendingMembers, setPendingMembersState] = useState<MemberProfile[]>([]);
  const [donors, setDonorsState] = useState<BloodDonor[]>([]);
  const [clauses, setClausesState] = useState<ConstitutionClause[]>([]);
  const [unionProfiles, setUnionProfilesState] = useState<UnionProfile[]>([]);
  const [heritageItems, setHeritageItemsState] = useState<HeritageItem[]>([]);
  const [events, setEventsState] = useState<EventItem[]>([]);
  const [gallery, setGalleryState] = useState<GalleryItem[]>([]);
  const [smsLogs, setSmsLogsState] = useState<SmsLog[]>([]);
  const [bloodRequests, setBloodRequestsState] = useState<BloodRequest[]>([]);
  const [welfareApplications, setWelfareApplicationsState] = useState<WelfareApplication[]>([]);
  const [payments, setPaymentsState] = useState<PaymentRecord[]>([]);
  const [currentUser, setCurrentUserState] = useState<MemberProfile | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);

  const loadFromLocalStorage = () => {
    setSettingsState({
      ...defaultSiteSettings,
      ...safeReadLocal<Partial<SiteSettings>>(SETTINGS_KEY, {}),
    });
    setNoticesState(safeReadLocal<NoticeItem[]>(NOTICES_KEY, []));
    setCommitteeState(safeReadLocal<CommitteeMember[]>(COMMITTEE_KEY, []));
    setMembersState(safeReadLocal<MemberProfile[]>(MEMBERS_KEY, []));
    setPendingMembersState(safeReadLocal<MemberProfile[]>(PENDING_MEMBERS_KEY, []));
    setDonorsState(safeReadLocal<BloodDonor[]>(DONORS_KEY, []));
    setClausesState(safeReadLocal<ConstitutionClause[]>(CLAUSES_KEY, []));
    setUnionProfilesState(safeReadLocal<UnionProfile[]>(UNIONS_KEY, []));
    setHeritageItemsState(safeReadLocal<HeritageItem[]>(HERITAGE_KEY, []));
    setEventsState(safeReadLocal<EventItem[]>(EVENTS_KEY, []));
    setGalleryState(safeReadLocal<GalleryItem[]>(GALLERY_KEY, []));
    setSmsLogsState(safeReadLocal<SmsLog[]>(SMS_LOGS_KEY, []));
    setBloodRequestsState(safeReadLocal<BloodRequest[]>(BLOOD_REQ_KEY, []));
    setWelfareApplicationsState(safeReadLocal<WelfareApplication[]>(WELFARE_KEY, []));
    setPaymentsState(safeReadLocal<PaymentRecord[]>(PAYMENTS_KEY, []));
    setCurrentUserState(safeReadLocal<MemberProfile | null>(CURRENT_USER_KEY, null));
  };

  const refreshData = async () => {
    try {
      const res = await fetch("/api/public/data", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (data.configured) {
          if (data.settings) {
            setSettingsState((prev) => {
              const merged = { ...prev, ...data.settings };
              safeWriteLocal(SETTINGS_KEY, merged);
              return merged;
            });
          }

          const syncArray = <T,>(
            dbArr: T[] | null | undefined,
            storageKey: string,
            setter: (v: T[]) => void
          ) => {
            if (!Array.isArray(dbArr)) return;
            setter(dbArr);
            safeWriteLocal(storageKey, dbArr);
          };

          syncArray(data.members, MEMBERS_KEY, setMembersState);
          syncArray(data.notices, NOTICES_KEY, setNoticesState);
          syncArray(data.events, EVENTS_KEY, setEventsState);
          syncArray(data.committee, COMMITTEE_KEY, setCommitteeState);
          syncArray(data.unionProfiles, UNIONS_KEY, setUnionProfilesState);
          syncArray(data.donors, DONORS_KEY, setDonorsState);
          syncArray(data.bloodRequests, BLOOD_REQ_KEY, setBloodRequestsState);
          syncArray(data.clauses, CLAUSES_KEY, setClausesState);
          syncArray(data.gallery, GALLERY_KEY, setGalleryState);
          syncArray(data.heritageItems, HERITAGE_KEY, setHeritageItemsState);
          syncArray(data.welfareApplications, WELFARE_KEY, setWelfareApplicationsState);
        }
      }

      if (
        typeof window !== "undefined" &&
        window.location.pathname.startsWith("/admin") &&
        !window.location.pathname.startsWith("/admin/login")
      ) {
        const adminRes = await fetch("/api/admin/data", {
          cache: "no-store",
          headers: { "Cache-Control": "no-store, no-cache" },
        });
        if (adminRes.ok) {
          const adminData = await adminRes.json();
          if (Array.isArray(adminData.allMembers)) {
            const approvedList = adminData.allMembers.filter(
              (m: MemberProfile) => m.status === "approved" || m.status === "blocked"
            );
            const pendingList = adminData.allMembers.filter(
              (m: MemberProfile) => m.status === "pending"
            );
            setMembersState(approvedList);
            setPendingMembersState(pendingList);
            safeWriteLocal(MEMBERS_KEY, approvedList);
            safeWriteLocal(PENDING_MEMBERS_KEY, pendingList);
          }
          if (Array.isArray(adminData.payments)) {
            setPaymentsState(adminData.payments);
            safeWriteLocal(PAYMENTS_KEY, adminData.payments);
          }
          if (Array.isArray(adminData.smsLogs)) {
            setSmsLogsState(adminData.smsLogs);
            safeWriteLocal(SMS_LOGS_KEY, adminData.smsLogs);
          }
        }
      }
    } catch {
      // Keep local state on network errors
    }
  };

  useEffect(() => {
    loadFromLocalStorage();
    setIsLoaded(true);

    if (isSupabaseConfigured()) {
      refreshData().catch(() => {});
    }

    const handleStorageChange = () => {
      loadFromLocalStorage();
    };

    window.addEventListener("kusd_store_updated", handleStorageChange);
    window.addEventListener("storage", handleStorageChange);
    return () => {
      window.removeEventListener("kusd_store_updated", handleStorageChange);
      window.removeEventListener("storage", handleStorageChange);
    };
  }, []);

  const triggerUpdate = () => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("kusd_store_updated"));
    }
  };

  // 1. Settings
  const updateSettings = async (
    newSettings: Partial<SiteSettings>
  ): Promise<{ success: boolean; message?: string }> => {
    setSettingsState((prev) => {
      const updated = { ...prev, ...newSettings };
      safeWriteLocal(SETTINGS_KEY, updated);
      triggerUpdate();
      return updated;
    });

    if (typeof window === "undefined") return { success: false };
    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify(newSettings),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          message: data.message || "সেটিংস ডাটাবেজে সংরক্ষণ করা যায়নি।",
        };
      }

      if (typeof data.signatureUrl === "string") {
        setSettingsState((prev) => {
          const updated = {
            ...prev,
            generalSecretarySignatureUrl: data.signatureUrl,
          };
          safeWriteLocal(SETTINGS_KEY, updated);
          triggerUpdate();
          return updated;
        });
      }

      return { success: true };
    } catch {
      return {
        success: false,
        message: "নেটওয়ার্ক ত্রুটির কারণে সেটিংস সংরক্ষণ করা যায়নি।",
      };
    }
  };

  // 2. Members & Authentication
  const updateMembers = (newMembers: MemberProfile[]) => {
    setMembersState(newMembers);
    safeWriteLocal(MEMBERS_KEY, newMembers);
    triggerUpdate();
  };

  const updatePendingMembers = (newPending: MemberProfile[]) => {
    setPendingMembersState(newPending);
    safeWriteLocal(PENDING_MEMBERS_KEY, newPending);
    triggerUpdate();
  };

  const registerMember = async (
    memberData: Omit<MemberProfile, "id" | "member_no" | "status" | "created_at">
  ): Promise<{ success: boolean; member?: MemberProfile; message?: string }> => {
    try {
      const res = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(memberData),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.success || !data.member) {
        return {
          success: false,
          message:
            data.message ||
            "নিবন্ধন সংরক্ষণ করা যায়নি। অনুগ্রহ করে তথ্য যাচাই করে পুনরায় চেষ্টা করুন।",
        };
      }

      const createdMember: MemberProfile = {
        ...data.member,
        created_at:
          typeof data.member.created_at === "string"
            ? data.member.created_at.slice(0, 10)
            : new Date().toISOString().slice(0, 10),
      };

      const updated = [createdMember, ...pendingMembers];
      updatePendingMembers(updated);

      sendSms({
        recipient_type: "individual",
        recipient_target: `${createdMember.full_name} (${createdMember.phone})`,
        phone_count: 1,
        sample_phone: createdMember.phone,
        message: `আপনার নিবন্ধন সম্পন্ন হয়েছে। ট্র্যাকিং আইডি: ${createdMember.member_no}। অ্যাডমিন অনুমোদনের পর মোবাইল নম্বর ও পাসওয়ার্ড দিয়ে লগইন করুন এবং আইডি কার্ড ডাউনলোড করে নিন। - কিশোরগঞ্জ উপজেলা সমিতি, ঢাকা`,
      });

      return { success: true, member: createdMember };
    } catch {
      return {
        success: false,
        message: "সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি। অনুগ্রহ করে পুনরায় চেষ্টা করুন।",
      };
    }
  };

  const generateNextMemberNo = (existingMembers: MemberProfile[]): string => {
    let max = 100;
    for (const m of existingMembers) {
      if (m.member_no) {
        const match = m.member_no.match(/KSD-(\d+)/i);
        if (match) {
          const val = parseInt(match[1], 10);
          if (!isNaN(val) && val > max) max = val;
        }
      }
    }
    if (max === 100 && existingMembers.length > 0) {
      max = 100 + existingMembers.length;
    }
    return `KSD-${max + 1}`;
  };

  const addOfflineMember = async (
    offlineData: Omit<MemberProfile, "id" | "member_no" | "status" | "created_at" | "approved_at">
  ): Promise<{ success: boolean; member?: MemberProfile; message?: string }> => {
    const newMemberNo = generateNextMemberNo(members);
    const today = new Date().toISOString().slice(0, 10);
    const fee =
      offlineData.fee_amount ||
      (offlineData.member_type === "lifetime"
        ? 10000
        : offlineData.member_type === "donor"
        ? 50000
        : 500);

    const apiRes = await syncAdminMutation("add_offline_member", "members", {
      ...offlineData,
      member_no: newMemberNo,
      fee_amount: fee,
    });

    if (!apiRes.success || !apiRes.data) {
      return {
        success: false,
        message: apiRes.message || "অফলাইন সদস্য ডাটাবেজে সংরক্ষণ করা যায়নি।",
      };
    }

    const newMember: MemberProfile = {
      ...apiRes.data,
      created_at: today,
      approved_at: today,
    };

    const updatedMembers = [newMember, ...members];
    updateMembers(updatedMembers);

    const currentOffline = settings.offlineCollectedAmount || 0;
    updateSettings({
      offlineCollectedAmount: currentOffline + (newMember.fee_amount || 0),
    });

    sendSms({
      recipient_type: "individual",
      recipient_target: `${newMember.full_name} (${newMember.phone})`,
      phone_count: 1,
      sample_phone: newMember.phone,
      message: `স্বাগত ${newMember.full_name}! কিশোরগঞ্জ উপজেলা সমিতি, ঢাকা-তে আপনার অফলাইন সদস্য নিবন্ধন সম্পন্ন হয়েছে। আপনার সদস্য আইডি নং: ${newMemberNo}। মোবাইল নম্বর ও পাসওয়ার্ড দিয়ে লগইন করুন এবং ডিজিটাল আইডি কার্ড ডাউনলোড করে নিন।`,
    });

    return { success: true, member: newMember };
  };

  const approveMember = async (pendingId: string) => {
    const target = pendingMembers.find((m) => m.id === pendingId);
    if (!target) return null;

    const newMemberNo = generateNextMemberNo(members);
    const today = new Date().toISOString().slice(0, 10);

    const res = await syncAdminMutation(
      "approve_member",
      "members",
      { member_no: newMemberNo },
      pendingId
    );

    const approved: MemberProfile = {
      ...target,
      ...(res.data || {}),
      member_no: newMemberNo,
      status: "approved",
      approved_at: today,
      is_blocked: false,
    };

    const updatedMembers = [approved, ...members];
    const updatedPending = pendingMembers.filter((m) => m.id !== pendingId);

    updateMembers(updatedMembers);
    updatePendingMembers(updatedPending);

    sendSms({
      recipient_type: "individual",
      recipient_target: `${approved.full_name} (${approved.phone})`,
      phone_count: 1,
      sample_phone: approved.phone,
      message: `অভিনন্দন ${approved.full_name}! আপনার সদস্যপদ ও পেমেন্ট অনুমোদিত হয়েছে। আপনার সদস্য আইডি নং: ${newMemberNo}। মোবাইল নম্বর ও পাসওয়ার্ড দিয়ে লগইন করুন এবং আইডি কার্ড ডাউনলোড করে নিন।`,
    });

    return approved;
  };

  const rejectMember = (pendingId: string) => {
    const updatedPending = pendingMembers.filter((m) => m.id !== pendingId);
    updatePendingMembers(updatedPending);
    if (isValidUuid(pendingId)) {
      syncAdminMutation("delete", "members", undefined, pendingId).catch(() => {});
    }
  };

  const blockMember = (id: string) => {
    const updated = members.map((m) =>
      m.id === id ? { ...m, is_blocked: true, status: "blocked" as const } : m
    );
    updateMembers(updated);
    if (isValidUuid(id)) {
      syncAdminMutation(
        "update",
        "members",
        { status: "blocked", is_blocked: true },
        id
      ).catch(() => {});
    }
  };

  const unblockMember = (id: string) => {
    const updated = members.map((m) =>
      m.id === id ? { ...m, is_blocked: false, status: "approved" as const } : m
    );
    updateMembers(updated);
    if (isValidUuid(id)) {
      syncAdminMutation(
        "update",
        "members",
        { status: "approved", is_blocked: false },
        id
      ).catch(() => {});
    }
  };

  const deleteMember = (id: string) => {
    const updated = members.filter((m) => m.id !== id);
    updateMembers(updated);
    if (isValidUuid(id)) {
      syncAdminMutation("delete", "members", undefined, id).catch(() => {});
    }
  };

  const updateMemberProfile = (
    memberId: string,
    updatedFields: Partial<MemberProfile>
  ) => {
    const updated = members.map((m) => {
      if (m.id === memberId || m.member_no === memberId) {
        return { ...m, ...updatedFields };
      }
      return m;
    });
    updateMembers(updated);

    if (
      currentUser &&
      (currentUser.id === memberId || currentUser.member_no === memberId)
    ) {
      const newCurr = { ...currentUser, ...updatedFields };
      setCurrentUserState(newCurr);
      safeWriteLocal(CURRENT_USER_KEY, newCurr);
    }
    triggerUpdate();
  };

  const loginMember = (
    phone: string,
    pass: string
  ): {
    success: boolean;
    message: string;
    user?: MemberProfile;
    status: "approved" | "pending" | "blocked" | "invalid";
  } => {
    const cleanedPhone = phone.trim();

    const member = members.find(
      (m) =>
        m.phone === cleanedPhone ||
        m.phone.replace(/[^0-9]/g, "") === cleanedPhone.replace(/[^0-9]/g, "")
    );
    if (member) {
      if (member.is_blocked || member.status === "blocked") {
        return {
          success: false,
          status: "blocked",
          message:
            "আপনার অ্যাকাউন্টটি অ্যাডমিন কর্তৃক সাময়িকভাবে স্থগিত বা ব্লক করা হয়েছে।",
        };
      }
      if (member.password && member.password !== pass) {
        return {
          success: false,
          status: "invalid",
          message: "পাসওয়ার্ড সঠিক নয়। দয়া করে সঠিক পাসওয়ার্ড দিন।",
        };
      }
      setCurrentUserState(member);
      safeWriteLocal(CURRENT_USER_KEY, member);
      triggerUpdate();
      return {
        success: true,
        status: "approved",
        message: "লগইন সফল হয়েছে!",
        user: member,
      };
    }

    const pending = pendingMembers.find(
      (m) =>
        m.phone === cleanedPhone ||
        m.phone.replace(/[^0-9]/g, "") === cleanedPhone.replace(/[^0-9]/g, "")
    );
    if (pending) {
      return {
        success: false,
        status: "pending",
        message:
          "আপনার অ্যাকাউন্টটি বর্তমানে 'Pending' অবস্থায় রয়েছে। অ্যাডমিন কর্তৃক পেমেন্ট ও তথ্য যাচাই সম্পন্ন হলে লগইন করতে পারবেন।",
      };
    }

    return {
      success: false,
      status: "invalid",
      message:
        "এই মোবাইল নম্বরে কোনো সদস্য অ্যাকাউন্ট খুঁজে পাওয়া যায়নি। অনুগ্রহ করে নিবন্ধন করুন।",
    };
  };

  const logoutMember = () => {
    setCurrentUserState(null);
    try {
      localStorage.removeItem(CURRENT_USER_KEY);
    } catch {
      // Ignore
    }
    triggerUpdate();
  };

  // 3. Constitution Clauses
  const updateClauses = (newClauses: ConstitutionClause[]) => {
    setClausesState(newClauses);
    safeWriteLocal(CLAUSES_KEY, newClauses);
    triggerUpdate();
  };

  const addClause = (clause: ConstitutionClause) => {
    const updated = [...clauses, clause];
    updateClauses(updated);
    syncAdminMutation("upsert", "constitution_clauses", {
      id: clause.id,
      clause: clause.clause,
      title: clause.title,
      content: clause.content,
      order_index: clause.order_index,
    }).catch(() => {});
  };

  const deleteClause = (id: string) => {
    const updated = clauses.filter((c) => c.id !== id);
    updateClauses(updated);
    syncAdminMutation("delete", "constitution_clauses", undefined, id).catch(() => {});
  };

  // 4. Committee
  const updateCommittee = (newCommittee: CommitteeMember[]) => {
    setCommitteeState(newCommittee);
    safeWriteLocal(COMMITTEE_KEY, newCommittee);
    triggerUpdate();

    if (newCommittee.length > 0) {
      const latest = newCommittee[0];
      syncAdminMutation("upsert", "committee_members", {
        ...(isValidUuid(latest.id) ? { id: latest.id } : {}),
        name: latest.name,
        designation: latest.designation,
        committee_type: latest.committee_type,
        order_index: latest.order_index,
        phone: latest.phone,
        email: latest.email || null,
        union_name: latest.union,
        village: latest.village,
        term: latest.term,
        bio: latest.bio || null,
        photo_url: latest.photo_url || null,
      }).catch(() => {});
    }
  };

  const deleteCommitteeMember = (id: string) => {
    const updated = committee.filter((m) => m.id !== id);
    setCommitteeState(updated);
    safeWriteLocal(COMMITTEE_KEY, updated);
    triggerUpdate();
    if (isValidUuid(id)) {
      syncAdminMutation("delete", "committee_members", undefined, id).catch(() => {});
    }
  };

  // 5. Notices
  const updateNotices = (newNotices: NoticeItem[]) => {
    setNoticesState(newNotices);
    safeWriteLocal(NOTICES_KEY, newNotices);
    triggerUpdate();

    if (newNotices.length > 0) {
      const latest = newNotices[0];
      syncAdminMutation("upsert", "notices", {
        ...(isValidUuid(latest.id) ? { id: latest.id } : {}),
        title: latest.title,
        slug: latest.slug || `notice-${Date.now()}`,
        content: latest.content,
        published_date: latest.published_date || new Date().toISOString().slice(0, 10),
        is_pinned: Boolean(latest.is_pinned),
        category: latest.category || "general",
        status: latest.status || "active",
        attachment_url: latest.attachment_url || null,
      }).catch(() => {});
    }
  };

  const addNotice = (item: NoticeItem) => {
    const normalized: NoticeItem = {
      ...item,
      id: isValidUuid(item.id) ? item.id : generateUuid(),
    };
    const updated = [normalized, ...notices];
    updateNotices(updated);
  };

  const deleteNotice = (id: string) => {
    const updated = notices.filter((n) => n.id !== id);
    setNoticesState(updated);
    safeWriteLocal(NOTICES_KEY, updated);
    triggerUpdate();
    if (isValidUuid(id)) {
      syncAdminMutation("delete", "notices", undefined, id).catch(() => {});
    }
  };

  const toggleNoticeStatus = (
    id: string,
    newStatus: "active" | "completed" | "archived"
  ) => {
    const updated = notices.map((n) =>
      n.id === id ? { ...n, status: newStatus } : n
    );
    setNoticesState(updated);
    safeWriteLocal(NOTICES_KEY, updated);
    triggerUpdate();
    if (isValidUuid(id)) {
      syncAdminMutation("update", "notices", { status: newStatus }, id).catch(() => {});
    }
  };

  // 6. Donors & Blood Requests
  const updateDonors = (newDonors: BloodDonor[]) => {
    setDonorsState(newDonors);
    safeWriteLocal(DONORS_KEY, newDonors);
    triggerUpdate();

    if (newDonors.length > 0 && isSupabaseConfigured()) {
      const latest = newDonors[0];
      syncAdminMutation("upsert", "blood_donors", {
        ...(isValidUuid(latest.id) ? { id: latest.id } : {}),
        name: latest.name,
        blood_group: latest.blood_group,
        phone: latest.phone,
        permanent_union: latest.union,
        current_area: latest.dhaka_area,
        is_available: latest.is_available,
      }).catch(() => {});
    }
  };

  const updateBloodRequests = (newRequests: BloodRequest[]) => {
    setBloodRequestsState(newRequests);
    safeWriteLocal(BLOOD_REQ_KEY, newRequests);
    triggerUpdate();
  };

  const addBloodRequest = (req: BloodRequest) => {
    const updated = [req, ...bloodRequests];
    updateBloodRequests(updated);

    if (isSupabaseConfigured()) {
      supabase
        .from("blood_requests")
        .insert([
          {
            patient_name: req.patient_name,
            blood_group: req.blood_group,
            required_units: req.units_needed || 1,
            hospital_name: req.hospital,
            contact_phone: req.contact_phone,
            urgency: req.date_needed,
            status: "active",
          },
        ])
        .then(() => {});
    }
  };

  // 7. SMS Marketing & Gateway Dispatch
  const sendSms = (log: Omit<SmsLog, "id" | "sent_at" | "status">) => {
    const newLog: SmsLog = {
      ...log,
      id: generateUuid(),
      sent_at: new Date().toISOString().slice(0, 16).replace("T", " "),
      status: "delivered",
    };
    const updatedLogs = [newLog, ...smsLogs];
    setSmsLogsState(updatedLogs);
    safeWriteLocal(SMS_LOGS_KEY, updatedLogs);

    if (typeof window !== "undefined") {
      fetch("/api/sms/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: log.sample_phone,
          message: log.message,
          recipient_type: log.recipient_type,
          recipient_target: log.recipient_target,
        }),
      }).catch((err) => console.error("SMS Gateway dispatch notice:", err));
    }

    const currentBalance = settings.smsBalance || 0;
    if (currentBalance > 0) {
      updateSettings({ smsBalance: Math.max(0, currentBalance - log.phone_count) });
    }
    triggerUpdate();
    return newLog;
  };

  // 8. Union Profiles
  const updateUnionProfiles = (newProfiles: UnionProfile[]) => {
    setUnionProfilesState(newProfiles);
    safeWriteLocal(UNIONS_KEY, newProfiles);
    triggerUpdate();

    for (const u of newProfiles) {
      syncAdminMutation("upsert", "union_profiles", {
        id: u.id,
        name: u.name,
        bengali_name: u.name,
        bio: u.description,
        chairman_name: u.chairman_name,
        chairman_phone: u.chairman_phone,
        members_json: u.ward_members || [],
        tourist_spots: u.tourist_spots || [],
      }).catch(() => {});
    }
  };

  // 9. Heritage Items
  const updateHeritageItems = (newHeritage: HeritageItem[]) => {
    setHeritageItemsState(newHeritage);
    safeWriteLocal(HERITAGE_KEY, newHeritage);
    triggerUpdate();

    if (newHeritage.length > 0) {
      const latest = newHeritage[0];
      syncAdminMutation("upsert", "heritage_items", {
        ...(isValidUuid(latest.id) ? { id: latest.id } : {}),
        title: latest.title,
        union_name: latest.union,
        description: latest.description,
        image_url: latest.image_url,
        video_url: latest.video_url || null,
        category: latest.category,
      }).catch(() => {});
    }
  };

  // 10. Events
  const updateEvents = (newEvents: EventItem[], updatedId?: string) => {
    setEventsState(newEvents);
    safeWriteLocal(EVENTS_KEY, newEvents);
    triggerUpdate();

    const target = updatedId
      ? newEvents.find((e) => e.id === updatedId)
      : newEvents[0];

    if (target) {
      syncAdminMutation("upsert", "events", {
        ...(isValidUuid(target.id) ? { id: target.id } : {}),
        title: target.title,
        date: target.date,
        time: target.time || "",
        venue: target.venue,
        description: target.description || "",
        banner_url: target.banner_url || null,
        video_url: target.video_url || null,
        status: target.status || "upcoming",
        year: target.year || "২০২৬",
      }).catch(() => {});
    }
  };

  const addEvent = (item: EventItem) => {
    const normalized: EventItem = {
      ...item,
      id: isValidUuid(item.id) ? item.id : generateUuid(),
    };
    const updated = [normalized, ...events];
    updateEvents(updated);
  };

  const deleteEvent = (id: string) => {
    const updated = events.filter((e) => e.id !== id);
    setEventsState(updated);
    safeWriteLocal(EVENTS_KEY, updated);
    triggerUpdate();
    if (isValidUuid(id)) {
      syncAdminMutation("delete", "events", undefined, id).catch(() => {});
    }
  };

  // 11. Gallery
  const updateGallery = (newGallery: GalleryItem[]) => {
    setGalleryState(newGallery);
    safeWriteLocal(GALLERY_KEY, newGallery);
    triggerUpdate();
  };

  const addGalleryItem = (item: GalleryItem) => {
    const normalized: GalleryItem = {
      ...item,
      id: isValidUuid(item.id) ? item.id : generateUuid(),
    };
    const updated = [normalized, ...gallery];
    updateGallery(updated);
    syncAdminMutation("upsert", "gallery_items", {
      id: normalized.id,
      title: normalized.title,
      event_year: normalized.event_year,
      category: normalized.category,
      image_url: normalized.image_url,
      video_url: normalized.video_url || null,
      caption: normalized.caption || null,
      date: normalized.date || null,
      news_link: normalized.news_link || null,
    }).catch(() => {});
  };

  const deleteGalleryItem = (id: string) => {
    const updated = gallery.filter((g) => g.id !== id);
    updateGallery(updated);
    if (isValidUuid(id)) {
      syncAdminMutation("delete", "gallery_items", undefined, id).catch(() => {});
    }
  };

  // 12. Welfare Applications
  const updateWelfareApplications = (newApps: WelfareApplication[]) => {
    setWelfareApplicationsState(newApps);
    safeWriteLocal(WELFARE_KEY, newApps);
    triggerUpdate();
  };

  const addWelfareApplication = (app: WelfareApplication) => {
    const updated = [app, ...welfareApplications];
    updateWelfareApplications(updated);

    if (isSupabaseConfigured()) {
      supabase
        .from("welfare_applications")
        .insert([
          {
            tracking_id: app.id,
            applicant_name: app.applicant_name,
            phone: app.phone,
            union_name: app.union,
            village: app.village,
            category: app.category,
            amount_requested: app.amount_requested,
            description: app.description,
            status: app.status,
          },
        ])
        .then(() => {});
    }
  };

  const updateWelfareStatus = (
    id: string,
    status: WelfareApplication["status"]
  ) => {
    const updated = welfareApplications.map((w) =>
      w.id === id ? { ...w, status } : w
    );
    updateWelfareApplications(updated);
    if (isValidUuid(id)) {
      syncAdminMutation("update", "welfare_applications", { status }, id).catch(
        () => {}
      );
    }
  };

  const deleteWelfareApplication = (id: string) => {
    const updated = welfareApplications.filter((w) => w.id !== id);
    updateWelfareApplications(updated);
    if (isValidUuid(id)) {
      syncAdminMutation("delete", "welfare_applications", undefined, id).catch(
        () => {}
      );
    }
  };

  // 13. Clear / Reset Data (Admin Protected)
  const clearSectionData = async (scope: string) => {
    const res = await fetch("/api/admin/clear-data", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scope }),
    });
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      throw new Error(data.message || "ডেটা মুছে ফেলতে ব্যর্থ হয়েছে।");
    }

    switch (scope) {
      case "notices":
        setNoticesState([]);
        safeWriteLocal(NOTICES_KEY, []);
        break;
      case "events":
        setEventsState([]);
        safeWriteLocal(EVENTS_KEY, []);
        break;
      case "committee":
        setCommitteeState([]);
        safeWriteLocal(COMMITTEE_KEY, []);
        break;
      case "donors":
        setDonorsState([]);
        safeWriteLocal(DONORS_KEY, []);
        break;
      case "blood_requests":
        setBloodRequestsState([]);
        safeWriteLocal(BLOOD_REQ_KEY, []);
        break;
      case "members":
        setMembersState([]);
        setPendingMembersState([]);
        setPaymentsState([]);
        safeWriteLocal(MEMBERS_KEY, []);
        safeWriteLocal(PENDING_MEMBERS_KEY, []);
        safeWriteLocal(PAYMENTS_KEY, []);
        break;
      case "payments":
        setPaymentsState([]);
        safeWriteLocal(PAYMENTS_KEY, []);
        break;
      case "pending_members":
        setPendingMembersState([]);
        safeWriteLocal(PENDING_MEMBERS_KEY, []);
        break;
      case "unions":
        setUnionProfilesState([]);
        safeWriteLocal(UNIONS_KEY, []);
        break;
      case "constitution":
        setClausesState([]);
        safeWriteLocal(CLAUSES_KEY, []);
        break;
      case "gallery":
        setGalleryState([]);
        safeWriteLocal(GALLERY_KEY, []);
        break;
      case "heritage":
        setHeritageItemsState([]);
        safeWriteLocal(HERITAGE_KEY, []);
        break;
      case "welfare":
        setWelfareApplicationsState([]);
        safeWriteLocal(WELFARE_KEY, []);
        break;
      case "sms_logs":
        setSmsLogsState([]);
        safeWriteLocal(SMS_LOGS_KEY, []);
        break;
      default:
        break;
    }

    triggerUpdate();
    return data;
  };

  const clearAllData = async () => {
    const res = await fetch("/api/admin/clear-data", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scope: "all" }),
    });
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      throw new Error(data.message || "সব ডেটা মুছে ফেলতে ব্যর্থ হয়েছে।");
    }

    setNoticesState([]);
    setCommitteeState([]);
    setMembersState([]);
    setPendingMembersState([]);
    setDonorsState([]);
    setClausesState([]);
    setUnionProfilesState([]);
    setHeritageItemsState([]);
    setEventsState([]);
    setGalleryState([]);
    setSmsLogsState([]);
    setBloodRequestsState([]);
    setWelfareApplicationsState([]);
    setPaymentsState([]);
    setCurrentUserState(null);

    const resetSettings: SiteSettings = {
      ...defaultSiteSettings,
      contactAddress: settings.contactAddress,
      contactPhone: settings.contactPhone,
      contactEmail: settings.contactEmail,
      bkashNumber: settings.bkashNumber,
      generalSecretaryName: settings.generalSecretaryName,
      generalSecretarySignatureUrl: settings.generalSecretarySignatureUrl,
      constitutionPdfUrl: settings.constitutionPdfUrl,
      statMembers: "০ জন",
      statExecutive: "০ জন",
      statDonors: "০ জন",
      smsBalance: 0,
      offlineCollectedAmount: 0,
      announcementTicker: "",
    };
    setSettingsState(resetSettings);

    safeWriteLocal(NOTICES_KEY, []);
    safeWriteLocal(COMMITTEE_KEY, []);
    safeWriteLocal(MEMBERS_KEY, []);
    safeWriteLocal(PENDING_MEMBERS_KEY, []);
    safeWriteLocal(DONORS_KEY, []);
    safeWriteLocal(CLAUSES_KEY, []);
    safeWriteLocal(UNIONS_KEY, []);
    safeWriteLocal(HERITAGE_KEY, []);
    safeWriteLocal(EVENTS_KEY, []);
    safeWriteLocal(GALLERY_KEY, []);
    safeWriteLocal(SMS_LOGS_KEY, []);
    safeWriteLocal(BLOOD_REQ_KEY, []);
    safeWriteLocal(WELFARE_KEY, []);
    safeWriteLocal(PAYMENTS_KEY, []);
    safeWriteLocal(SETTINGS_KEY, resetSettings);
    try {
      localStorage.removeItem(CURRENT_USER_KEY);
    } catch {
      // Ignore
    }

    triggerUpdate();
    return data;
  };

  return {
    settings,
    updateSettings,
    notices,
    updateNotices,
    addNotice,
    deleteNotice,
    toggleNoticeStatus,
    committee,
    updateCommittee,
    deleteCommitteeMember,
    members,
    updateMembers,
    pendingMembers,
    registerMember,
    addOfflineMember,
    approveMember,
    rejectMember,
    blockMember,
    unblockMember,
    deleteMember,
    updateMemberProfile,
    loginMember,
    logoutMember,
    currentUser,
    donors,
    updateDonors,
    bloodRequests,
    updateBloodRequests,
    addBloodRequest,
    welfareApplications,
    updateWelfareApplications,
    addWelfareApplication,
    updateWelfareStatus,
    deleteWelfareApplication,
    clauses,
    updateClauses,
    addClause,
    deleteClause,
    unionProfiles,
    updateUnionProfiles,
    heritageItems,
    updateHeritageItems,
    events,
    updateEvents,
    addEvent,
    deleteEvent,
    gallery,
    updateGallery,
    addGalleryItem,
    deleteGalleryItem,
    smsLogs,
    sendSms,
    payments,
    clearAllData,
    clearSectionData,
    refreshData,
    isLoaded,
  };
}
