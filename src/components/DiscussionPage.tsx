import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ArrowLeft,
  MessageSquare,
  Send,
  Lock,
  Reply,
  Trash2,
  Edit3,
  Check,
  X,
  Smile,
  Loader2,
  AlertCircle,
  Search,
} from 'lucide-react';
import { DiscussionMessage, DiscussionTopic } from '../types';
import { useAuth } from '../context/AuthContext';
import { UserAvatar } from './UserAvatar';
import { EmojiPickerPopover } from './EmojiPickerPopover';
import {
  subscribeToDiscussionMessages,
  createDiscussionMessageInFirestore,
  updateDiscussionMessageInFirestore,
  toggleDiscussionReactionInFirestore,
  deleteDiscussionMessageInFirestore,
} from '../services/firestoreService';

interface DiscussionPageProps {
  onBackToFeed: () => void;
  onOpenAccount: (tab?: 'login' | 'profile') => void;
  onSelectUser?: (userProfile: any) => void;
}

const TOPIC_OPTIONS: Array<{ id: DiscussionTopic; label: string }> = [
  { id: 'general', label: 'General' },
  { id: 'missions', label: 'Missions' },
];

const TOPIC_LABELS: Record<DiscussionTopic, string> = {
  general: 'General',
  missions: 'Missions',
  songs: 'Songs & Charts',
  feedback: 'Feedback',
};

function formatMessageTimestamp(iso: string): string {
  const date = new Date(iso);
  if (isNaN(date.getTime())) return '';
  const now = new Date();
  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (isSameDay) {
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  }

  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function getLocalReactionsKey(uid: string): string {
  return `robeats_discussion_reactions_${uid}`;
}

export const DiscussionPage: React.FC<DiscussionPageProps> = ({
  onBackToFeed,
  onOpenAccount,
  onSelectUser,
}) => {
  const { user, isAuthenticated } = useAuth();

  const [messages, setMessages] = useState<DiscussionMessage[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeTopic, setActiveTopic] = useState<DiscussionTopic>('general');
  const [searchQuery, setSearchQuery] = useState('');

  const [draft, setDraft] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [replyTarget, setReplyTarget] = useState<DiscussionMessage | null>(null);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Inline delete confirmation state
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Emoji picker open per message
  const [openEmojiForId, setOpenEmojiForId] = useState<string | null>(null);
  const [userReactionsMap, setUserReactionsMap] = useState<Record<string, string[]>>({});

  const listEndRef = useRef<HTMLDivElement>(null);
  const composerInputRef = useRef<HTMLTextAreaElement>(null);
  const prevCountRef = useRef<number>(0);

  const isStaffOrAdmin = Boolean(
    isAuthenticated && user && (user.role === 'admin' || user.role === 'staff')
  );

  // Load user's reacted emojis map from localStorage
  useEffect(() => {
    if (!user?.id) {
      setUserReactionsMap({});
      return;
    }
    try {
      const saved = localStorage.getItem(getLocalReactionsKey(user.id));
      if (saved) {
        setUserReactionsMap(JSON.parse(saved));
      }
    } catch {
      setUserReactionsMap({});
    }
  }, [user?.id]);

  // Real-time Firestore listener
  useEffect(() => {
    setIsLoading(true);
    setLoadError(null);

    const unsubscribe = subscribeToDiscussionMessages(
      (items) => {
        setMessages(items);
        setIsLoading(false);
        setLoadError(null);
      },
      (err) => {
        setIsLoading(false);
        setLoadError(err?.message || 'Unable to load discussion messages right now.');
      },
      100
    );

    return () => unsubscribe();
  }, []);

  const filteredMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return messages.filter((msg) => {
      if (msg.topic !== activeTopic) return false;
      if (!q) return true;
      return (
        msg.content.toLowerCase().includes(q) ||
        msg.authorName.toLowerCase().includes(q) ||
        (msg.authorUsername || '').toLowerCase().includes(q)
      );
    });
  }, [messages, activeTopic, searchQuery]);

  // Smooth scroll to latest message when new messages arrive
  useEffect(() => {
    if (filteredMessages.length > prevCountRef.current) {
      listEndRef.current?.scrollIntoView({ behavior: prevCountRef.current === 0 ? 'auto' : 'smooth' });
    }
    prevCountRef.current = filteredMessages.length;
  }, [filteredMessages.length]);

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!isAuthenticated || !user) {
      onOpenAccount('login');
      return;
    }
    const trimmed = draft.trim();
    if (!trimmed || isSending) return;

    setIsSending(true);
    setActionError(null);
    try {
      await createDiscussionMessageInFirestore({
        topic: activeTopic,
        content: trimmed,
        authorName: user.displayName || user.username || 'Player',
        authorUsername: user.username,
        authorAvatar: user.avatar,
        authorRole: user.role,
        replyTo: replyTarget
          ? {
              id: replyTarget.id,
              authorName: replyTarget.authorName,
              preview: replyTarget.content,
            }
          : null,
      });
      setDraft('');
      setReplyTarget(null);
      setTimeout(() => {
        listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 80);
    } catch (err: any) {
      setActionError(err?.message || 'Failed to send message. Please try again.');
    } finally {
      setIsSending(false);
    }
  };

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleStartReply = (msg: DiscussionMessage) => {
    if (!isAuthenticated || !user) {
      onOpenAccount('login');
      return;
    }
    setReplyTarget(msg);
    composerInputRef.current?.focus();
  };

  const handleStartEdit = (msg: DiscussionMessage) => {
    setEditingId(msg.id);
    setEditDraft(msg.content);
    setConfirmDeleteId(null);
    setActionError(null);
  };

  const handleSaveEdit = async (messageId: string) => {
    const trimmed = editDraft.trim();
    if (!trimmed || isSavingEdit) return;
    setIsSavingEdit(true);
    setActionError(null);
    try {
      await updateDiscussionMessageInFirestore(messageId, trimmed);
      setEditingId(null);
      setEditDraft('');
    } catch (err: any) {
      setActionError(err?.message || 'Failed to update message.');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    if (deletingId) return;
    setDeletingId(messageId);
    setActionError(null);
    try {
      await deleteDiscussionMessageInFirestore(messageId);
      setConfirmDeleteId(null);
    } catch (err: any) {
      setActionError(err?.message || 'Failed to delete message.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleToggleReaction = async (msg: DiscussionMessage, emoji: string) => {
    if (!isAuthenticated || !user) {
      onOpenAccount('login');
      return;
    }
    setActionError(null);
    const prevList = userReactionsMap[msg.id] || [];
    const hasReacted = prevList.includes(emoji);
    const delta: 1 | -1 = hasReacted ? -1 : 1;

    const nextList = hasReacted ? prevList.filter((item) => item !== emoji) : [...prevList, emoji];
    const nextMap = { ...userReactionsMap, [msg.id]: nextList };
    setUserReactionsMap(nextMap);
    try {
      localStorage.setItem(getLocalReactionsKey(user.id), JSON.stringify(nextMap));
    } catch {
      // ignore storage quota
    }

    try {
      await toggleDiscussionReactionInFirestore(msg.id, emoji, delta);
    } catch (err: any) {
      // Rollback local reaction state
      setUserReactionsMap(userReactionsMap);
      setActionError(err?.message || 'Failed to update reaction.');
    }
  };

  const handleOpenAuthorProfile = (msg: DiscussionMessage) => {
    if (!onSelectUser) return;
    onSelectUser({
      id: msg.authorUid,
      username: msg.authorUsername || msg.authorName.toLowerCase().replace(/\s+/g, '_'),
      displayName: msg.authorName,
      avatar: msg.authorAvatar,
      role: msg.authorRole,
    });
  };

  return (
    <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-7 animate-page-enter flex flex-col">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <button
            type="button"
            onClick={onBackToFeed}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer mb-2.5 shadow-2xs"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>Back to News Feed</span>
          </button>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight text-balance">
            Discussion
          </h1>
        </div>

        {/* Search messages */}
        <div className="relative w-full sm:w-64 shrink-0">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search discussion..."
            className="w-full pl-8 pr-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-full text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 transition-colors"
          />
        </div>
      </div>

      {/* Topic Pills */}
      <div className="flex items-center gap-2 overflow-x-auto scrollbar-none py-3">
        {TOPIC_OPTIONS.map((topic) => (
          <button
            key={topic.id}
            type="button"
            onClick={() => setActiveTopic(topic.id)}
            className={`px-4 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              activeTopic === topic.id
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {topic.label}
          </button>
        ))}
      </div>

      {/* Discussion Card */}
      <section className="mt-1 flex-1 flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden min-h-[460px]">
        {/* Error Banner */}
        {(loadError || actionError) && (
          <div className="px-4 py-2.5 bg-rose-50 dark:bg-rose-950/50 border-b border-rose-200 dark:border-rose-800/60 flex items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-300">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 text-rose-500 dark:text-rose-400 shrink-0" />
              <span className="truncate">{actionError || loadError}</span>
            </div>
            {actionError && (
              <button
                type="button"
                onClick={() => setActionError(null)}
                className="p-0.5 text-rose-500 dark:text-rose-400 hover:text-rose-800 dark:hover:text-rose-200 cursor-pointer shrink-0"
                aria-label="Dismiss error"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {/* Messages Stream */}
        <div className="flex-1 overflow-y-auto max-h-[58vh] min-h-[300px] divide-y divide-slate-100 dark:divide-slate-800/80">
          {isLoading ? (
            <div className="py-20 flex flex-col items-center justify-center gap-2.5 text-slate-500 dark:text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin text-blue-600 dark:text-blue-400" />
              <span className="text-xs font-mono">Loading discussion...</span>
            </div>
          ) : filteredMessages.length === 0 ? (
            <div className="py-16 px-6 text-center space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800/60 flex items-center justify-center mx-auto text-blue-600 dark:text-blue-400">
                <MessageSquare className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {searchQuery.trim() ? 'No matching messages' : 'No messages yet'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                  {searchQuery.trim()
                    ? 'Try a different keyword or switch topic.'
                    : 'Start the conversation about daily missions, songs, charts, or RoBeats updates.'}
                </p>
              </div>
              {!isAuthenticated && (
                <button
                  type="button"
                  onClick={() => onOpenAccount('login')}
                  className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs cursor-pointer transition-colors"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Sign In to Start Chatting</span>
                </button>
              )}
            </div>
          ) : (
            filteredMessages.map((msg) => {
              const isOwn = Boolean(isAuthenticated && user && user.id === msg.authorUid);
              const canDelete = isOwn || isStaffOrAdmin;
              const isEditing = editingId === msg.id;
              const reactionEntries = Object.entries(msg.reactions || {}).filter(
                ([, count]) => Number(count) > 0
              );
              const myReactions = userReactionsMap[msg.id] || [];
              const wasEdited =
                msg.updatedAt &&
                msg.createdAt &&
                Math.abs(new Date(msg.updatedAt).getTime() - new Date(msg.createdAt).getTime()) > 5000 &&
                !reactionEntries.length;

              return (
                <div
                  key={msg.id}
                  className="px-4 py-3.5 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors group"
                >
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => handleOpenAuthorProfile(msg)}
                      className="shrink-0 mt-0.5 cursor-pointer"
                    >
                      <UserAvatar src={msg.authorAvatar} alt={msg.authorName} size="sm" />
                    </button>

                    <div className="flex-1 min-w-0">
                      {/* Author Metadata Row */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap text-xs min-w-0">
                          <button
                            type="button"
                            onClick={() => handleOpenAuthorProfile(msg)}
                            className="font-bold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer truncate max-w-[180px]"
                          >
                            {msg.authorName}
                          </button>

                          {msg.authorRole === 'admin' && (
                            <>
                              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300">Admin</span>
                            </>
                          )}
                          {msg.authorRole === 'staff' && (
                            <>
                              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-800 dark:text-blue-300">
                                RoBeats!News Staff
                              </span>
                            </>
                          )}

                          <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                          <span className="text-[11px] text-slate-400 dark:text-slate-500 font-mono-numbers">
                            {formatMessageTimestamp(msg.createdAt)}
                          </span>
                          {wasEdited && (
                            <span className="text-[10px] text-slate-400 dark:text-slate-500">(edited)</span>
                          )}
                        </div>

                        {/* Message Actions */}
                        {!isEditing && (
                          <div className="flex items-center gap-1 shrink-0 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                            <button
                              type="button"
                              onClick={() => handleStartReply(msg)}
                              className="p-1.5 rounded-full text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors cursor-pointer"
                              aria-label="Reply to message"
                            >
                              <Reply className="w-3.5 h-3.5" />
                            </button>

                            <div className="relative">
                              <button
                                type="button"
                                onClick={() => {
                                  if (!isAuthenticated) {
                                    onOpenAccount('login');
                                    return;
                                  }
                                  setOpenEmojiForId(openEmojiForId === msg.id ? null : msg.id);
                                }}
                                className="p-1.5 rounded-full text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors cursor-pointer"
                                aria-label="Add emoji reaction"
                              >
                                <Smile className="w-3.5 h-3.5" />
                              </button>
                              {openEmojiForId === msg.id && (
                                <EmojiPickerPopover
                                  onSelectEmoji={(emoji) => {
                                    handleToggleReaction(msg, emoji);
                                    setOpenEmojiForId(null);
                                  }}
                                  onClose={() => setOpenEmojiForId(null)}
                                />
                              )}
                            </div>

                            {isOwn && (
                              <button
                                type="button"
                                onClick={() => handleStartEdit(msg)}
                                className="p-1.5 rounded-full text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors cursor-pointer"
                                aria-label="Edit message"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {canDelete && (
                              confirmDeleteId === msg.id ? (
                                <div className="flex items-center gap-1.5 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800/70 rounded-full px-2.5 py-0.5 text-[11px]">
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteMessage(msg.id)}
                                    disabled={deletingId === msg.id}
                                    className="text-rose-700 dark:text-rose-300 hover:text-rose-900 dark:hover:text-rose-200 font-bold cursor-pointer disabled:opacity-50"
                                  >
                                    {deletingId === msg.id ? '...' : 'Delete'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                                    aria-label="Cancel delete"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(msg.id)}
                                  className="p-1.5 rounded-full text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
                                  aria-label="Delete message"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )
                            )}
                          </div>
                        )}
                      </div>

                      {/* Reply Reference Preview */}
                      {msg.replyToAuthor && msg.replyToPreview && (
                        <div className="mt-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 flex items-center gap-1.5 min-w-0">
                          <Reply className="w-3 h-3 text-blue-600 dark:text-blue-400 shrink-0" />
                          <span className="font-semibold text-slate-900 dark:text-white shrink-0">
                            {msg.replyToAuthor}:
                          </span>
                          <span className="truncate">{msg.replyToPreview}</span>
                        </div>
                      )}

                      {/* Message Content or Inline Editor */}
                      {isEditing ? (
                        <div className="mt-2 space-y-2">
                          <textarea
                            value={editDraft}
                            onChange={(e) => setEditDraft(e.target.value)}
                            maxLength={1500}
                            rows={2}
                            className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 resize-none"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleSaveEdit(msg.id)}
                              disabled={isSavingEdit || !editDraft.trim()}
                              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>{isSavingEdit ? 'Saving...' : 'Save'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(null);
                                setEditDraft('');
                              }}
                              className="px-3.5 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap break-words">
                          {msg.content}
                        </p>
                      )}

                      {/* Reactions Row */}
                      {reactionEntries.length > 0 && (
                        <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                          {reactionEntries.map(([emoji, count]) => {
                            const reacted = myReactions.includes(emoji);
                            return (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => handleToggleReaction(msg, emoji)}
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-xs font-mono-numbers transition-colors cursor-pointer ${
                                  reacted
                                    ? 'bg-blue-50 dark:bg-blue-900/40 border-blue-300 dark:border-blue-600 text-blue-700 dark:text-blue-300 font-semibold'
                                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                                }`}
                              >
                                <span>{emoji}</span>
                                <span className="text-[11px]">{count}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={listEndRef} />
        </div>

        {/* Bottom Composer (Requires Account) */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60">
          {!isAuthenticated || !user ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-1">
              <div className="flex items-start sm:items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-900/40 border border-blue-200 dark:border-blue-700/60 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    Sign in to participate in Discussion
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    You need an account to send messages, reply, or react in this chat.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onOpenAccount('login')}
                className="px-4 py-2 rounded-full bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto transition-colors"
              >
                Sign In to Chat
              </button>
            </div>
          ) : (
            <form onSubmit={handleSendMessage} className="space-y-2.5">
              {/* Reply Banner */}
              {replyTarget && (
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Reply className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span className="text-slate-500 dark:text-slate-400 shrink-0">Replying to</span>
                    <span className="font-bold text-slate-900 dark:text-white shrink-0">
                      {replyTarget.authorName}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 truncate">{replyTarget.content}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReplyTarget(null)}
                    className="p-0.5 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
                    aria-label="Cancel reply"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Text Input + Send Button */}
              <div className="flex items-end gap-2">
                <textarea
                  ref={composerInputRef}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={handleComposerKeyDown}
                  maxLength={1500}
                  rows={2}
                  placeholder={`Message #${TOPIC_LABELS[activeTopic].toLowerCase()}... (Enter to send, Shift+Enter for new line)`}
                  className="flex-1 px-3.5 py-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 resize-none"
                />

                <button
                  type="submit"
                  disabled={isSending || !draft.trim()}
                  className="px-5 py-2.5 rounded-full bg-blue-600 hover:bg-blue-700 text-white disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 dark:disabled:text-slate-600 font-bold text-xs cursor-pointer disabled:cursor-not-allowed inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 h-[42px] transition-colors shadow-xs"
                >
                  {isSending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span>Send</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </section>
    </main>
  );
};
