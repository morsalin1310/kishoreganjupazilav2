"use client";

import { useState, useEffect } from "react";
import { useSiteStore } from "@/lib/siteStore";
import { BookOpen, Download, Search, ChevronDown, ChevronUp, FileText, CheckCircle2, ExternalLink } from "lucide-react";

export default function ConstitutionPage() {
  const { clauses, settings, refreshData } = useSiteStore();
  const [openClause, setOpenClause] = useState<number | null>(0);
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    refreshData().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rawPdfUrl = (settings.constitutionPdfUrl || "").trim();
  const pdfUrl =
    rawPdfUrl && rawPdfUrl !== "/docs/kusd_constitution_2026.pdf"
      ? rawPdfUrl
      : "";

  const filteredClauses = clauses.filter(
    (c) =>
      c.clause.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.content.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="min-h-screen pt-28 sm:pt-32 pb-16 px-4 sm:px-6 lg:px-8 bg-[#FDFBF7] font-bangla">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-emerald-100 text-[#07261B] text-xs font-bold mb-3">
            <BookOpen className="w-3.5 h-3.5 text-[#FBBF24]" />
            গঠনতন্ত্র ও বিধিমালা
          </div>
          <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-[#07261B]">
            কিশোরগঞ্জ উপজেলা সমিতি — পূর্ণাঙ্গ গঠনতন্ত্র
          </h1>
          <p className="text-slate-600 text-xs sm:text-sm mt-2 max-w-xl mx-auto">
            সমিতির আদর্শ, সদস্যপদের নিয়মাবলী, অধিকার, নির্বাচন ও সাংগঠনিক তহবিল পরিচালনার ১ থেকে {clauses.length}টি ধারা।
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {pdfUrl ? (
              <>
                <a
                  href={pdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold bg-emerald-50 text-[#07261B] border border-emerald-200 hover:bg-emerald-100 shadow-xs transition-all flex items-center gap-2"
                >
                  <ExternalLink className="w-4 h-4 text-[#07261B]" />
                  গঠনতন্ত্র PDF দেখুন
                </a>
                <a
                  href={pdfUrl}
                  download="kusd_constitution_2026.pdf"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-6 py-2.5 rounded-full text-xs sm:text-sm font-bold bg-[#07261B] text-[#FBBF24] hover:bg-[#0c402e] shadow-md transition-all flex items-center gap-2"
                >
                  <Download className="w-4 h-4 text-[#FBBF24]" />
                  সম্পূর্ণ গঠনতন্ত্র (PDF) ডাউনলোড
                </a>
              </>
            ) : (
              <span className="px-4 py-2 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                বর্তমানে কোনো গঠনতন্ত্র PDF আপলোড করা হয়নি।
              </span>
            )}
            <button
              onClick={() => window.print()}
              className="px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold border border-slate-300 text-slate-700 hover:bg-slate-100 flex items-center gap-1.5"
            >
              প্রিন্ট করুন
            </button>
          </div>
        </div>

        {/* Embedded PDF Preview (Desktop & Mobile accessible) */}
        {pdfUrl && (
          <div className="mb-8 bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
            <div className="px-4 sm:px-6 py-3 bg-emerald-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#07261B]">
                <FileText className="w-4 h-4 text-emerald-700" />
                <span>অফিশিয়াল গঠনতন্ত্র PDF প্রিভিউ</span>
              </div>
              <a
                href={pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-bold text-emerald-700 hover:underline flex items-center gap-1"
              >
                <span>পূর্ণ পর্দায় খুলুন</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
            <div className="hidden sm:block w-full h-[520px] bg-slate-100">
              <iframe
                src={pdfUrl}
                title="কিশোরগঞ্জ উপজেলা সমিতি গঠনতন্ত্র PDF"
                className="w-full h-full border-0"
              />
            </div>
            <div className="sm:hidden p-4 text-center space-y-2 bg-slate-50">
              <p className="text-xs text-slate-600">
                মোবাইল ডিভাইসে সম্পূর্ণ গঠনতন্ত্র পড়তে বা ডাউনলোড করতে নিচের বাটনে ট্যাপ করুন:
              </p>
              <a
                href={pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#07261B] text-[#FBBF24] text-xs font-bold"
              >
                <Download className="w-3.5 h-3.5" />
                <span>PDF খুলুন / ডাউনলোড</span>
              </a>
            </div>
          </div>
        )}

        {/* Search Filter */}
        <div className="relative mb-8">
          <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="ধারা নম্বর বা বিষয় দিয়ে গঠনতন্ত্রে খুঁজুন (উদা: চাঁদা, নির্বাচন, সদস্যপদ)..."
            className="w-full pl-11 pr-4 py-3 rounded-2xl border border-slate-200 bg-white text-xs sm:text-sm focus:border-[#07261B] shadow-xs outline-none"
          />
        </div>

        {/* Clauses Accordion */}
        {filteredClauses.length === 0 ? (
          <div className="bg-white rounded-3xl p-10 sm:p-14 border border-slate-200/80 text-center shadow-xs">
            <BookOpen className="w-10 h-10 text-emerald-700/60 mx-auto mb-3" />
            <h3 className="text-base sm:text-lg font-bold text-[#07261B] mb-1">
              বর্তমানে কোনো তথ্য যুক্ত করা হয়নি।
            </h3>
            <p className="text-xs sm:text-sm text-slate-500">
              অ্যাডমিন প্যানেল থেকে গঠনতন্ত্রের ধারা যুক্ত করলে এখানে প্রদর্শিত হবে।
            </p>
          </div>
        ) : (
        <div className="space-y-3">
          {filteredClauses.map((item, index) => {
            const isOpen = openClause === index;
            return (
              <div
                key={item.id || index}
                className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-xs transition-all"
              >
                <button
                  onClick={() => setOpenClause(isOpen ? null : index)}
                  className="w-full p-4 sm:p-5 flex items-center justify-between text-left hover:bg-slate-50/80 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-[#07261B] font-bold text-xs sm:text-sm font-mono border border-emerald-200 shrink-0">
                      {item.clause}
                    </span>
                    <h3 className="font-bold text-sm sm:text-base text-slate-800">
                      {item.title}
                    </h3>
                  </div>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-[#07261B] shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                </button>

                {isOpen && (
                  <div className="px-4 pb-5 sm:px-5 sm:pb-6 pt-1 text-slate-600 text-xs sm:text-sm leading-relaxed border-t border-slate-100">
                    <p className="bg-slate-50/70 p-4 rounded-xl border border-slate-100">
                      {item.content}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        )}
      </div>
    </div>
  );
}
