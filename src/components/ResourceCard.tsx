"use client";

import { motion } from 'framer-motion';
import BookmarkButton from '@/components/BookmarkButton';

export interface Resource {
  id: string;
  title: string;
  category: 'Treatment' | 'Hospital' | 'Lifestyle' | 'General';
  sentiment?: 'Recommended' | 'Wary';
  content: string;
  authorName?: string;
  createdAt?: { seconds: number } | null;
  mediaUrls?: string[];
  videoUrl?: string;
}

export default function ResourceCard({ resource }: { resource: Resource }) {
  const isHospital = resource.category === 'Hospital';
  const isWary = resource.sentiment === 'Wary';

  return (
    <motion.div
      id={resource.id}
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-50px" }}
      transition={{ duration: 0.5 }}
      className="h-full scroll-mt-28"
    >
      <div className="bg-white border border-gray-100 p-6 rounded-2xl shadow-sm hover:shadow-md hover:border-[#008080]/20 transition-all duration-300 h-full flex flex-col relative overflow-hidden group">
        {/* Sentiment Badge for Hospitals */}
        {isHospital && (
          <div className={`absolute top-0 right-0 left-0 px-4 py-1.5 text-[10px] font-bold uppercase tracking-widest text-white text-center ${isWary ? 'bg-orange-600' : 'bg-[#008080]'}`}>
            {isWary ? '⚠️ Proceed with Caution' : '👍 Highly Recommended'}
          </div>
        )}

        <div className={`flex justify-between items-start mb-3 ${isHospital ? 'mt-4' : ''}`}>
          <span className="text-xs font-bold tracking-widest text-[#008080] uppercase px-2 py-1 bg-[#008080]/5 rounded-md">
            {resource.category}
          </span>
          <span className="text-[11px] font-semibold text-gray-700 bg-gray-100 px-2 py-1 rounded-md">Personal experience</span>
          {resource.videoUrl && (
             <span className="text-xs px-2 py-1 bg-gray-100 text-gray-600 rounded-md font-medium shadow-sm">🎬 Video</span>
          )}
        </div>

        {resource.mediaUrls && resource.mediaUrls.length > 0 && (
          <div className="mb-4 -mx-6 h-48 overflow-hidden relative border-y border-gray-100 bg-gray-50">
             {/* eslint-disable-next-line @next/next/no-img-element */}
             <img src={resource.mediaUrls[0]} alt="Resource visual" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
          </div>
        )}

        <h2 className="font-bold text-lg mb-3 text-gray-900 group-hover:text-[#008080] transition-colors block">
          {resource.title}
        </h2>
        
        <p className="text-gray-700 text-sm leading-relaxed whitespace-pre-wrap flex-grow">
          {resource.content}
        </p>

        <div className="mt-4">
          <BookmarkButton kind="resource" targetId={resource.id} title={resource.title} compact />
        </div>

        {(resource.createdAt || resource.authorName) && (
          <div className="mt-6 pt-4 border-t border-gray-50 flex justify-between items-center gap-4">
             <span className="text-[10px] text-gray-600 font-bold uppercase tracking-widest">
               {resource.authorName || "Anonymous"}
             </span>
             {resource.createdAt && (
               <span className="text-[10px] text-gray-600 font-medium whitespace-nowrap">
                 {new Date(resource.createdAt.seconds * 1000).toLocaleDateString()}
               </span>
             )}
          </div>
        )}
      </div>
    </motion.div>
  );
}
