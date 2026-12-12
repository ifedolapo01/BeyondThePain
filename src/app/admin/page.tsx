"use client";

import { useState, useEffect, useCallback } from 'react';
import { 
  collection, 
  getDocs, 
  query, 
  orderBy, 
  doc, 
  getDoc,
  serverTimestamp,
  collectionGroup,
  where,
  writeBatch,
  deleteField,
  type DocumentReference,
} from 'firebase/firestore';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { db, auth } from '@/lib/firebase';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { useIdleAuth } from '@/hooks/useIdleAuth';
import { STATUS, effectiveStatus } from '@/lib/moderation';
import { contributorLabel, contributorTypeOf, type ContributorTypeId, type Topic } from '@/lib/taxonomy';
import { fetchTopics } from '@/lib/stories';
import TopicManager from '@/components/admin/TopicManager';
import StoryClassifier from '@/components/admin/StoryClassifier';
import PromptManager from '@/components/admin/PromptManager';
import LibraryManager from '@/components/admin/LibraryManager';
import { syncOwnerStatus } from '@/lib/submissions';
import ReportsQueue from '@/components/admin/ReportsQueue';
import ModerationLogView from '@/components/admin/ModerationLogView';
import AdminInsights from '@/components/admin/AdminInsights';
import AdminOverview from '@/components/admin/AdminOverview';
import ContentEditor from '@/components/admin/ContentEditor';

type Tab = 'stories' | 'resources' | 'comments' | 'topics' | 'prompts' | 'library' | 'reports' | 'log' | 'insights';
/** Tabs that manage their own data instead of the moderation queue. */
const MANAGER_TABS: Tab[] = ['reports', 'library', 'topics', 'prompts', 'log', 'insights'];
const MANAGER_TAB_LABEL: Partial<Record<Tab, string>> = {
  reports: 'Reports',
  library: 'Library',
  topics: 'Topics',
  prompts: 'Prompts',
  log: 'Log',
  insights: 'Insights',
};
type ViewMode = 'pending' | 'active' | 'archived';
type ModerationAction = 'approve' | 'reject' | 'archive';
type AdminState = 'checking' | 'admin' | 'not-admin';

interface LegacyScan {
  stories: DocumentReference[];
  resources: DocumentReference[];
  heldResources: DocumentReference[]; // legacy negative hospital reviews: sent to review, not published
  comments: DocumentReference[];
}

const BATCH_LIMIT = 400;

interface ModerateItem {
  id: string;
  type: Tab;
  title?: string;
  content?: string; // Full content for resources
  story?: string;   // Full content for stories
  snippet?: string;
  authorName?: string;
  status?: string;
  moderationReason?: string;
  category?: string;
  sentiment?: string;
  contributorType?: ContributorTypeId;
  topic?: string | null;
  featured?: boolean;
  isComment?: boolean;
  parentStoryId?: string;
  createdAt?: { seconds: number } | null;
}

interface CommentItem {
  id: string;
  authorName: string;
  content: string;
  status?: string;
  moderationReason?: string;
}

export default function AdminDashboard() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<Tab>('stories');
  const [viewMode, setViewMode] = useState<ViewMode>('pending');
  const [adminState, setAdminState] = useState<AdminState>('checking');
  const [actionError, setActionError] = useState<string | null>(null);
  const [legacy, setLegacy] = useState<LegacyScan | null>(null);
  const [isBackfilling, setIsBackfilling] = useState(false);
  const [backfillResult, setBackfillResult] = useState<string | null>(null);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [overviewKey, setOverviewKey] = useState(0);
  const [items, setItems] = useState<ModerateItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isFetching, setIsFetching] = useState(false);
  
  // Detail View State
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const [storyComments, setStoryComments] = useState<CommentItem[]>([]);
  const [isFetchingComments, setIsFetchingComments] = useState(false);

  // Archiving State
  const [archiveTarget, setArchiveTarget] = useState<{id: string, type: string, parentStoryId?: string, action: ModerationAction} | null>(null);
  const [reason, setReason] = useState('');
  const [isArchiving, setIsArchiving] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const router = useRouter();

  // Auth Check
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      // Anonymous visitor sessions (used for reactions and bookmarks) are not admin sign-ins.
      if (!user || user.isAnonymous) {
        setUser(null);
        setLoading(false);
        router.push('/admin/login');
        return;
      }
      setUser(user);
      // Being signed in is not enough: the account must be listed in /admins.
      // Firestore rules enforce the same check on every admin read and write.
      try {
        const adminDoc = await getDoc(doc(db, 'admins', user.uid));
        setAdminState(adminDoc.exists() ? 'admin' : 'not-admin');
      } catch (error) {
        console.error('Admin check failed:', error);
        setAdminState('not-admin');
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, [router]);

  // Declared before effects to satisfy react-hooks/immutability
  const fetchData = useCallback(async () => {
    if (MANAGER_TABS.includes(activeTab)) return;
    setIsFetching(true);
    setFetchError(null);
    try {
      const fetchedItems: ModerateItem[] = [];

      if (activeTab === 'comments') {
        // Only fetch archived comments for this tab
        try {
          const commentsQ = query(collectionGroup(db, "comments"), where("status", "==", "archived"));
          const commentsSnap = await getDocs(commentsQ);
          commentsSnap.forEach(docSnap => {
            const data = docSnap.data();
            const pathParts = docSnap.ref.path.split('/');
            const storyId = pathParts[1];
            fetchedItems.push({
              id: docSnap.id,
              type: 'stories',
              isComment: true,
              parentStoryId: storyId,
              title: data.title as string | undefined,
              content: data.content as string | undefined,
              story: data.story as string | undefined,
              snippet: data.snippet as string | undefined,
              authorName: data.authorName as string | undefined,
              status: data.status as string | undefined,
              moderationReason: data.moderationReason as string | undefined,
              category: data.category as string | undefined,
              createdAt: data.createdAt as { seconds: number } | null | undefined,
            });
          });
        } catch (err) {
          console.error("Error fetching archived comments:", err);
        }
      } else {
        const collectionName = activeTab === 'stories' ? "stories" : "resources";
        const q = query(collection(db, collectionName), orderBy("createdAt", "desc"));
        const snap = await getDocs(q);
        snap.forEach(docSnap => {
          const data = docSnap.data();
          const status = effectiveStatus(data);
          const matches =
            (viewMode === 'pending' && status === STATUS.pending) ||
            (viewMode === 'active' && status === STATUS.published) ||
            (viewMode === 'archived' && (status === STATUS.archived || status === STATUS.rejected));
          if (matches) {
            fetchedItems.push({
              id: docSnap.id,
              type: activeTab,
              title: data.title as string | undefined,
              content: data.content as string | undefined,
              story: data.story as string | undefined,
              snippet: data.snippet as string | undefined,
              authorName: data.authorName as string | undefined,
              status: data.status as string | undefined,
              moderationReason: data.moderationReason as string | undefined,
              contributorType: activeTab === 'stories' ? contributorTypeOf(data) : undefined,
              topic: activeTab === 'stories' ? ((data.topic as string | undefined) ?? null) : undefined,
              featured: activeTab === 'stories' && data.featured === true,
              category: data.category as string | undefined,
              sentiment: data.sentiment as string | undefined,
              createdAt: data.createdAt as { seconds: number } | null | undefined,
            });
          }
        });
      }

      // Sort results by createdAt if available
      fetchedItems.sort((a, b) => {
        const timeA = a.createdAt?.seconds ?? 0;
        const timeB = b.createdAt?.seconds ?? 0;
        return timeB - timeA;
      });

      setItems(fetchedItems);
    } catch (error) {
      const e = error as { code?: string; message?: string };
      console.error("Error fetching data:", error);
      if (e.code === 'failed-precondition' || e.message?.includes('index')) {
        setFetchError("This query requires a Firestore index. Please check your browser console for the direct link to create it, or wait a few minutes if you just created it.");
      } else {
        setFetchError("Failed to fetch data from the database.");
      }
    } finally {
      setIsFetching(false);
    }
  }, [activeTab, viewMode]);

  const fetchStoryComments = useCallback(async (storyId: string) => {
    setIsFetchingComments(true);
    try {
      const q = query(collection(db, "stories", storyId, "comments"), orderBy("createdAt", "desc"));
      const snap = await getDocs(q);
      const comments: CommentItem[] = [];
      snap.forEach(docSnap => {
        const data = docSnap.data();
        comments.push({
          id: docSnap.id,
          authorName: data.authorName as string,
          content: data.content as string,
          status: data.status as string | undefined,
          moderationReason: data.moderationReason as string | undefined,
        });
      });
      setStoryComments(comments);
    } catch (error) {
      console.error("Error fetching comments:", error);
    } finally {
      setIsFetchingComments(false);
    }
  }, []);

  // Data Fetching — setExpandedItemId(null) is handled by the tab/view-mode click handlers
  useEffect(() => {
    if (adminState !== 'admin') return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchData();
  }, [adminState, activeTab, viewMode, fetchData]);

  // Topic labels for the story list and the perspective/topic editor.
  useEffect(() => {
    if (adminState !== 'admin' || MANAGER_TABS.includes(activeTab)) return;
    fetchTopics({ activeOnly: false }).then(setTopics).catch(e => console.error('Topics failed to load:', e));
  }, [adminState, activeTab]);

  // Find content created before publication statuses existed.
  const scanLegacy = useCallback(async () => {
    try {
      const [storiesSnap, resourcesSnap, commentsSnap] = await Promise.all([
        getDocs(collection(db, 'stories')),
        getDocs(collection(db, 'resources')),
        getDocs(collectionGroup(db, 'comments')),
      ]);
      const scan: LegacyScan = { stories: [], resources: [], heldResources: [], comments: [] };
      storiesSnap.forEach(d => { if (!d.data().status) scan.stories.push(d.ref); });
      resourcesSnap.forEach(d => {
        const data = d.data();
        if (data.status) return;
        if (data.sentiment === 'Wary') scan.heldResources.push(d.ref);
        else scan.resources.push(d.ref);
      });
      commentsSnap.forEach(d => { if (!d.data().status) scan.comments.push(d.ref); });
      setLegacy(scan);
    } catch (error) {
      console.error('Legacy scan failed:', error);
    }
  }, []);

  useEffect(() => {
    if (adminState !== 'admin') return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    scanLegacy();
  }, [adminState, scanLegacy]);

  // Fetch comments when a story is expanded
  useEffect(() => {
    if (expandedItemId && activeTab === 'stories') {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      fetchStoryComments(expandedItemId);
    }
  }, [expandedItemId, activeTab, fetchStoryComments]);


  const refFor = (target: { id: string; type: string; parentStoryId?: string }) => {
    if (target.type === 'stories') return doc(db, 'stories', target.id);
    if (target.type === 'resources') return doc(db, 'resources', target.id);
    if (target.type === 'comment' && target.parentStoryId) {
      return doc(db, 'stories', target.parentStoryId, 'comments', target.id);
    }
    return null;
  };

  /** Applies a moderation decision and records it in the append-only moderation log, atomically. */
  const moderate = async (
    target: { id: string; type: string; parentStoryId?: string },
    action: ModerationAction,
    reasonText?: string
  ) => {
    const docRef = refFor(target);
    if (!docRef || !user) return false;

    const newStatus =
      action === 'approve' ? STATUS.published : action === 'reject' ? STATUS.rejected : STATUS.archived;

    const batch = writeBatch(db);
    batch.update(docRef, {
      status: newStatus,
      moderationReason: reasonText || null,
      moderatedAt: serverTimestamp(),
      moderatedBy: user.uid,
      ...(action === 'approve' ? { publishedAt: serverTimestamp() } : {}),
    });
    // Keep the sender's "My submissions" status in step (comments have no owner record).
    if (target.type !== 'comment') await syncOwnerStatus(batch, docRef, newStatus);
    batch.set(doc(collection(db, 'moderationLog')), {
      action,
      targetPath: docRef.path,
      reason: reasonText || null,
      adminUid: user.uid,
      at: serverTimestamp(),
    });
    await batch.commit();
    return true;
  };

  /** Features or unfeatures a published story on the homepage, and logs the decision. */
  const handleToggleFeatured = async (item: ModerateItem) => {
    if (!user) return;
    setActionError(null);
    setBusyItemId(item.id);
    const next = !item.featured;
    try {
      const ref = doc(db, 'stories', item.id);
      const batch = writeBatch(db);
      batch.update(ref, next
        ? { featured: true, featuredAt: serverTimestamp() }
        : { featured: false, featuredAt: deleteField() });
      batch.set(doc(collection(db, 'moderationLog')), {
        action: next ? 'feature' : 'unfeature',
        targetPath: ref.path,
        reason: null,
        adminUid: user.uid,
        at: serverTimestamp(),
      });
      await batch.commit();
      setItems(prev => prev.map(i => i.id === item.id ? { ...i, featured: next } : i));
    } catch (error) {
      console.error('Error updating featured state:', error);
      setActionError('Could not update the featured story. Please try again.');
    } finally {
      setBusyItemId(null);
    }
  };

  const handleApprove = async (item: ModerateItem) => {
    setActionError(null);
    setBusyItemId(item.id);
    try {
      await moderate({ id: item.id, type: item.type }, 'approve');
      setItems(prev => prev.filter(i => i.id !== item.id));
      setExpandedItemId(null);
    } catch (error) {
      console.error('Error approving:', error);
      setActionError('Approval failed. Please check your connection and try again.');
    } finally {
      setBusyItemId(null);
    }
  };

  const handleArchive = async () => {
    if (!archiveTarget || !reason.trim()) return;
    setIsArchiving(true);
    setActionError(null);
    try {
      const ok = await moderate(archiveTarget, archiveTarget.action, reason.trim());
      if (ok) {
        if (archiveTarget.type === 'comment') {
          setStoryComments(storyComments.map(c =>
            c.id === archiveTarget.id ? { ...c, status: 'archived', moderationReason: reason.trim() } : c
          ));
        } else {
          setItems(items.filter(item => item.id !== archiveTarget.id));
          setExpandedItemId(null);
        }
        setArchiveTarget(null);
        setReason('');
      }
    } catch (error) {
      console.error("Error moderating:", error);
      setActionError(`The ${archiveTarget.action} action failed. Please try again.`);
      setArchiveTarget(null);
    } finally {
      setIsArchiving(false);
    }
  };

  /** One-time setup: give legacy content an explicit status so public queries can find it. */
  const handleBackfill = async () => {
    if (!legacy || !user) return;
    setIsBackfilling(true);
    setBackfillResult(null);
    setActionError(null);
    try {
      const updates: { ref: DocumentReference; status: string }[] = [
        ...legacy.stories.map(ref => ({ ref, status: STATUS.published })),
        ...legacy.resources.map(ref => ({ ref, status: STATUS.published })),
        ...legacy.heldResources.map(ref => ({ ref, status: STATUS.pending })),
        ...legacy.comments.map(ref => ({ ref, status: STATUS.published })),
      ];
      for (let i = 0; i < updates.length; i += BATCH_LIMIT) {
        const batch = writeBatch(db);
        updates.slice(i, i + BATCH_LIMIT).forEach(u => batch.update(u.ref, { status: u.status }));
        await batch.commit();
      }
      const summary =
        `${legacy.stories.length} stories, ${legacy.resources.length} resources and ` +
        `${legacy.comments.length} comments marked as published; ` +
        `${legacy.heldResources.length} negative hospital reviews moved to Pending for review.`;
      const logBatch = writeBatch(db);
      logBatch.set(doc(collection(db, 'moderationLog')), {
        action: 'backfill',
        targetPath: '*',
        reason: summary,
        adminUid: user.uid,
        at: serverTimestamp(),
      });
      await logBatch.commit();
      setBackfillResult(summary);
      await scanLegacy();
      fetchData();
    } catch (error) {
      console.error('Backfill failed:', error);
      setActionError('Setup did not finish. Nothing is lost: run it again to complete the remaining items.');
    } finally {
      setIsBackfilling(false);
    }
  };

  const handleLogout = async () => {
    localStorage.removeItem('admin_last_active');
    await signOut(auth);
    router.push('/admin/login');
  };

  const filteredItems = items.filter(item => {
    const query = searchQuery.toLowerCase();
    return (
      item.id.toLowerCase().includes(query) ||
      (item.title || '').toLowerCase().includes(query) ||
      (item.content || '').toLowerCase().includes(query) ||
      (item.story || '').toLowerCase().includes(query) ||
      (item.snippet || '').toLowerCase().includes(query) ||
      (item.authorName || '').toLowerCase().includes(query)
    );
  });

  // Auto-logout after 5 minutes of inactivity
  const { timeRemaining } = useIdleAuth(300000, handleLogout);

  const formatTime = (ms: number) => {
    const minutes = Math.floor(ms / 60000);
    const seconds = Math.floor((ms % 60000) / 1000);
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-accent"></div>
    </div>
  );

  if (!user || adminState === 'checking') return null;

  if (adminState === 'not-admin') {
    return (
      <div className="min-h-[60vh] flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-white rounded-3xl border border-gray-100 shadow-sm p-8 text-center">
          <h1 className="text-2xl font-black text-gray-900 mb-3">No admin access</h1>
          <p className="text-gray-600 mb-6">
            You&apos;re signed in as {user.email}, but this account hasn&apos;t been given admin access.
          </p>
          <button
            onClick={handleLogout}
            className="px-6 py-3 rounded-xl bg-accent text-white font-bold hover:bg-accent-hover transition-colors"
          >
            Sign out
          </button>
        </div>
      </div>
    );
  }

  const legacyTotal = legacy
    ? legacy.stories.length + legacy.resources.length + legacy.heldResources.length + legacy.comments.length
    : 0;

  return (
    <div className="max-w-6xl mx-auto py-10 px-4">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-12">
        <div className="flex-1">
          <h1 className="text-3xl font-black text-gray-900 leading-none">Moderation <span className="text-accent">Desk</span></h1>
          <p className="text-gray-500 mt-2">Managing community health and safety</p>
          
          {/* Admin Search Bar */}
          <div className="mt-6 max-w-md relative group">
            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
              <svg className="h-4 w-4 text-gray-600 group-focus-within:text-accent transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
            <input
              type="text"
              placeholder="Search by ID, Title, Author or Content..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="block w-full pl-10 pr-4 py-2.5 bg-white border border-gray-100 rounded-xl leading-5 focus:outline-none focus:ring-2 focus:ring-accent/10 focus:border-accent transition-all shadow-sm text-xs font-medium"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute inset-y-0 right-0 pr-4 flex items-center text-gray-600 hover:text-gray-600"
              >
                <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>
        </div>
        
        <div className="flex items-center gap-4 bg-white p-2 rounded-2xl border border-gray-100 shadow-sm transition-all hover:shadow-md h-fit">
          <div className="hidden sm:block text-right px-2">
            <p className="text-xs font-bold text-gray-900">{user.email}</p>
            <p className="text-[10px] text-gray-600 uppercase tracking-widest font-black">Admin Access</p>
          </div>

          <div className={`px-4 py-2.5 rounded-xl text-[10px] font-black transition-all border ${
            timeRemaining < 60000 
              ? 'bg-red-50 text-red-600 border-red-100 animate-pulse' 
              : 'bg-gray-50 text-gray-500 border-transparent'
          }`}>
            SESSION EXPIRES: {formatTime(timeRemaining)}
          </div>

          <button 
            onClick={handleLogout}
            className="px-5 py-2.5 bg-gray-50 hover:bg-red-50 hover:text-red-600 rounded-xl text-sm font-bold transition-all"
          >
            Sign Out
          </button>
        </div>
      </div>

      <AdminOverview
        refreshKey={`${activeTab}-${viewMode}-${overviewKey}`}
        onOpen={(target) => {
          setExpandedItemId(null);
          setSearchQuery('');
          if (target === 'stories' || target === 'resources') {
            setActiveTab(target);
            setViewMode('pending');
          } else {
            setActiveTab(target);
          }
        }}
      />

      {/* Controls */}
      <div className="flex flex-col gap-4 mb-8">
        <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
          {/* Tabs */}
          <div className="flex flex-wrap gap-1 bg-gray-100 p-1.5 rounded-2xl w-fit max-w-full">
          {(['stories', 'resources', 'comments'] as Tab[])
            .filter(tab => tab !== 'comments' || viewMode === 'archived')
            .map((tab) => (
            <button
              key={tab}
              onClick={() => { setActiveTab(tab); setExpandedItemId(null); }}
              className={`px-6 py-2.5 rounded-xl text-sm font-bold transition-all ${
                activeTab === tab 
                  ? 'bg-white text-gray-900 shadow-sm' 
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              {tab === 'resources' ? 'Tips' : tab.charAt(0).toUpperCase() + tab.slice(1)}
            </button>
          ))}
          {MANAGER_TABS.map((tab) => (
            <button
              key={tab}
              onClick={() => { setActiveTab(tab); setExpandedItemId(null); }}
              className={`px-6 py-2.5 rounded-xl text-sm font-bold transition-all ${
                activeTab === tab ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-800'
              }`}
            >
              {MANAGER_TAB_LABEL[tab]}
            </button>
          ))}
          </div>

          {/* View Mode Toggle */}
          {!MANAGER_TABS.includes(activeTab) && (
          <div className="flex bg-white items-center p-1 rounded-2xl border border-gray-100 shadow-sm w-fit">
          <button
            onClick={() => { if (activeTab === 'comments') setActiveTab('stories'); setViewMode('pending'); setExpandedItemId(null); }}
            className={`px-6 py-2 rounded-xl text-xs font-bold transition-all ${
              viewMode === 'pending'
                ? 'bg-amber-50 text-amber-800'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            Pending
          </button>
          <button
            onClick={() => { if (activeTab === 'comments') setActiveTab('stories'); setViewMode('active'); setExpandedItemId(null); }}
            className={`px-6 py-2 rounded-xl text-xs font-bold transition-all ${
              viewMode === 'active' 
                ? 'bg-green-50 text-green-700' 
                : 'text-gray-600 hover:text-gray-600'
            }`}
          >
            Published
          </button>
          <button
            onClick={() => { setViewMode('archived'); setExpandedItemId(null); }}
            className={`px-6 py-2 rounded-xl text-xs font-bold transition-all ${
              viewMode === 'archived' 
                ? 'bg-red-50 text-red-700' 
                : 'text-gray-600 hover:text-gray-600'
            }`}
          >
            Archived &amp; rejected
          </button>
          </div>
          )}
        </div>
      </div>

      {legacy && legacyTotal > 0 && (
        <div className="mb-8 p-6 rounded-3xl border border-amber-200 bg-amber-50">
          <h2 className="text-lg font-black text-amber-950 mb-2">One-time setup: existing content</h2>
          <p className="text-sm text-amber-900 leading-relaxed mb-4">
            {legacy.stories.length} stories, {legacy.resources.length + legacy.heldResources.length} resources and{' '}
            {legacy.comments.length} comments were created before review statuses existed. Until they are
            updated they won&apos;t show in public lists. They will be marked as published, except{' '}
            {legacy.heldResources.length} negative (&ldquo;Be Wary&rdquo;) hospital reviews, which will move to
            Pending for you to review. Nothing is deleted.
          </p>
          <button
            onClick={handleBackfill}
            disabled={isBackfilling}
            className="px-5 py-2.5 rounded-xl bg-amber-900 text-white text-sm font-bold hover:bg-amber-950 transition-colors disabled:opacity-60"
          >
            {isBackfilling ? 'Updating…' : `Update ${legacyTotal} items`}
          </button>
        </div>
      )}

      <div aria-live="polite">
        {backfillResult && (
          <p className="mb-6 p-4 rounded-2xl bg-green-50 border border-green-100 text-sm text-green-800">{backfillResult}</p>
        )}
        {actionError && (
          <p role="alert" className="mb-6 p-4 rounded-2xl bg-red-50 border border-red-100 text-sm text-red-700">{actionError}</p>
        )}
      </div>

      {activeTab === 'reports' ? (
        <ReportsQueue onChanged={() => setOverviewKey((k) => k + 1)} />
      ) : activeTab === 'log' ? (
        <ModerationLogView />
      ) : activeTab === 'insights' ? (
        <AdminInsights />
      ) : activeTab === 'library' ? (
        <LibraryManager />
      ) : activeTab === 'prompts' ? (
        <PromptManager />
      ) : activeTab === 'topics' ? (
        <TopicManager />
      ) : (
      /* Content List */
      <div className="space-y-4 min-h-[400px]">
        {isFetching ? (
          <div className="bg-white rounded-3xl border border-gray-100 flex flex-col items-center justify-center py-24">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-accent mb-4"></div>
            <p className="text-gray-600 font-medium">Scanning database...</p>
          </div>
        ) : fetchError ? (
          <div className="bg-red-50 rounded-3xl border border-red-100 p-12 text-center">
            <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mb-6 mx-auto">
              <svg className="w-8 h-8 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <h3 className="text-lg font-bold text-red-900 mb-2">Database Index Required</h3>
            <p className="text-red-700 text-sm max-w-md mx-auto mb-6">
              {fetchError}
            </p>
            <button 
              onClick={() => fetchData()}
              className="px-6 py-2 bg-red-600 text-white rounded-xl text-sm font-bold shadow-lg shadow-red-600/20 hover:bg-red-700 transition-all"
            >
              Retry Connection
            </button>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="bg-white rounded-3xl border border-gray-100 flex flex-col items-center justify-center py-32 text-center px-4">
            <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center mb-6">
              <svg className="w-10 h-10 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={searchQuery ? "M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" : "M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"} />
              </svg>
            </div>
            <h3 className="text-xl font-bold text-gray-900 mb-2">
              {searchQuery ? 'No matching items found' : `No ${viewMode === 'active' ? 'published' : viewMode} ${activeTab}`}
            </h3>
            <p className="text-gray-500 max-w-sm">
              {searchQuery 
                ? "Try adjusting your search query or switching tabs."
                : "Everything looks clean in this section."
              }
            </p>
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="mt-6 text-accent font-bold hover:underline text-sm"
              >
                Clear Search Results
              </button>
            )}
          </div>
        ) : (
          filteredItems.map((item) => (
            <motion.div 
              key={item.id}
              layout
              className={`bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden transition-all duration-300 ${
                expandedItemId === item.id ? 'ring-2 ring-accent/20 border-accent/20' : 'hover:shadow-md'
              }`}
            >
              <div className="p-6">
                <div className="flex justify-between items-start gap-6">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                       <span className="text-[10px] uppercase tracking-widest font-black px-2 py-1 bg-gray-100 text-gray-600 rounded-md">
                        {item.isComment ? 'comment' : activeTab === 'stories' ? 'story' : 'resource'} ID: {item.id.slice(0, 8)}
                      </span>
                      {item.isComment && (
                        <span className="text-[10px] uppercase tracking-widest font-black px-2 py-1 bg-red-50 text-red-600 rounded-md">
                          Archived Comment
                        </span>
                      )}
                      {!item.isComment && viewMode === 'archived' && (
                        <span className="text-[10px] uppercase tracking-widest font-black px-2 py-1 bg-red-50 text-red-600 rounded-md">
                          {item.status === STATUS.rejected ? 'Rejected' : 'Archived'}
                        </span>
                      )}
                      {item.featured && (
                        <span className="text-[10px] uppercase tracking-widest font-black px-2 py-1 bg-amber-50 text-amber-800 rounded-md">
                          Featured
                        </span>
                      )}
                      {item.sentiment === 'Wary' && (
                        <span className="text-[10px] uppercase tracking-widest font-black px-2 py-1 bg-orange-50 text-orange-700 rounded-md">
                          Negative provider review
                        </span>
                      )}
                      {(item.authorName) && (
                        <span className="text-xs font-bold text-gray-600">by {item.authorName}</span>
                      )}
                    </div>
                    
                    {item.isComment && item.parentStoryId && (
                      <p className="text-[10px] text-gray-600 font-bold mb-2 uppercase tracking-wide">
                        Parent Story: <span className="text-gray-600">{item.parentStoryId}</span>
                      </p>
                    )}
                    
                    {item.contributorType && (
                      <p className="text-xs font-semibold text-gray-600 mb-1">
                        {contributorLabel(item.contributorType)}
                        {item.topic ? ` · ${topics.find(t => t.id === item.topic)?.name ?? item.topic}` : ' · No topic'}
                      </p>
                    )}
                    {item.title && <h3 className="text-lg font-bold text-gray-900 mb-2 leading-tight">{item.title}</h3>}
                    <p className={`text-gray-600 text-sm leading-relaxed max-w-3xl ${expandedItemId === item.id ? '' : 'line-clamp-2'}`}>
                      {item.content || item.story || item.snippet}
                    </p>
                    
                    {item.moderationReason && (
                      <div className="mt-4 p-4 bg-red-50/50 border border-red-100 rounded-2xl">
                        <p className="text-[10px] uppercase tracking-widest font-black text-red-500 mb-1">Moderation Reason</p>
                        <p className="text-red-700 text-sm italic">&ldquo;{item.moderationReason}&rdquo;</p>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col gap-2 shrink-0">
                    <button
                      onClick={() => setExpandedItemId(expandedItemId === item.id ? null : item.id)}
                      className="px-4 py-2 bg-gray-50 text-gray-700 hover:bg-gray-100 rounded-xl text-xs font-bold transition-all whitespace-nowrap"
                    >
                      {expandedItemId === item.id ? 'Close' : 'Read Full'}
                    </button>
                    {viewMode === 'pending' && (
                      <>
                        <button
                          onClick={() => handleApprove(item)}
                          disabled={busyItemId === item.id}
                          className="px-4 py-2 bg-green-600 text-white hover:bg-green-700 rounded-xl text-xs font-bold transition-all disabled:opacity-60"
                        >
                          {busyItemId === item.id ? 'Approving…' : 'Approve'}
                        </button>
                        <button
                          onClick={() => setArchiveTarget({id: item.id, type: item.type, action: 'reject'})}
                          className="px-4 py-2 bg-white border border-gray-200 text-gray-600 hover:bg-red-50 hover:text-red-600 hover:border-red-100 rounded-xl text-xs font-bold transition-all"
                        >
                          Reject
                        </button>
                      </>
                    )}
                    {viewMode === 'active' && item.type === 'stories' && !item.isComment && (
                      <button
                        onClick={() => handleToggleFeatured(item)}
                        disabled={busyItemId === item.id}
                        aria-pressed={!!item.featured}
                        className="px-4 py-2 bg-white border border-amber-200 text-amber-800 hover:bg-amber-50 rounded-xl text-xs font-bold transition-all disabled:opacity-60 whitespace-nowrap"
                      >
                        {busyItemId === item.id ? 'Saving…' : item.featured ? 'Unfeature' : 'Feature'}
                      </button>
                    )}
                    {viewMode === 'active' && (
                      <button
                        onClick={() => setArchiveTarget({id: item.id, type: item.type, action: 'archive'})}
                        className="px-4 py-2 bg-white border border-gray-200 text-gray-500 hover:bg-red-50 hover:text-red-600 hover:border-red-100 rounded-xl text-xs font-bold transition-all"
                      >
                        Archive
                      </button>
                    )}
                  </div>
                </div>

                {/* Expanded View Content (Comments for stories) */}
                <AnimatePresence>
                  {expandedItemId === item.id && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="mt-8 pt-8 border-t border-gray-50"
                    >
                      {item.type === 'stories' ? (
                        <div>
                          {!item.isComment && (
                            <ContentEditor
                              kind="stories"
                              id={item.id}
                              onSaved={(f) => setItems(prev => prev.map(i => i.id === item.id ? { ...i, title: f.title ?? i.title, story: f.story ?? i.story, snippet: f.snippet ?? i.snippet, authorName: f.authorName ?? i.authorName } : i))}
                            />
                          )}
                          {!item.isComment && item.contributorType && (
                            <StoryClassifier
                              storyId={item.id}
                              contributorType={item.contributorType}
                              topic={item.topic ?? null}
                              topics={topics}
                              onSaved={(v) => setItems(prev => prev.map(i => i.id === item.id ? { ...i, ...v } : i))}
                            />
                          )}
                          <div className="flex items-center justify-between mb-6">
                            <h4 className="text-sm font-black text-gray-900 uppercase tracking-widest">User Comments</h4>
                            <span className="text-[10px] text-gray-600 font-bold">{storyComments.length} Total</span>
                          </div>

                          {isFetchingComments ? (
                            <div className="py-8 flex justify-center">
                              <div className="animate-spin h-6 w-6 border-b-2 border-accent/20 rounded-full"></div>
                            </div>
                          ) : storyComments.length === 0 ? (
                            <p className="text-gray-600 text-sm italic py-4">No comments found for this story.</p>
                          ) : (
                            <div className="space-y-4">
                              {storyComments.map(comment => (
                                <div 
                                  key={comment.id}
                                  className={`p-4 rounded-2xl border transition-all ${
                                    comment.status === 'archived' 
                                      ? 'bg-red-50/20 border-red-100 opacity-70' 
                                      : 'bg-gray-50/30 border-gray-100 hover:bg-gray-50/50'
                                  }`}
                                >
                                  <div className="flex justify-between items-start gap-4">
                                    <div className="flex-1">
                                      <div className="flex items-center gap-2 mb-1">
                                        <span className="text-xs font-black text-gray-900">{comment.authorName}</span>
                                        {comment.status === 'archived' && (
                                          <span className="px-1.5 py-0.5 bg-red-100 text-red-600 text-[8px] uppercase font-black rounded">Archived</span>
                                        )}
                                      </div>
                                      <p className="text-gray-600 text-sm">{comment.content}</p>
                                      {comment.moderationReason && (
                                        <p className="mt-2 text-[10px] text-red-500 italic">Reason: {comment.moderationReason}</p>
                                      )}
                                    </div>
                                    
                                    {comment.status !== 'archived' && (
                                      <button 
                                        onClick={() => setArchiveTarget({id: comment.id, type: 'comment', parentStoryId: item.id, action: 'archive'})}
                                        className="text-[10px] font-black text-red-400 hover:text-red-600 uppercase tracking-tighter"
                                      >
                                        Archive
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="bg-gray-50/50 p-6 rounded-2xl">
                          <ContentEditor
                            kind="resources"
                            id={item.id}
                            onSaved={(f) => setItems(prev => prev.map(i => i.id === item.id ? { ...i, title: f.title ?? i.title, content: f.content ?? i.content, authorName: f.authorName ?? i.authorName } : i))}
                          />
                          <p className="text-xs text-gray-600 uppercase tracking-widest font-black mb-2">Category: {item.category}</p>
                          <p className="text-gray-700 text-sm leading-relaxed">{item.content}</p>
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          ))
        )}
      </div>
      )}

      {/* Archive Reason Modal */}
      <AnimatePresence>
        {archiveTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/40 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-3xl shadow-2xl max-w-lg w-full p-8"
            >
              <h2 className="text-2xl font-black text-gray-900 mb-2">
                {archiveTarget.action === 'reject' ? 'Reason for rejection' : 'Reason for removal'}
              </h2>
              <p className="text-gray-600 mb-6 leading-relaxed">
                Please state why this {archiveTarget.type === 'comment' ? 'comment' : archiveTarget.type === 'stories' ? 'story' : 'resource'} is being {archiveTarget.action === 'reject' ? 'rejected' : 'archived'}. This is only visible to admins and is kept in the moderation log.
              </p>
              
              <label htmlFor="moderation-reason" className="sr-only">Reason</label>
              <textarea
                id="moderation-reason"
                maxLength={2000}
                autoFocus
                placeholder="Content is demeaning, harmful language, off-topic..."
                className="w-full h-32 p-4 bg-white border border-gray-200 rounded-2xl focus:ring-2 focus:ring-red-500/20 focus:border-red-500 outline-none transition-all text-sm mb-6"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />

              <div className="flex gap-3">
                <button
                  onClick={() => {
                    setArchiveTarget(null);
                    setReason('');
                  }}
                  className="flex-1 py-4 text-sm font-bold text-gray-500 hover:bg-gray-100 rounded-2xl transition-all"
                >
                  Cancel
                </button>
                <button
                  onClick={handleArchive}
                  disabled={!reason.trim() || isArchiving}
                  className="flex-[2] py-4 bg-red-600 text-white rounded-2xl text-sm font-bold shadow-lg shadow-red-600/20 hover:bg-red-700 transition-all disabled:opacity-50"
                >
                  {isArchiving
                    ? 'Saving…'
                    : archiveTarget.action === 'reject' ? 'Confirm rejection' : 'Confirm archive'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
