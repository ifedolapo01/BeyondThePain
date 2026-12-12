"use client";

import { useState, useEffect, useCallback } from 'react';
import { 
  collection, 
  query, 
  orderBy, 
  doc,
  serverTimestamp,
  collectionGroup,
  where,
  writeBatch,
  deleteField,
  type DocumentReference
} from 'firebase/firestore';
import { getDocsOnline, getDocOnline } from '@/lib/firestore-read';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { db, auth } from '@/lib/firebase';
import { useRouter } from 'next/navigation';
import { useIdleAuth } from '@/hooks/useIdleAuth';
import { STATUS, effectiveStatus } from '@/lib/moderation';
import { contributorLabel, contributorTypeOf, type ContributorTypeId, type Topic } from '@/lib/taxonomy';
import { fetchTopics } from '@/lib/stories';
import TopicManager from '@/components/admin/TopicManager';
import CollectionsManager from '@/components/admin/CollectionsManager';
import InitiativesManager from '@/components/admin/InitiativesManager';
import StoryClassifier from '@/components/admin/StoryClassifier';
import PromptManager from '@/components/admin/PromptManager';
import LibraryManager from '@/components/admin/LibraryManager';
import { syncOwnerStatus } from '@/lib/submissions';
import ReportsQueue from '@/components/admin/ReportsQueue';
import EncouragementQueue from '@/components/admin/EncouragementQueue';
import ModerationLogView from '@/components/admin/ModerationLogView';
import AdminInsights from '@/components/admin/AdminInsights';
import AdminNav, { SECTION_INFO, Segmented, useAdminCounts, type AdminSection } from '@/components/admin/AdminNav';
import ContentEditor from '@/components/admin/ContentEditor';

type Tab = 'stories' | 'resources' | 'encouragement' | 'comments' | 'topics' | 'prompts' | 'library' | 'collections' | 'awareness' | 'reports' | 'log' | 'insights';
/** Tabs that manage their own data instead of the moderation queue. */
const MANAGER_TABS: Tab[] = ['encouragement', 'reports', 'library', 'collections', 'awareness', 'topics', 'prompts', 'log', 'insights'];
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

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "1 story and 3 comments": lists only the non-zero counts. */
function listCounts(parts: [number, string, string][]) {
  const words = parts.filter(([n]) => n > 0).map(([n, one, many]) => plural(n, one, many));
  return words.length <= 1 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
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
        const adminDoc = await getDocOnline(doc(db, 'admins', user.uid));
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
          const commentsSnap = await getDocsOnline(commentsQ);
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
        const snap = await getDocsOnline(q);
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
      const snap = await getDocsOnline(q);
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
        getDocsOnline(collection(db, 'stories')),
        getDocsOnline(collection(db, 'resources')),
        getDocsOnline(collectionGroup(db, 'comments')),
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
        `${listCounts([[legacy.stories.length, 'story', 'stories'], [legacy.resources.length, 'tip', 'tips'], [legacy.comments.length, 'comment', 'comments']]) || 'Nothing'} marked as published` +
        (legacy.heldResources.length ? `; ${plural(legacy.heldResources.length, 'negative hospital review', 'negative hospital reviews')} moved to Pending for review.` : '.');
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

  const counts = useAdminCounts(`${activeTab}-${viewMode}-${overviewKey}-${items.length}`);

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

  const section: AdminSection = activeTab === 'comments' ? 'stories' : activeTab;
  const info = SECTION_INFO[section];
  const isQueue = section === 'stories' || section === 'resources';
  const queueView = activeTab === 'comments' ? 'comments' : viewMode;
  const itemNoun = activeTab === 'comments' ? 'comments' : activeTab === 'stories' ? 'stories' : 'tips';
  const emptyTitle = searchQuery
    ? 'Nothing matches your search'
    : activeTab === 'comments'
      ? 'No removed comments'
      : viewMode === 'pending'
        ? `No ${itemNoun} waiting for review`
        : viewMode === 'active'
          ? `No published ${itemNoun}`
          : `No archived or rejected ${itemNoun}`;

  const selectSection = (s: AdminSection) => {
    setActiveTab(s);
    if (s === 'stories' || s === 'resources') setViewMode('pending');
    setExpandedItemId(null);
    setSearchQuery('');
  };

  const setQueueView = (v: ViewMode | 'comments') => {
    setExpandedItemId(null);
    if (v === 'comments') {
      setActiveTab('comments');
      return;
    }
    if (activeTab === 'comments') setActiveTab('stories');
    setViewMode(v);
  };

  const chip = 'inline-flex items-center text-xs font-medium px-2 py-0.5 rounded-full border';

  return (
    <div className="max-w-7xl mx-auto px-4 pt-10">
      {/* Header */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-12">
        <div className="flex-1">
          <h1 className="text-3xl font-black text-gray-900 leading-none">Moderation <span className="text-accent">Desk</span></h1>
          <p className="text-gray-500 mt-2">Managing community health and safety</p>
        </div>

        <div className="flex items-center gap-4 bg-white p-2 rounded-2xl border border-gray-100 shadow-sm transition-all hover:shadow-md h-fit">
          <div className="hidden sm:block text-right px-2">
            <p className="text-xs font-bold text-gray-900">{user.email}</p>
            <p className="text-[10px] text-gray-600 uppercase tracking-widest font-black">Admin Access</p>
          </div>

          <div
            className={`px-4 py-2.5 rounded-xl text-[10px] font-black transition-all border ${
              timeRemaining < 60000
                ? 'bg-red-50 text-red-700 border-red-100 animate-pulse'
                : 'bg-gray-50 text-gray-600 border-transparent'
            }`}
          >
            <span aria-live={timeRemaining < 60000 ? 'polite' : 'off'}>SESSION EXPIRES: {formatTime(timeRemaining)}</span>
          </div>

          <button
            onClick={handleLogout}
            className="px-5 py-2.5 bg-gray-50 hover:bg-red-50 hover:text-red-600 rounded-xl text-sm font-bold transition-all"
          >
            Sign Out
          </button>
        </div>
      </header>

      <div className="lg:flex lg:gap-8">
        <AdminNav active={section} counts={counts} onSelect={selectSection} />

        <div className="flex-1 min-w-0">
          {/* Section header */}
          <div className="mb-6">
            <h2 className="text-xl font-bold text-gray-900">{info.title}</h2>
            <p className="text-sm text-gray-600 mt-1">{info.description}</p>
          </div>

          {legacy && legacyTotal > 0 && (
            <div className="mb-6 p-5 rounded-xl border border-amber-200 bg-amber-50">
              <h3 className="font-semibold text-amber-950 mb-1">One-time setup: existing content</h3>
              <p className="text-sm text-amber-900 leading-relaxed mb-3">
                {listCounts([
                  [legacy.stories.length, 'story', 'stories'],
                  [legacy.resources.length + legacy.heldResources.length, 'tip', 'tips'],
                  [legacy.comments.length, 'comment', 'comments'],
                ])}{' '}
                {legacyTotal === 1 ? 'was' : 'were'} created before review statuses existed, so {legacyTotal === 1 ? "it doesn't" : "they don't"} show
                in public lists yet. Updating marks {legacyTotal === 1 ? 'it' : 'them'} as published
                {legacy.heldResources.length > 0 &&
                  `, except ${plural(legacy.heldResources.length, 'negative (“Be Wary”) hospital review', 'negative (“Be Wary”) hospital reviews')}, which will wait in Pending for you to review`}
                . Nothing is deleted.
              </p>
              <button
                onClick={handleBackfill}
                disabled={isBackfilling}
                className="px-4 py-2 rounded-lg bg-amber-900 text-white text-sm font-semibold hover:bg-amber-950 disabled:opacity-60"
              >
                {isBackfilling ? 'Updating…' : `Update ${plural(legacyTotal, 'item', 'items')}`}
              </button>
            </div>
          )}

          <div aria-live="polite">
            {backfillResult && (
              <p className="mb-6 p-4 rounded-xl bg-green-50 border border-green-100 text-sm text-green-800">{backfillResult}</p>
            )}
            {actionError && (
              <p role="alert" className="mb-6 p-4 rounded-xl bg-red-50 border border-red-100 text-sm text-red-700">{actionError}</p>
            )}
          </div>

          {section === 'reports' ? (
            <ReportsQueue onChanged={() => setOverviewKey((k) => k + 1)} />
          ) : section === 'encouragement' ? (
            <EncouragementQueue onChanged={() => setOverviewKey((k) => k + 1)} />
          ) : section === 'log' ? (
            <ModerationLogView />
          ) : section === 'insights' ? (
            <AdminInsights />
          ) : section === 'library' ? (
            <LibraryManager onChanged={() => setOverviewKey((k) => k + 1)} />
          ) : section === 'prompts' ? (
            <PromptManager />
          ) : section === 'awareness' ? (
            <InitiativesManager />
          ) : section === 'collections' ? (
            <CollectionsManager />
          ) : section === 'topics' ? (
            <TopicManager />
          ) : isQueue ? (
            <>
              {/* Queue controls */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-5">
                <Segmented
                  label={`Which ${section === 'stories' ? 'stories' : 'tips'} to show`}
                  value={queueView}
                  onChange={setQueueView}
                  options={[
                    { value: 'pending', label: 'Pending' },
                    { value: 'active', label: 'Published' },
                    { value: 'archived', label: 'Archived & rejected' },
                    ...(section === 'stories' ? [{ value: 'comments' as const, label: 'Removed comments' }] : []),
                  ]}
                />
                <div className="relative md:w-72">
                  <label htmlFor="admin-search" className="sr-only">Search this list</label>
                  <svg aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                  <input
                    id="admin-search"
                    type="search"
                    placeholder="Search title, text, author or ID"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
                  />
                </div>
              </div>

              <div className="space-y-3">
                {isFetching ? (
                  <div role="status" className="bg-white rounded-xl border border-gray-200 py-16 flex flex-col items-center">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-accent mb-3" aria-hidden="true"></div>
                    <p className="text-sm text-gray-600">Loading…</p>
                  </div>
                ) : fetchError ? (
                  <div role="alert" className="bg-red-50 rounded-xl border border-red-100 p-8 text-center">
                    <h3 className="font-semibold text-red-900 mb-1">This list couldn&apos;t be loaded</h3>
                    <p className="text-red-800 text-sm max-w-md mx-auto mb-4">{fetchError}</p>
                    <button onClick={() => fetchData()} className="px-4 py-2 bg-red-700 text-white rounded-lg text-sm font-semibold hover:bg-red-800">
                      Try again
                    </button>
                  </div>
                ) : filteredItems.length === 0 ? (
                  <div className="bg-white rounded-xl border border-dashed border-gray-300 py-16 text-center px-4">
                    <h3 className="font-semibold text-gray-900">{emptyTitle}</h3>
                    <p className="text-sm text-gray-600 mt-1">
                      {searchQuery ? 'Try other words, or clear the search.' : 'All caught up.'}
                    </p>
                    {searchQuery && (
                      <button onClick={() => setSearchQuery('')} className="mt-4 text-sm font-semibold text-accent hover:underline">
                        Clear search
                      </button>
                    )}
                  </div>
                ) : (
                  filteredItems.map((item) => {
                    const expanded = expandedItemId === item.id;
                    const date = item.createdAt?.seconds ? new Date(item.createdAt.seconds * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : null;
                    return (
                      <article
                        key={item.id}
                        className={`bg-white rounded-xl border transition-shadow ${expanded ? 'border-accent/40 shadow-md' : 'border-gray-200 hover:shadow-sm'}`}
                      >
                        <div className="p-5 flex flex-col md:flex-row md:items-start gap-4">
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 mb-2">
                              {item.isComment ? (
                                <span className={`${chip} bg-red-50 text-red-800 border-red-200`}>Removed comment</span>
                              ) : item.contributorType ? (
                                <>
                                  <span className={`${chip} bg-gray-50 text-gray-800 border-gray-200`}>{contributorLabel(item.contributorType)}</span>
                                  <span className={`${chip} bg-gray-50 text-gray-700 border-gray-200`}>
                                    {item.topic ? topics.find(t => t.id === item.topic)?.name ?? item.topic : 'No topic'}
                                  </span>
                                </>
                              ) : (
                                item.category && <span className={`${chip} bg-gray-50 text-gray-800 border-gray-200`}>{item.category}</span>
                              )}
                              {!item.isComment && viewMode === 'archived' && (
                                <span className={`${chip} bg-red-50 text-red-800 border-red-200`}>{item.status === STATUS.rejected ? 'Rejected' : 'Archived'}</span>
                              )}
                              {item.featured && <span className={`${chip} bg-amber-50 text-amber-900 border-amber-200`}>Featured</span>}
                              {item.sentiment === 'Wary' && <span className={`${chip} bg-orange-50 text-orange-900 border-orange-200`}>Negative provider review</span>}
                            </div>
                            {item.title && <h3 className="text-base font-semibold text-gray-900 leading-snug">{item.title}</h3>}
                            <p className={`text-sm text-gray-700 leading-relaxed mt-1 whitespace-pre-line ${expanded ? '' : 'line-clamp-2'}`}>
                              {item.content || item.story || item.snippet}
                            </p>
                            <p className="text-xs text-gray-600 mt-2">
                              {item.authorName ? `By ${item.authorName}` : 'Anonymous'}
                              {date ? ` · ${date}` : ''}
                              {item.isComment && item.parentStoryId ? ` · on story ${item.parentStoryId}` : ''}
                              <span className="text-gray-500"> · ID {item.id.slice(0, 8)}</span>
                            </p>
                            {item.moderationReason && (
                              <p className="mt-3 text-sm text-red-800 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
                                <span className="font-semibold">Moderator note:</span> {item.moderationReason}
                              </p>
                            )}
                          </div>

                          <div className="flex md:flex-col flex-wrap gap-2 shrink-0 md:w-36">
                            {viewMode === 'pending' && !item.isComment && (
                              <>
                                <button
                                  onClick={() => handleApprove(item)}
                                  disabled={busyItemId === item.id}
                                  className="px-3 py-2 rounded-lg bg-green-700 text-white text-sm font-semibold hover:bg-green-800 disabled:opacity-60"
                                >
                                  {busyItemId === item.id ? 'Approving…' : 'Approve'}
                                </button>
                                <button
                                  onClick={() => setArchiveTarget({ id: item.id, type: item.type, action: 'reject' })}
                                  className="px-3 py-2 rounded-lg border border-gray-300 bg-white text-gray-800 text-sm font-semibold hover:border-red-300 hover:text-red-800"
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
                                className="px-3 py-2 rounded-lg border border-amber-300 bg-white text-amber-900 text-sm font-semibold hover:bg-amber-50 disabled:opacity-60"
                              >
                                {busyItemId === item.id ? 'Saving…' : item.featured ? 'Unfeature' : 'Feature'}
                              </button>
                            )}
                            {viewMode === 'active' && !item.isComment && (
                              <button
                                onClick={() => setArchiveTarget({ id: item.id, type: item.type, action: 'archive' })}
                                className="px-3 py-2 rounded-lg border border-gray-300 bg-white text-gray-800 text-sm font-semibold hover:border-red-300 hover:text-red-800"
                              >
                                Archive
                              </button>
                            )}
                            {!item.isComment && (
                              <button
                                onClick={() => setExpandedItemId(expanded ? null : item.id)}
                                aria-expanded={expanded}
                                className="px-3 py-2 rounded-lg text-sm font-semibold text-gray-700 hover:bg-gray-100"
                              >
                                {expanded ? 'Close' : 'Read Full'}
                              </button>
                            )}
                          </div>
                        </div>

                        {expanded && (
                          <div className="px-5 pb-5 pt-5 border-t border-gray-100 space-y-6">
                            {item.type === 'stories' ? (
                              <>
                                <ContentEditor
                                  kind="stories"
                                  id={item.id}
                                  onSaved={(f) => setItems(prev => prev.map(i => i.id === item.id ? { ...i, title: f.title ?? i.title, story: f.story ?? i.story, snippet: f.snippet ?? i.snippet, authorName: f.authorName ?? i.authorName } : i))}
                                />
                                {item.contributorType && (
                                  <StoryClassifier
                                    storyId={item.id}
                                    contributorType={item.contributorType}
                                    topic={item.topic ?? null}
                                    topics={topics}
                                    onSaved={(v) => setItems(prev => prev.map(i => i.id === item.id ? { ...i, ...v } : i))}
                                  />
                                )}
                                <section aria-label="Comments on this story">
                                  <h4 className="text-sm font-semibold text-gray-900 mb-3">
                                    Comments <span className="font-normal text-gray-600">({storyComments.length})</span>
                                  </h4>
                                  {isFetchingComments ? (
                                    <p role="status" className="text-sm text-gray-600">Loading comments…</p>
                                  ) : storyComments.length === 0 ? (
                                    <p className="text-sm text-gray-600">No comments on this story.</p>
                                  ) : (
                                    <ul className="space-y-2">
                                      {storyComments.map(comment => (
                                        <li
                                          key={comment.id}
                                          className={`p-3 rounded-lg border flex items-start justify-between gap-4 ${comment.status === 'archived' ? 'bg-red-50/40 border-red-100' : 'bg-gray-50 border-gray-100'}`}
                                        >
                                          <div className="min-w-0">
                                            <p className="text-sm font-semibold text-gray-900">
                                              {comment.authorName}
                                              {comment.status === 'archived' && <span className="ml-2 text-xs font-medium text-red-800">Removed</span>}
                                            </p>
                                            <p className="text-sm text-gray-700">{comment.content}</p>
                                            {comment.moderationReason && <p className="mt-1 text-xs text-red-800">Note: {comment.moderationReason}</p>}
                                          </div>
                                          {comment.status !== 'archived' && (
                                            <button
                                              onClick={() => setArchiveTarget({ id: comment.id, type: 'comment', parentStoryId: item.id, action: 'archive' })}
                                              className="shrink-0 text-sm font-semibold text-gray-700 hover:text-red-800"
                                              aria-label={`Remove comment by ${comment.authorName}`}
                                            >
                                              Remove
                                            </button>
                                          )}
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </section>
                              </>
                            ) : (
                              <ContentEditor
                                kind="resources"
                                id={item.id}
                                onSaved={(f) => setItems(prev => prev.map(i => i.id === item.id ? { ...i, title: f.title ?? i.title, content: f.content ?? i.content, authorName: f.authorName ?? i.authorName } : i))}
                              />
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>

      {/* Reason dialog for reject / archive */}
      {archiveTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-gray-900/40" role="presentation">
          <div role="dialog" aria-modal="true" aria-labelledby="reason-title" className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-6">
            <h2 id="reason-title" className="text-lg font-bold text-gray-900 mb-1">
              {archiveTarget.action === 'reject' ? 'Reason for rejection' : 'Reason for removal'}
            </h2>
            <p className="text-sm text-gray-600 mb-4">
              Why is this {archiveTarget.type === 'comment' ? 'comment' : archiveTarget.type === 'stories' ? 'story' : 'tip'} being{' '}
              {archiveTarget.action === 'reject' ? 'rejected' : 'removed'}? Only admins see this; it&apos;s kept in the moderation log.
            </p>
            <label htmlFor="moderation-reason" className="sr-only">Reason</label>
            <textarea
              id="moderation-reason"
              maxLength={2000}
              autoFocus
              onKeyDown={(e) => { if (e.key === 'Escape') { setArchiveTarget(null); setReason(''); } }}
              placeholder="For example: includes someone's full name; hurtful language; off-topic"
              className="w-full h-28 p-3 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-accent/20 focus:border-accent outline-none text-sm mb-4"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => { setArchiveTarget(null); setReason(''); }}
                className="px-4 py-2 rounded-lg text-sm font-semibold text-gray-700 hover:bg-gray-100"
              >
                Cancel
              </button>
              <button
                onClick={handleArchive}
                disabled={!reason.trim() || isArchiving}
                className="px-4 py-2 rounded-lg bg-red-700 text-white text-sm font-semibold hover:bg-red-800 disabled:opacity-50"
              >
                {isArchiving ? 'Saving…' : archiveTarget.action === 'reject' ? 'Confirm rejection' : 'Confirm archive'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
