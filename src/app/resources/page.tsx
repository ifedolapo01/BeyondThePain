"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import LibraryView from "@/components/LibraryView";
import CommunityTips from "@/components/CommunityTips";

const VIEWS = [
  { id: "library", label: "Resource library", href: "/resources" },
  { id: "tips", label: "Community tips", href: "/resources?view=tips" },
] as const;

function ResourceCentre() {
  const params = useSearchParams();
  const view = params.get("view") === "tips" ? "tips" : "library";

  return (
    <>
      <nav aria-label="Resource centre sections" className="flex p-1.5 bg-gray-100 rounded-2xl mb-10 max-w-md mx-auto border border-gray-200">
        {VIEWS.map((v) => (
          <Link
            key={v.id}
            href={v.href}
            scroll={false}
            aria-current={view === v.id ? "page" : undefined}
            className={`flex-1 text-center py-3 px-4 rounded-xl text-sm font-bold transition-colors ${
              view === v.id ? "bg-white text-secondary shadow-md" : "text-gray-700 hover:text-gray-900"
            }`}
          >
            {v.label}
          </Link>
        ))}
      </nav>
      {view === "tips" ? <CommunityTips /> : <LibraryView />}
    </>
  );
}

export default function ResourcesPage() {
  return (
    <div className="max-w-5xl mx-auto pt-8 px-4">
      <div className="mb-8 text-center">
        <h1 className="text-4xl font-black tracking-tight text-gray-900 mb-4">
          Resource <span className="text-secondary">Centre</span>
        </h1>
        <p className="text-gray-700 max-w-2xl mx-auto text-lg leading-relaxed">
          Trusted information and support for sickle cell warriors and everyone around them. The library lists resources
          our team has checked, each with its source named; community tips are personal experience from members.
        </p>
      </div>
      <Suspense
        fallback={
          <div className="flex justify-center py-20">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-secondary"></div>
          </div>
        }
      >
        <ResourceCentre />
      </Suspense>
    </div>
  );
}
