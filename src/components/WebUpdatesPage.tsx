import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Megaphone,
  PlusCircle,
  Loader2,
  Trash2,
  Calendar,
  Shield,
  AlertCircle,
  Smile,
} from 'lucide-react';
import { WebUpdateEntry } from '../types';
import { useAuth } from '../context/AuthContext';
import { auth } from '../lib/firebase';
import { safeJson } from '../utils/safeJson';
import { EmojiPickerPopover } from './EmojiPickerPopover';
import {
  fetchWebUpdatesFromFirestore,
  subscribeToWebUpdates,
  createWebUpdateInFirestore,
  toggleWebUpdateReactionInFirestore,
  deleteWebUpdateInFirestore,
  getFirebaseIdToken,
} from '../services/firestoreService';

const DEFAULT_REACTION_EMOJI = '👍';

interface WebUpdatesPageProps {
  onBackToFeed: () => void;
}

export const WebUpdatesPage: React.FC<WebUpdatesPageProps> = ({ onBackToFeed }) => {
  const { user, token, isAuthenticated } = useAuth();
  const isAdmin = Boolean(isAuthenticated && user?.role === 'admin');

  const [updates, setUpdates] = useState<WebUpdateEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [openPickerId, setOpenPickerId] = useState<string | null>(null);
  const [userReactionsMap, setUserReactionsMap] = useState<Record<string, string[]>>({});

  useEffect(() => {
    let mounted = true;

    const loadInitial = async () => {
      setIsLoading(true);
      let fsItems: WebUpdateEntry[] = [];
      let apiItems: WebUpdateEntry[] = [];

      try {
        fsItems = await fetchWebUpdatesFromFirestore();
      } catch (err) {
        console.warn('Firestore web_updates fetch warning:', err);
      }

      try {
        const res = await fetch('/api/web-updates');
        if (res.ok) {
          const data = await safeJson<WebUpdateEntry[] | null>(res, null);
          if (Array.isArray(data)) {
            apiItems = data;
          }
        }
      } catch (err) {
        console.warn('API /api/web-updates fetch warning:', err);
      }

      if (!mounted) return;
      const merged = new Map<string, WebUpdateEntry>();
      for (const item of apiItems) merged.set(item.id, item);
      for (const item of fsItems) merged.set(item.id, item);
      const list = Array.from(merged.values()).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      setUpdates(list);
      setIsLoading(false);
    };

    loadInitial();

    const unsubscribe = subscribeToWebUpdates(
      (fsItems) => {
        if (!mounted) return;
        setUpdates((prev) => {
          const map = new Map<string, WebUpdateEntry>();
          for (const item of prev) {
            if (!item.id.startsWith('webupdate_')) map.set(item.id, item);
          }
          for (const item of fsItems) map.set(item.id, item);
          return Array.from(map.values()).sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
        });
        setIsLoading(false);
      },
      (err) => {
        console.warn('Firestore web_updates subscription warning:', err.message);
      }
    );

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;

    const cleanTitle = title.trim();
    const cleanDescription = description.trim();
    if (!cleanTitle || !cleanDescription) {
      setErrorMsg('Please enter both a Title and a Description.');
      return;
    }

    setErrorMsg('');
    setIsSubmitting(true);

    try {
      let created: WebUpdateEntry | null = null;

      if (auth.currentUser) {
        created = await createWebUpdateInFirestore(
          cleanTitle,
          cleanDescription,
          user?.displayName || user?.username || 'Admin'
        );
      } else {
        const fbToken = await getFirebaseIdToken();
        const res = await fetch('/api/web-updates', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(fbToken ? { 'X-Firebase-Token': fbToken } : {}),
          },
          body: JSON.stringify({
            title: cleanTitle,
            description: cleanDescription,
          }),
        });
        const data = await safeJson<any>(res, null);
        if (!res.ok) {
          throw new Error(data?.error || 'Failed to publish web update');
        }
        created = data as WebUpdateEntry;
      }

      if (created) {
        setUpdates((prev) => [created!, ...prev.filter((u) => u.id !== created!.id)]);
      }
      setTitle('');
      setDescription('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to publish web update.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!isAdmin) return;
    setDeletingId(id);
    setErrorMsg('');
    try {
      if (auth.currentUser) {
        await deleteWebUpdateInFirestore(id);
      } else {
        const fbToken = await getFirebaseIdToken();
        const res = await fetch(`/api/web-updates/${id}`, {
          method: 'DELETE',
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(fbToken ? { 'X-Firebase-Token': fbToken } : {}),
          },
        });
        if (!res.ok) {
          const data = await safeJson<any>(res, null);
          throw new Error(data?.error || 'Failed to delete web update');
        }
      }
      setUpdates((prev) => prev.filter((u) => u.id !== id));
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to delete web update.');
    } finally {
      setDeletingId(null);
    }
  };

  const getUserReactionsForEntry = (entryId: string): string[] => {
    if (userReactionsMap[entryId]) return userReactionsMap[entryId];
    try {
      const stored = localStorage.getItem(`robeats_webupdate_reactions_${entryId}`);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  };

  const handleToggleReaction = async (entry: WebUpdateEntry, emoji: string) => {
    const currentUserReactions = getUserReactionsForEntry(entry.id);
    const hasReacted = currentUserReactions.includes(emoji);
    const nextUserReactions = hasReacted
      ? currentUserReactions.filter((e) => e !== emoji)
      : [...currentUserReactions, emoji];

    const currentReactions = entry.reactions || {};
    const currentCount = currentReactions[emoji] || 0;
    const nextReactions: Record<string, number> = {
      ...currentReactions,
      [emoji]: Math.max(0, currentCount + (hasReacted ? -1 : 1)),
    };
    if (nextReactions[emoji] === 0) delete nextReactions[emoji];

    setUserReactionsMap((prev) => ({ ...prev, [entry.id]: nextUserReactions }));
    setUpdates((prev) =>
      prev.map((u) => (u.id === entry.id ? { ...u, reactions: nextReactions } : u))
    );
    try {
      localStorage.setItem(
        `robeats_webupdate_reactions_${entry.id}`,
        JSON.stringify(nextUserReactions)
      );
    } catch {}

    try {
      if (auth.currentUser) {
        await toggleWebUpdateReactionInFirestore(entry.id, nextReactions);
      } else {
        const fbToken = await getFirebaseIdToken();
        const res = await fetch(`/api/web-updates/${entry.id}/reactions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(fbToken ? { 'X-Firebase-Token': fbToken } : {}),
          },
          body: JSON.stringify({ emoji }),
        });
        if (res.ok) {
          const data = await safeJson<any>(res, null);
          if (data && data.reactions) {
            setUpdates((prev) =>
              prev.map((u) => (u.id === entry.id ? { ...u, reactions: data.reactions } : u))
            );
          }
        }
      }
    } catch (err) {
      console.error('Failed to update web update reaction', err);
    }
  };

  const formatDate = (iso: string) => {
    try {
      return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  return (
    <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 animate-page-enter">
      {/* Return action */}
      <div className="mb-6">
        <button
          type="button"
          onClick={onBackToFeed}
          className="inline-flex items-center gap-2 px-4 py-2 bg-[#0B0612] hover:bg-[#600296] text-zinc-100 hover:text-white border border-[#967b02] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-pink-300" />
          <span>Back to News Feed</span>
        </button>
      </div>

      {/* Page Header */}
      <header className="pb-5 mb-6 border-b-2 border-[#967b02] space-y-2">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-[#600296] border border-[#967b02] flex items-center justify-center shrink-0">
            <Megaphone className="w-4 h-4 text-white" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight font-display">
            Web Updates
          </h1>
        </div>
        <p className="text-xs sm:text-sm text-zinc-300 font-sans">
          @meelo: I will post all website updates here for yall :)
        </p>
      </header>

      {/* Admin-Only Composer (Title + Description ONLY) */}
      {isAdmin && (
        <section className="mb-8 p-5 sm:p-6 sharp-card border-t-4 border-t-[#600296]">
          <div className="flex items-center justify-between gap-2 mb-4 pb-3 border-b border-[#967b02]/60">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-pink-400" />
              <h2 className="text-base sm:text-lg font-bold text-white font-display">
                Post Web Update
              </h2>
            </div>
            <span className="text-[11px] font-mono font-semibold text-amber-300">
              Admin Only
            </span>
          </div>

          <form onSubmit={handlePublish} className="space-y-4">
            {errorMsg && (
              <div className="flex items-center gap-2 px-3 py-2.5 bg-rose-500/15 border border-[#967b02] text-rose-200 text-xs">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="webupdate-title"
                className="block text-xs font-semibold text-zinc-200 font-sans"
              >
                Title
              </label>
              <input
                id="webupdate-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={200}
                placeholder="Enter update title..."
                className="w-full px-3.5 py-2.5 bg-[#06030A] border border-[#967b02] focus:border-pink-400 focus:outline-none text-white text-base sm:text-lg font-display font-bold placeholder:text-zinc-500 transition-colors"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="webupdate-description"
                className="block text-xs font-semibold text-zinc-200 font-sans"
              >
                Description
              </label>
              <textarea
                id="webupdate-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={10000}
                rows={4}
                placeholder="Write website update details..."
                className="w-full px-3.5 py-2.5 bg-[#06030A] border border-[#967b02] focus:border-pink-400 focus:outline-none text-zinc-100 text-sm font-sans font-normal placeholder:text-zinc-500 resize-y transition-colors"
                required
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-2 px-4 py-2.5 sharp-btn-volt disabled:opacity-50 font-bold text-xs cursor-pointer"
              >
                {isSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <PlusCircle className="w-4 h-4" />
                )}
                <span>{isSubmitting ? 'Publishing...' : 'Publish Web Update'}</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Archive List */}
      <section className="space-y-4">
        <div className="flex items-center justify-between text-xs text-zinc-300">
          <span className="font-mono font-bold text-pink-300 uppercase tracking-wider text-[11px]">
            Update Archive ({updates.length})
          </span>
        </div>

        {isLoading ? (
          <div className="py-16 flex flex-col items-center justify-center text-zinc-300 space-y-3">
            <Loader2 className="w-7 h-7 animate-spin text-pink-400" />
            <p className="text-xs font-mono">Loading web updates...</p>
          </div>
        ) : updates.length === 0 ? (
          <div className="py-14 px-4 sharp-card text-center space-y-2 animate-fade-in">
            <Megaphone className="w-7 h-7 text-pink-300 mx-auto" />
            <h3 className="text-base font-bold text-white font-display">No web updates yet</h3>
          </div>
        ) : (
          <div className="space-y-5 animate-post-entrance">
            {updates.map((entry) => (
              <article
                key={entry.id}
                className="p-5 sm:p-6 sharp-card-interactive border-t-4 border-t-[#600296] space-y-3 animate-post-entrance"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-300 font-sans">
                      <span className="font-semibold text-amber-300">Admin</span>
                      <span className="text-[#967b02]">·</span>
                      <span className="text-white font-semibold">{entry.authorName}</span>
                      <span className="text-[#967b02]">·</span>
                      <span className="inline-flex items-center gap-1 text-zinc-300 font-mono-numbers">
                        <Calendar className="w-3 h-3 text-pink-300" />
                        {formatDate(entry.createdAt)}
                      </span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-black text-white font-display tracking-tight break-words">
                      {entry.title}
                    </h2>
                  </div>

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => handleDelete(entry.id)}
                      disabled={deletingId === entry.id}
                      className="p-2 text-zinc-400 hover:text-rose-300 hover:bg-rose-500/15 border border-transparent hover:border-[#967b02] transition-colors cursor-pointer shrink-0"
                    >
                      {deletingId === entry.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                    </button>
                  )}
                </div>

                <p className="text-sm text-zinc-200 leading-relaxed whitespace-pre-wrap break-words font-sans font-normal">
                  {entry.description}
                </p>

                {/* Reactions Bar */}
                <div className="pt-3 border-t border-[#967b02]/55 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(() => {
                      const entryReactions = entry.reactions || {};
                      const userReactions = getUserReactionsForEntry(entry.id);
                      const extraEmojis = Object.keys(entryReactions).filter(
                        (emoji) =>
                          emoji !== DEFAULT_REACTION_EMOJI &&
                          ((entryReactions[emoji] || 0) > 0 || userReactions.includes(emoji))
                      );
                      const displayedEmojis = [DEFAULT_REACTION_EMOJI, ...extraEmojis];

                      return displayedEmojis.map((emoji) => {
                        const count = entryReactions[emoji] || 0;
                        const hasReacted = userReactions.includes(emoji);

                        return (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => handleToggleReaction(entry, emoji)}
                            className={`flex items-center gap-1.5 px-2.5 py-1 border text-xs font-semibold transition-colors cursor-pointer ${
                              hasReacted
                                ? 'bg-[#600296] text-white border-[#967b02]'
                                : count > 0
                                ? 'bg-[#06030A] text-zinc-100 border-[#967b02] hover:bg-[#600296]/40'
                                : 'bg-[#06030A] text-zinc-300 border-[#967b02]/65 hover:text-white hover:border-[#967b02] hover:bg-[#600296]/30'
                            }`}
                          >
                            <span className="text-sm leading-none">{emoji}</span>
                            {count > 0 && (
                              <span className="font-mono-numbers text-[11px] font-bold">{count}</span>
                            )}
                          </button>
                        );
                      });
                    })()}
                  </div>

                  {/* Custom Emoji Reaction Picker Button */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenPickerId((prev) => (prev === entry.id ? null : entry.id))
                      }
                      className="flex items-center gap-1.5 px-2.5 py-1 bg-[#06030A] hover:bg-[#600296] border border-[#967b02] text-zinc-200 hover:text-white text-xs font-semibold cursor-pointer transition-colors"
                    >
                      <Smile className="w-3.5 h-3.5 text-pink-300" />
                      <span>React</span>
                    </button>

                    {openPickerId === entry.id && (
                      <EmojiPickerPopover
                        onSelectEmoji={(emoji) => handleToggleReaction(entry, emoji)}
                        onClose={() => setOpenPickerId(null)}
                      />
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
};
