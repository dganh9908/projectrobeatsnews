import React, { useState, useEffect, useMemo, useCallback, lazy, Suspense } from 'react';
import { NewsCategory, NewsArticle, SongEntry } from './types';
import { Header } from './components/Header';
import { PostCard } from './components/PostCard';
import { TodayNewsView } from './components/TodayNewsView';
import { useAuth } from './context/AuthContext';
import {
  PlusCircle,
  Music,
  Loader2,
} from 'lucide-react';

const AccountModal = lazy(() =>
  import('./components/AccountModal').then((m) => ({ default: m.AccountModal }))
);
const AdminPanel = lazy(() =>
  import('./components/AdminPanel').then((m) => ({ default: m.AdminPanel }))
);
const SongList = lazy(() =>
  import('./components/SongList').then((m) => ({ default: m.SongList }))
);
const CreatePostModal = lazy(() =>
  import('./components/CreatePostModal').then((m) => ({ default: m.CreatePostModal }))
);
const EditPostModal = lazy(() =>
  import('./components/EditPostModal').then((m) => ({ default: m.EditPostModal }))
);
const SongDetailsModal = lazy(() =>
  import('./components/SongDetailsModal').then((m) => ({ default: m.SongDetailsModal }))
);
const UserProfileModal = lazy(() =>
  import('./components/UserProfileModal').then((m) => ({ default: m.UserProfileModal }))
);
const PrivacyPolicy = lazy(() =>
  import('./components/PrivacyPolicy').then((m) => ({ default: m.PrivacyPolicy }))
);
const WebUpdatesPage = lazy(() =>
  import('./components/WebUpdatesPage').then((m) => ({ default: m.WebUpdatesPage }))
);
const DiscussionPage = lazy(() =>
  import('./components/DiscussionPage').then((m) => ({ default: m.DiscussionPage }))
);
import { safeJson } from './utils/safeJson';
import { auth } from './lib/firebase';
import {
  subscribeToPublishedPosts,
  fetchPostsFromFirestore,
  deletePostInFirestore,
  getFirebaseIdToken,
} from './services/firestoreService';
import { fetchSongsList } from './services/api';
import {
  SONGS_UPDATED_EVENT,
  SongsUpdatedEventDetail,
  applyCatalogUpdatesToSongs,
} from './utils/songSync';
import { getRoBeatsDayKey, getRoBeatsWeekKey } from './utils/robeatsTime';

const ALLOWED_POST_CATEGORIES = new Set([
  'daily mission',
  'weekly mission',
  'weekly leaderboard',
]);

export default function App() {
  const { user, token, isAuthenticated } = useAuth();

  // Navigation & Category State (default homepage is Today News)
  const [currentCategory, setCurrentCategory] = useState<NewsCategory>('Today News');
  const [todayKey, setTodayKey] = useState<string>(() => getRoBeatsDayKey(Date.now()));
  const [currentWeekKey, setCurrentWeekKey] = useState<string>(() => getRoBeatsWeekKey(Date.now()));
  const [currentPath, setCurrentPath] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );
  const isPrivacyPage = currentPath === '/privacy' || currentPath === '/privacy/';
  const isWebUpdatesPage = currentPath === '/webupdate' || currentPath === '/webupdate/';
  const isDiscussionPage = currentPath === '/discussion' || currentPath === '/discussion/';

  // Posts State
  const [posts, setPosts] = useState<NewsArticle[]>([]);
  const [isLoadingPosts, setIsLoadingPosts] = useState(true);

  // Live Songs Catalog State (used to reflect song edits & Sheet updates immediately in News)
  const [songsCatalog, setSongsCatalog] = useState<SongEntry[]>([]);

  // Account Modal State
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [accountModalTab, setAccountModalTab] = useState<'login' | 'profile'>('login');

  // Admin Panel State
  const [isAdminPanelOpen, setIsAdminPanelOpen] = useState(false);

  // Create Post Modal State (Only Staff & Admin)
  const [isCreatePostModalOpen, setIsCreatePostModalOpen] = useState(false);

  // Edit Post Modal State (Staff & Admin)
  const [editingPost, setEditingPost] = useState<NewsArticle | null>(null);

  // Song Details Modal State
  const [selectedSongDetail, setSelectedSongDetail] = useState<SongEntry | null>(null);

  // User Profile Modal State
  const [viewingUserProfile, setViewingUserProfile] = useState<any>(null);

  // Check if current user is Staff or Admin
  const canUserPost = isAuthenticated && user && (
    user.role === 'staff' ||
    user.role === 'admin' ||
    user.permissions?.canPublishNews
  );

  // Fetch posts from Firebase Firestore + /api/news with resilient fallback
  const fetchPosts = async () => {
    try {
      setIsLoadingPosts(true);
      let firestorePosts: NewsArticle[] = [];
      let apiPosts: NewsArticle[] = [];

      try {
        firestorePosts = await fetchPostsFromFirestore();
      } catch (fsErr) {
        console.warn('Firestore fetch warning, checking API fallback:', fsErr);
      }

      try {
        const res = await fetch('/api/news');
        if (res.ok) {
          const data = await safeJson<NewsArticle[] | null>(res, null);
          if (Array.isArray(data) && data.length > 0) {
            apiPosts = data;
          }
        }
      } catch (err) {
        console.warn('News API fetch error:', err);
      }

      const mergedMap = new Map<string, NewsArticle>();
      for (const p of apiPosts) {
        if (p.id !== 'post-daily-missions-initial') mergedMap.set(p.id, p);
      }
      for (const p of firestorePosts) mergedMap.set(p.id, p);

      const loadedPosts = Array.from(mergedMap.values());
      loadedPosts.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
      setPosts(loadedPosts);
    } catch (err) {
      console.error('Failed to fetch posts', err);
      setPosts([]);
    } finally {
      setIsLoadingPosts(false);
    }
  };

  useEffect(() => {
    let receivedSnapshot = false;
    let fallbackTriggered = false;

    const triggerFallbackFetch = () => {
      if (fallbackTriggered) return;
      fallbackTriggered = true;
      fetchPosts();
    };

    // Prefer single realtime Firestore subscription on startup to avoid duplicate reads & double full-page renders
    const fallbackTimer = window.setTimeout(() => {
      if (!receivedSnapshot) {
        triggerFallbackFetch();
      }
    }, 2500);

    const unsubscribe = subscribeToPublishedPosts(
      (fsPosts) => {
        receivedSnapshot = true;
        window.clearTimeout(fallbackTimer);
        const sorted = [...fsPosts].sort(
          (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
        );
        setPosts(sorted);
        setIsLoadingPosts(false);
      },
      (err) => {
        console.warn('Firestore realtime subscription warning:', err.message);
        window.clearTimeout(fallbackTimer);
        triggerFallbackFetch();
      }
    );

    return () => {
      window.clearTimeout(fallbackTimer);
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    let idleId: number | null = null;
    let timeoutId: number | null = null;

    const loadCatalog = (forceRefreshSheet: boolean = false) => {
      fetchSongsList(forceRefreshSheet)
        .then((list) => {
          if (mounted && Array.isArray(list) && list.length > 0) {
            setSongsCatalog(list);
          }
        })
        .catch(() => {});
    };

    // Defer heavy full-catalog Google Sheet & Firestore sync until browser is idle so mobile initial load stays snappy
    const win = typeof window !== 'undefined' ? (window as any) : null;
    if (win && typeof win.requestIdleCallback === 'function') {
      idleId = win.requestIdleCallback(() => loadCatalog(false), { timeout: 2500 });
    } else if (typeof window !== 'undefined') {
      timeoutId = globalThis.setTimeout(() => loadCatalog(false), 1800) as unknown as number;
    }

    const handleSongsUpdated = (evt: Event) => {
      const customEvt = evt as CustomEvent<SongsUpdatedEventDetail>;
      const detail = customEvt.detail || {};

      if (detail.deletedSongId) {
        setSongsCatalog((prev) => prev.filter((s) => s.id !== detail.deletedSongId));
      }

      if (Array.isArray(detail.updatedSongs) && detail.updatedSongs.length > 0) {
        setSongsCatalog((prev) => {
          const map = new Map<string, SongEntry>();
          for (const item of prev) map.set(item.id, item);
          for (const upd of detail.updatedSongs!) {
            if (upd?.id) map.set(upd.id, { ...(map.get(upd.id) || {}), ...upd });
          }
          return Array.from(map.values());
        });
      }

      if (detail.forceRefresh) {
        loadCatalog(true);
      }
    };

    window.addEventListener(SONGS_UPDATED_EVENT, handleSongsUpdated);
    return () => {
      mounted = false;
      if (idleId !== null && win && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleId);
      }
      if (timeoutId !== null) {
        globalThis.clearTimeout(timeoutId);
      }
      window.removeEventListener(SONGS_UPDATED_EVENT, handleSongsUpdated);
    };
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setCurrentPath(window.location.pathname);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Automatically roll over "Today News" at daily reset (00:00 GMT-8) and Weekly posts at weekly reset (Monday 00:00 GMT-8)
  useEffect(() => {
    const timer = setInterval(() => {
      const now = Date.now();
      const nextDayKey = getRoBeatsDayKey(now);
      const nextWeekKey = getRoBeatsWeekKey(now);
      setTodayKey((prev) => (prev === nextDayKey ? prev : nextDayKey));
      setCurrentWeekKey((prev) => (prev === nextWeekKey ? prev : nextWeekKey));
    }, 15000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    document.title = isPrivacyPage
      ? 'Privacy Policy - RoBeats!News'
      : isWebUpdatesPage
      ? 'Web Updates - RoBeats!News'
      : isDiscussionPage
      ? 'Discussion - RoBeats!News'
      : 'RoBeats!News';
  }, [isPrivacyPage, isWebUpdatesPage, isDiscussionPage]);

  const navigateTo = useCallback((targetPath: '/' | '/privacy' | '/webupdate' | '/discussion') => {
    if (typeof window !== 'undefined' && window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    setCurrentPath(targetPath);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  const handleSelectCategory = useCallback((cat: NewsCategory) => {
    setCurrentCategory(cat);
    if (isPrivacyPage || isWebUpdatesPage || isDiscussionPage) {
      navigateTo('/');
    }
  }, [isPrivacyPage, isWebUpdatesPage, isDiscussionPage, navigateTo]);

  const handleOpenAccount = useCallback((tab: 'login' | 'profile' = 'login') => {
    setAccountModalTab(tab);
    setIsAccountModalOpen(true);
  }, []);

  const handleOpenAdminPanel = useCallback(() => {
    setIsAdminPanelOpen(true);
  }, []);

  const handleOpenCreatePost = useCallback(() => {
    setIsCreatePostModalOpen(true);
  }, []);

  const handleOpenDiscussion = useCallback(() => {
    navigateTo('/discussion');
  }, [navigateTo]);

  const handlePostCreated = useCallback((newPost: NewsArticle) => {
    setPosts(prev => [newPost, ...prev.filter(p => p.id !== newPost.id)]);
    setCurrentCategory((prevCat) => {
      if (
        prevCat !== 'Today News' &&
        prevCat !== 'All' &&
        prevCat !== 'Song List' &&
        newPost.category !== prevCat
      ) {
        return newPost.category;
      }
      return prevCat;
    });
  }, []);

  const handlePostUpdated = useCallback((updatedPost: NewsArticle) => {
    setPosts(prev => prev.map(p => p.id === updatedPost.id ? updatedPost : p));
  }, []);

  const handleDeletePost = useCallback(async (id: string) => {
    try {
      if (auth.currentUser) {
        await deletePostInFirestore(id);
      } else {
        const fbToken = await getFirebaseIdToken();
        const res = await fetch(`/api/news/${id}`, {
          method: 'DELETE',
          headers: {
            ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
            ...(fbToken ? { 'X-Firebase-Token': fbToken } : {}),
          },
        });
        if (!res.ok) {
          throw new Error('Failed to delete post');
        }
      }

      setPosts(prev => prev.filter(p => p.id !== id));
    } catch (err: any) {
      console.error('Failed to delete post', err);
      alert(err?.message || 'Failed to delete post');
    }
  }, [token]);

  const handleSongClick = useCallback((song: SongEntry) => {
    setSelectedSongDetail(song);
  }, []);

  const handleEditPost = useCallback((p: NewsArticle) => {
    setEditingPost(p);
  }, []);

  const handleUserClick = useCallback((author: any) => {
    setViewingUserProfile(author);
  }, []);

  const enrichedPosts = useMemo(() => {
    return posts
      .filter((post) => ALLOWED_POST_CATEGORIES.has(post.category.toLowerCase()))
      .map((post) => {
        if (!Array.isArray(post.songs) || post.songs.length === 0) return post;
        const syncedSongs = applyCatalogUpdatesToSongs(post.songs, songsCatalog);
        return syncedSongs === post.songs ? post : { ...post, songs: syncedSongs };
      });
  }, [posts, songsCatalog]);

  // Filter posts by category ("Today News" shows today's Daily Mission + current week's Weekly Mission & Weekly Leaderboard)
  const filteredPosts = useMemo(() => {
    return enrichedPosts.filter(post => {
      if (currentCategory === 'Today News') {
        const lowerCat = post.category.toLowerCase();
        if (lowerCat === 'weekly mission' || lowerCat === 'weekly leaderboard') {
          return getRoBeatsWeekKey(post.publishedAt) === currentWeekKey;
        }
        return getRoBeatsDayKey(post.publishedAt) === todayKey;
      }

      if (currentCategory !== 'All') {
        if (post.category.toLowerCase() !== currentCategory.toLowerCase()) {
          return false;
        }
      }

      return true;
    });
  }, [enrichedPosts, currentCategory, todayKey, currentWeekKey]);

  const isTodayNewsPage =
    !isPrivacyPage &&
    !isWebUpdatesPage &&
    !isDiscussionPage &&
    currentCategory === 'Today News';

  return (
    <div
      className={`${
        isTodayNewsPage
          ? 'min-h-dvh lg:h-dvh lg:max-h-dvh lg:overflow-hidden'
          : 'min-h-screen'
      } bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans selection:bg-blue-600 selection:text-white transition-colors duration-200`}
    >
      <Header
        currentCategory={currentCategory}
        onSelectCategory={handleSelectCategory}
        onOpenAccount={handleOpenAccount}
        onOpenAdminPanel={handleOpenAdminPanel}
        onOpenCreatePost={handleOpenCreatePost}
        isDiscussionPage={isDiscussionPage}
        onOpenDiscussion={handleOpenDiscussion}
      />

      {/* Main Content Area */}
      {isPrivacyPage ? (
        <Suspense
          fallback={
            <div className="flex-1 py-20 flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
            </div>
          }
        >
          <PrivacyPolicy onBackToFeed={() => navigateTo('/')} />
        </Suspense>
      ) : isWebUpdatesPage ? (
        <Suspense
          fallback={
            <div className="flex-1 py-20 flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
            </div>
          }
        >
          <WebUpdatesPage onBackToFeed={() => navigateTo('/')} />
        </Suspense>
      ) : isDiscussionPage ? (
        <Suspense
          fallback={
            <div className="flex-1 py-20 flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
            </div>
          }
        >
          <DiscussionPage
            onBackToFeed={() => navigateTo('/')}
            onOpenAccount={handleOpenAccount}
            onSelectUser={handleUserClick}
          />
        </Suspense>
      ) : currentCategory === 'Song List' ? (
        <main className="flex-1">
          {user?.role === 'admin' ? (
            <Suspense
              fallback={
                <div className="py-20 flex items-center justify-center">
                  <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
                </div>
              }
            >
              <SongList onOpenAccount={handleOpenAccount} />
            </Suspense>
          ) : (
            <div className="max-w-md mx-auto my-16 p-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm text-center">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-2">Administrator Access Required</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
                The RoBeats Song List database and editing tools are strictly restricted to Admin accounts.
              </p>
              <button
                onClick={() => setCurrentCategory('Today News')}
                className="px-4 py-2 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer transition-colors"
              >
                Return to Today News
              </button>
            </div>
          )}
        </main>
      ) : (
        <main
          className={
            currentCategory === 'Today News'
              ? 'relative z-0 flex-1 w-full min-h-0 flex flex-col lg:overflow-hidden'
              : 'relative z-0 flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-7'
          }
        >
          {/* Posts List / Today News Board */}
          {isLoadingPosts ? (
            <div className="flex-1 py-20 flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 space-y-3">
              <Loader2 className="w-7 h-7 animate-spin text-blue-600 dark:text-blue-400" />
              <p className="text-xs font-mono">Loading posts...</p>
            </div>
          ) : currentCategory === 'Today News' ? (
            <TodayNewsView
              posts={filteredPosts}
              onDelete={handleDeletePost}
              onEdit={handleEditPost}
              onSongClick={handleSongClick}
              onOpenAccount={handleOpenAccount}
              onUserClick={handleUserClick}
            />
          ) : filteredPosts.length === 0 ? (
            <div className="py-16 px-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 border border-blue-100 dark:border-blue-900 flex items-center justify-center mx-auto text-blue-600 dark:text-blue-400">
                <Music className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  No posts found
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                  No posts available in {currentCategory === 'All' ? 'the feed' : currentCategory} yet.
                </p>
              </div>

              {canUserPost && (
                <div className="flex items-center justify-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setIsCreatePostModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer transition-colors shadow-xs"
                  >
                    <PlusCircle className="w-4 h-4" />
                    <span>Create the first post</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div key={currentCategory} className="space-y-5">
              {filteredPosts.map(post => (
                <PostCard
                  key={post.id}
                  post={post}
                  activeCategory={currentCategory}
                  onDelete={handleDeletePost}
                  onEdit={handleEditPost}
                  onSongClick={handleSongClick}
                  onOpenAccount={handleOpenAccount}
                  onUserClick={handleUserClick}
                />
              ))}
            </div>
          )}
        </main>
      )}

      {/* Lazy-loaded Modals (only mounted & downloaded when opened) */}
      <Suspense fallback={null}>
        {/* Post Creator Modal - ONLY for Staff & Admin */}
        {isCreatePostModalOpen && (
          <CreatePostModal
            isOpen={isCreatePostModalOpen}
            onClose={() => setIsCreatePostModalOpen(false)}
            onPostCreated={handlePostCreated}
          />
        )}

        {/* Account System Modal */}
        {isAccountModalOpen && (
          <AccountModal
            isOpen={isAccountModalOpen}
            onClose={() => setIsAccountModalOpen(false)}
            initialTab={accountModalTab}
            onOpenAdminPanel={handleOpenAdminPanel}
          />
        )}

        {/* Admin Panel Modal - Strictly for Admin role */}
        {isAdminPanelOpen && user?.role === 'admin' && (
          <AdminPanel
            isOpen={isAdminPanelOpen}
            onClose={() => setIsAdminPanelOpen(false)}
            onOpenAccount={handleOpenAccount}
          />
        )}

        {/* Edit Post Modal - Staff & Admin */}
        {editingPost && (
          <EditPostModal
            post={editingPost}
            isOpen={Boolean(editingPost)}
            onClose={() => setEditingPost(null)}
            onPostUpdated={handlePostUpdated}
          />
        )}

        {/* Song Details Modal */}
        {selectedSongDetail && (
          <SongDetailsModal
            song={selectedSongDetail}
            onClose={() => setSelectedSongDetail(null)}
            onSongUpdated={(updated) => {
              setSelectedSongDetail((prev) =>
                prev
                  ? {
                      ...updated,
                      uniqueKey: prev.uniqueKey,
                      chosenDifficulty: prev.chosenDifficulty,
                      missionRank: prev.missionRank,
                      noMisses: prev.noMisses,
                      isNoMisses: prev.isNoMisses,
                      requiredScore: prev.requiredScore,
                    }
                  : updated
              );
              setSongsCatalog((prev) => {
                const idx = prev.findIndex((s) => s.id === updated.id);
                if (idx === -1) return [updated, ...prev];
                return prev.map((s) => (s.id === updated.id ? { ...s, ...updated } : s));
              });
            }}
          />
        )}

        {/* User Public Profile Modal */}
        {viewingUserProfile && (
          <UserProfileModal
            user={viewingUserProfile}
            isOpen={Boolean(viewingUserProfile)}
            onClose={() => setViewingUserProfile(null)}
            onEditOwnProfile={() => {
              setViewingUserProfile(null);
              handleOpenAccount('profile');
            }}
          />
        )}
      </Suspense>

      {/* Clean Modern Footer */}
      <footer
        className={`border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 text-xs shrink-0 transition-colors ${
          isTodayNewsPage ? 'py-2.5 lg:py-2' : 'py-6 mt-auto'
        }`}
      >
        <div className="max-w-[1680px] mx-auto px-[clamp(0.875rem,2vw,1.75rem)] flex flex-col sm:flex-row items-center justify-between gap-2 sm:gap-3 text-center sm:text-left">
          <div className="font-display font-extrabold text-slate-900 dark:text-white tracking-tight inline-flex items-center gap-2">
            <img
              src="/assets/aistudio/5e2ae5a35b9afad91b12a1699b6a19ff_7403289f.webp"
              alt="RoBeats!News"
              className="w-5 h-5 object-contain shrink-0 rounded-md"
            />
            <span>
              RoBeats<span className="text-blue-600 dark:text-blue-400">!</span>News
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] sm:text-xs">
            <a
              href="/privacy"
              onClick={(e) => {
                e.preventDefault();
                navigateTo('/privacy');
              }}
              className="whitespace-nowrap text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors underline-offset-4 hover:underline"
            >
              Privacy Policy
            </a>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">/</span>
            <a
              href="/webupdate"
              onClick={(e) => {
                e.preventDefault();
                navigateTo('/webupdate');
              }}
              className="whitespace-nowrap text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors underline-offset-4 hover:underline"
            >
              Web Updates
            </a>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">/</span>
            <span className="whitespace-nowrap font-mono-numbers text-slate-500 dark:text-slate-400">© 2026 RoBeats!News</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
