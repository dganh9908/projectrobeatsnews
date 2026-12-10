import React, { useState, useEffect, useRef } from 'react';
import { User, Shield, PlusCircle, Clock, Music, X, MessageSquare } from 'lucide-react';
import { NewsCategory } from '../types';
import { useAuth } from '../context/AuthContext';
import { UserAvatar } from './UserAvatar';

interface HeaderProps {
  currentCategory: NewsCategory;
  onSelectCategory: (cat: NewsCategory) => void;
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
  onOpenAccount: (tab?: 'login' | 'profile') => void;
  onOpenAdminPanel?: () => void;
  onOpenCreatePost?: () => void;
  isDiscussionPage?: boolean;
  onOpenDiscussion?: () => void;
}

const CATEGORIES: NewsCategory[] = [
  'All',
  'Daily mission',
  'Weekly mission',
  'Weekly Leaderboard',
  'New song',
  'Updates',
];

const getCategoryTabStyle = (_cat: NewsCategory, isActive: boolean) => {
  if (!isActive) {
    return 'border-transparent text-zinc-300 hover:text-pink-200 hover:bg-[#600296]/35 hover:border-[#967b02]';
  }
  return 'border-[#967b02] text-white bg-[#600296]';
};

export const Header: React.FC<HeaderProps> = ({
  currentCategory,
  onSelectCategory,
  onOpenAccount,
  onOpenAdminPanel,
  onOpenCreatePost,
  isDiscussionPage = false,
  onOpenDiscussion,
}) => {
  const { user, isAuthenticated } = useAuth();
  const [isTimePopupOpen, setIsTimePopupOpen] = useState(false);
  const timePopupRef = useRef<HTMLDivElement>(null);

  const [timeGmt8, setTimeGmt8] = useState<string>(() => {
    const now = new Date();
    const utc = now.getTime() + now.getTimezoneOffset() * 60000;
    const gmt8Date = new Date(utc - 8 * 3600000);
    return gmt8Date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
  });

  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      const utc = now.getTime() + now.getTimezoneOffset() * 60000;
      const gmt8Date = new Date(utc - 8 * 3600000);
      setTimeGmt8(
        gmt8Date.toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        })
      );
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!isTimePopupOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (timePopupRef.current && !timePopupRef.current.contains(event.target as Node)) {
        setIsTimePopupOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsTimePopupOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isTimePopupOpen]);

  return (
    <header className="border-b-2 border-[#967b02] bg-[#0B0612]/95 backdrop-blur-md sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        {/* Top Utility Strip: Hello "user"! + Account & Staff/Admin Controls */}
        <div className="py-2 flex flex-row items-center justify-between gap-2 text-xs text-zinc-300 w-full flex-nowrap border-b border-[#967b02]/45">
          <div className="flex items-center gap-2 text-[11px] sm:text-xs min-w-0">
            <span className="font-medium text-zinc-300 truncate">
              Hello <span className="font-bold text-pink-200">"{user?.displayName || user?.username || 'user'}"</span>!
            </span>
          </div>

          <div className="flex items-center gap-1.5 font-sans shrink-0">
            {/* Post button (Staff & Admin only) */}
            {isAuthenticated && user && (user.role === 'staff' || user.role === 'admin' || user.permissions?.canPublishNews) && (
              <button
                type="button"
                onClick={onOpenCreatePost}
                className="flex items-center gap-1.5 px-2.5 py-1 sharp-btn-volt text-[11px] sm:text-xs font-bold cursor-pointer shrink-0 whitespace-nowrap"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Post</span>
              </button>
            )}

            {/* Song List (Admin only) */}
            {isAuthenticated && user?.role === 'admin' && (
              <button
                type="button"
                onClick={() => onSelectCategory('Song List')}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-[11px] sm:text-xs font-semibold cursor-pointer transition-colors border border-[#967b02] shrink-0 whitespace-nowrap ${
                  currentCategory === 'Song List'
                    ? 'bg-[#600296] text-white'
                    : 'bg-[#06030A] hover:bg-[#600296]/70 text-pink-200 hover:text-white'
                }`}
              >
                <Music className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Song List</span>
              </button>
            )}

            {/* Admin Panel button (Admin only) */}
            {isAuthenticated && user?.role === 'admin' && (
              <button
                type="button"
                onClick={onOpenAdminPanel}
                className="flex items-center gap-1.5 px-2.5 py-1 bg-[#06030A] hover:bg-[#600296]/70 text-zinc-100 hover:text-white border border-[#967b02] text-[11px] sm:text-xs font-semibold cursor-pointer transition-colors shrink-0 whitespace-nowrap"
              >
                <Shield className="w-3.5 h-3.5 text-pink-300" />
                <span className="hidden sm:inline">Admin Panel</span>
              </button>
            )}

            {/* Account Button */}
            {isAuthenticated && user ? (
              <button
                type="button"
                onClick={() => onOpenAccount('profile')}
                className="flex items-center gap-2 px-2.5 py-1 bg-[#06030A] hover:bg-[#600296]/70 text-zinc-100 border border-[#967b02] text-[11px] sm:text-xs transition-colors cursor-pointer group shrink-0 whitespace-nowrap"
              >
                <UserAvatar src={user.avatar} size="xs" />
                <span className="font-semibold text-white group-hover:text-pink-200 transition-colors truncate max-w-[85px] sm:max-w-[140px]">
                  {user.displayName || user.username}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenAccount('login')}
                className="flex items-center gap-1.5 px-3 py-1 sharp-btn-volt text-[11px] sm:text-xs font-bold cursor-pointer shrink-0 whitespace-nowrap"
              >
                <User className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </div>

        {/* Brand Masthead Row: RoBeats! News (Left) + Discussion & RoBeats! Time Clock (Right) */}
        <div className="py-2 sm:py-2.5 flex flex-row items-center justify-between gap-2">
          <h1
            onClick={() => onSelectCategory('All')}
            className="text-xl sm:text-2xl font-black tracking-tight text-white cursor-pointer text-left inline-flex items-center gap-2 hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 select-none"
          >
            <img
              src="/assets/aistudio/5e2ae5a35b9afad91b12a1699b6a19ff_7403289f.webp"
              alt="RoBeats! News"
              className="w-7 h-7 sm:w-8 sm:h-8 object-contain shrink-0"
            />
            <span className="inline-flex items-baseline gap-0.5">
              <span>RoBeats</span>
              <span className="text-pink-400">!</span>
              <span className="ml-1 font-bold text-pink-100">News</span>
            </span>
          </h1>

          {/* Right Controls: Discussion Button (left) + RoBeats! Time Clock Icon Button (right) */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onOpenDiscussion}
              className={`w-8 h-8 sm:w-auto sm:h-9 sm:px-3 border border-[#967b02] flex items-center justify-center gap-1.5 text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                isDiscussionPage
                  ? 'bg-[#600296] text-white shadow-[3px_3px_0_0_rgba(150,123,2,0.45)]'
                  : 'bg-[#06030A] hover:bg-[#600296] text-pink-100 hover:text-white'
              }`}
              aria-label="Discussion"
              aria-current={isDiscussionPage ? 'page' : undefined}
            >
              <MessageSquare className="w-4 h-4 shrink-0 text-pink-300" />
              <span className="hidden sm:inline">Discussion</span>
            </button>

            {/* RoBeats! Time Clock Icon Button + Sharp Popup */}
            <div className="relative shrink-0" ref={timePopupRef}>
              <button
                type="button"
                onClick={() => setIsTimePopupOpen((prev) => !prev)}
                className={`w-8 h-8 sm:w-9 sm:h-9 border border-[#967b02] flex items-center justify-center transition-all cursor-pointer ${
                  isTimePopupOpen
                    ? 'bg-[#600296] text-white shadow-[3px_3px_0_0_rgba(150,123,2,0.45)]'
                    : 'bg-[#06030A] hover:bg-[#600296] text-pink-300 hover:text-white'
                }`}
                aria-label="Show RoBeats! Time"
                aria-expanded={isTimePopupOpen}
              >
                <Clock className="w-4 h-4" />
              </button>

              {isTimePopupOpen && (
                <div
                  role="dialog"
                  aria-label="RoBeats! Time"
                  className="absolute right-0 top-full mt-2 w-60 sm:w-64 bg-[#0B0612] border border-[#967b02] border-t-4 border-t-[#600296] shadow-[6px_6px_0_0_#020105] p-4 z-50 animate-modal-pop"
                >
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#967b02]/60">
                    <div className="flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 text-pink-300 shrink-0" />
                      <span className="text-xs font-bold uppercase tracking-wider text-pink-200 font-mono">
                        RoBeats! Time
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsTimePopupOpen(false)}
                      className="p-0.5 text-zinc-400 hover:text-white hover:bg-[#600296]/60 transition-colors cursor-pointer"
                      aria-label="Close RoBeats! Time popup"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="pt-3 text-center">
                    <div className="text-xl sm:text-2xl font-bold text-white font-mono-numbers tracking-tight">
                      {timeGmt8}
                    </div>
                    <div className="text-[11px] text-zinc-400 font-mono mt-1">
                      GMT-8 (RoBeats Server Time)
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Sharp Editorial Category Navigation Rail */}
        <div className="border-t border-[#967b02]/45 flex items-center">
          <nav className="flex items-center gap-1 overflow-x-auto w-full scrollbar-none text-xs">
            {CATEGORIES.map((category) => {
              const isActive = !isDiscussionPage && currentCategory === category;
              const tabStyle = getCategoryTabStyle(category, isActive);

              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => onSelectCategory(category)}
                  className={`px-3.5 py-2.5 font-semibold whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 border-b-2 transition-colors ${tabStyle}`}
                >
                  <span>{category}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>
    </header>
  );
};
