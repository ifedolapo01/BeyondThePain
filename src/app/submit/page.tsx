"use client";

import { useState, Suspense } from 'react';
import StoryForm from '@/components/StoryForm';
import ResourceForm from '@/components/ResourceForm';
import ResourceSuggestionForm from '@/components/ResourceSuggestionForm';
import { motion, AnimatePresence } from 'framer-motion';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';

const TABS = [
  { id: 'story', label: 'Share a story', active: 'text-accent' },
  { id: 'resource', label: 'Share a tip', active: 'text-secondary' },
  { id: 'suggest', label: 'Suggest a resource', active: 'text-secondary' },
] as const;
type TabId = (typeof TABS)[number]['id'];

function SubmitFormContent() {
  const searchParams = useSearchParams();
  const requested = searchParams.get('type');
  const initialTab: TabId = requested === 'resource' || requested === 'suggest' ? requested : 'story';
  const [activeTab, setActiveTab] = useState<TabId>(initialTab);

  return (
    <>
      {/* Tab Switcher */}
      <div className="flex p-1.5 bg-gray-100 rounded-2xl mb-12 max-w-lg mx-auto shadow-inner border border-gray-200">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            aria-pressed={activeTab === tab.id}
            className={`flex-1 py-3 px-2 sm:px-4 rounded-xl text-sm font-bold transition-all duration-300 ${
              activeTab === tab.id ? `bg-white shadow-md ${tab.active}` : 'text-gray-600 hover:text-gray-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.25 }}
        >
          {activeTab === 'story' ? <StoryForm /> : activeTab === 'resource' ? <ResourceForm /> : <ResourceSuggestionForm />}
        </motion.div>
      </AnimatePresence>
    </>
  );
}

export default function SubmitPage() {
  return (
    <div className="max-w-2xl mx-auto pt-8 pb-20 px-4">
      <div className="text-center mb-10">
        <h1 className="text-3xl font-bold tracking-tight text-gray-900 mb-4">
          Share with the Community
        </h1>
        <p className="text-gray-600 max-w-lg mx-auto">
          Share a personal story, a practical tip from your own experience, or suggest a trusted resource for our library.
        </p>
        <p className="text-sm text-gray-600 mt-3">
          Already sent something? <Link href="/my-submissions" className="font-semibold underline">Check its progress</Link>.
        </p>
        <p className="text-sm text-gray-600 mt-1">
          Just want to send a few kind words? <Link href="/encouragement#leave-a-note" className="font-semibold underline">Leave a note on the encouragement wall</Link>.
        </p>
      </div>

      <Suspense fallback={<div className="flex justify-center py-20"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-accent"></div></div>}>
        <SubmitFormContent />
      </Suspense>
    </div>
  );
}
