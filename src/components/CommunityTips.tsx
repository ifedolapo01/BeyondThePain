"use client";

import { useState, useEffect } from 'react';
import { collection, query, orderBy, where } from 'firebase/firestore';
import { getDocsOnline } from '@/lib/firestore-read';
import { db } from '@/lib/firebase';
import { motion, AnimatePresence } from 'framer-motion';
import ResourceCard, { Resource } from '@/components/ResourceCard';
import Link from 'next/link';
import { STATUS } from '@/lib/moderation';
import MedicalDisclaimer from '@/components/MedicalDisclaimer';

/** Community tips: personal experience shared by members, reviewed before publishing. */
export default function CommunityTips() {
  const [resources, setResources] = useState<Resource[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [activeCategory, setActiveCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  const categories = ['All', 'Hospital', 'Treatment', 'Lifestyle', 'General'];

  useEffect(() => {
    const fetchResources = async () => {
      try {
        const q = query(collection(db, "resources"), where("status", "==", STATUS.published), orderBy("createdAt", "desc"));
        const querySnapshot = await getDocsOnline(q);
        const fetchedResources: Resource[] = [];
        querySnapshot.forEach((doc) => {
          fetchedResources.push({ id: doc.id, ...doc.data() } as Resource);
        });
        setResources(fetchedResources);
      } catch (error) {
        console.error("Error fetching resources:", error);
        setLoadError(true);
      } finally {
        setLoading(false);
      }
    };

    fetchResources();
  }, []);

  // Saved-tip links point at /resources?view=tips#<id>; scroll there once the tips have loaded.
  useEffect(() => {
    if (loading) return;
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView({ block: "start" });
  }, [loading]);

  const filteredResources = resources.filter(res => {
    const matchesCategory = activeCategory === 'All' ? true : res.category === activeCategory;
    const matchesSearch = 
      res.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (res.content || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (res.category || '').toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  return (
    <div>
      <div className="mb-8 text-center">
        <p className="text-gray-700 max-w-2xl mx-auto leading-relaxed mb-6">
          Practical tips from people who live with sickle cell or support someone who does. Every tip is reviewed before
          it appears, but it reflects one person&apos;s experience: it isn&apos;t medical advice.
        </p>
        {/* Search Bar */}
        <div className="max-w-md mx-auto relative group">
          <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
            <svg className="h-5 w-5 text-gray-600 group-focus-within:text-[#008080] transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>
          <input
            type="text"
            placeholder="Search tips"
            aria-label="Search community tips"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="block w-full pl-11 pr-4 py-3 bg-white border border-gray-200 rounded-2xl leading-5 focus:outline-none focus:ring-2 focus:ring-[#008080]/20 focus:border-[#008080] transition-all shadow-sm text-sm"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute inset-y-0 right-0 pr-4 flex items-center text-gray-600 hover:text-gray-600"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>
      </div>

      <MedicalDisclaimer className="max-w-3xl mx-auto mb-10" />

      {/* Category Filter */}
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.2 }}
        className="flex gap-2 justify-start md:justify-center mb-10 flex-nowrap overflow-x-auto pb-2 px-1 scrollbar-none"
      >
        {categories.map((category) => (
          <button
            key={category}
            onClick={() => setActiveCategory(category)}
            className={`px-5 py-2 rounded-full text-sm font-bold transition-all duration-300 border whitespace-nowrap flex-shrink-0 ${
              activeCategory === category
                ? 'bg-[#008080] text-white border-[#008080] shadow-md shadow-[#008080]/20 scale-105'
                : 'bg-white border-gray-200 text-gray-500 hover:border-[#008080]/40 hover:text-[#008080]'
            }`}
          >
            {category}
          </button>
        ))}
      </motion.div>

      {loading ? (
        <div className="flex justify-center items-center py-24">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#008080]"></div>
        </div>
      ) : loadError ? (
        <div role="alert" className="text-center py-20 bg-white rounded-3xl border border-gray-200">
          <h3 className="text-xl font-bold text-gray-900 mb-2">We couldn&apos;t load community tips right now</h3>
          <p className="text-gray-600 mb-6">Please check your connection and try again.</p>
          <button onClick={() => window.location.reload()} className="text-[#008080] font-bold hover:underline">
            Try again
          </button>
        </div>
      ) : filteredResources.length > 0 ? (
        <motion.div 
          layout
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
        >
          <AnimatePresence mode='popLayout'>
            {filteredResources.map((resource) => (
              <ResourceCard key={resource.id} resource={resource} />
            ))}
          </AnimatePresence>
        </motion.div>
      ) : (
        <div className="text-center py-20 bg-white rounded-3xl border border-dashed border-gray-200">
           <div className="w-16 h-16 bg-[#008080]/10 rounded-full flex items-center justify-center mx-auto mb-4 text-xl">
             {searchQuery ? '🔍' : '💡'}
          </div>
          <h3 className="text-xl font-bold text-gray-900 mb-2">
            {searchQuery ? 'No matching tips found' : `No ${activeCategory.toLowerCase()} tips yet`}
          </h3>
          <p className="text-gray-500 mb-8 max-w-sm mx-auto">
            {searchQuery 
              ? "We couldn't find any tips matching your search. Try different keywords."
              : `Be the first to share helpful information in this category.`
            }
          </p>
          {searchQuery ? (
            <button
              onClick={() => setSearchQuery('')}
              className="text-[#008080] font-bold hover:underline"
            >
              Clear Search
            </button>
          ) : (
            <Link
              href="/submit?type=resource"
              className="inline-flex items-center justify-center px-8 py-3 rounded-full bg-[#008080] text-white hover:bg-[#006666] transition-all font-bold shadow-lg shadow-[#008080]/10"
            >
              Share a tip
            </Link>
          )}
        </div>
      )}

      {/* Floating CTA for Mobile */}
      <div className="fixed bottom-8 right-8 z-40 md:hidden">
        <Link 
          href="/submit?type=resource"
          aria-label="Share a tip or resource"
          className="w-14 h-14 rounded-full bg-[#008080] text-white flex items-center justify-center shadow-xl shadow-[#008080]/40 text-2xl"
        >
          +
        </Link>
      </div>
    </div>
  );
}
