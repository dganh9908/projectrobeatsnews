import React, { useState, useEffect, useRef } from 'react';
import { User, Shield, PlusCircle, Clock, Music, X, MessageSquare, Sun, Moon } from 'lucide-react';
import { NewsCategory } from '../types';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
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
  'Today News',
  'All',
  'Daily mission',
  'Weekly mission',
  'Weekly Leaderboard',
];

const getCategoryTabStyle = (_cat: NewsCategory, isActive: boolean) => {
  if (!isActive) {
    return 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800';
  }
  return 'bg-slate-900 dark:bg-blue-600 text-white shadow-sm';
};

export const Header: React.FC<HeaderProps> = React.memo(({
  currentCategory,
  onSelectCategory,
  onOpenAccount,
  onOpenAdminPanel,
  onOpenCreatePost,
  isDiscussionPage = false,
  onOpenDiscussion,
}) => {
  const { user, isAuthenticated } = useAuth();
  const { theme, setTheme } = useTheme();
  const [isTimePopupOpen, setIsTimePopupOpen] = useState(false);
  const timePopupRef = useRef<HTMLDivElement>(null);

  const formatGmt8Now = () => {
    const now = new Date();
    const utc = now.getTime() + now.getTimezoneOffset() * 60000;
    const gmt8Date = new Date(utc - 8 * 3600000);
    return gmt8Date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
  };

  const [timeGmt8, setTimeGmt8] = useState<string>(formatGmt8Now);

  // Only tick the RoBeats! Time clock while the popup is actually open so Header never re-renders every second
  useEffect(() => {
    if (!isTimePopupOpen) return;
    setTimeGmt8(formatGmt8Now());
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setTimeGmt8(formatGmt8Now());
    }, 1000);
    return () => clearInterval(timer);
  }, [isTimePopupOpen]);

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
    <header className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 lg:bg-white/95 lg:dark:bg-slate-900/95 lg:backdrop-blur-md sticky top-0 z-40 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[0_1px_4px_rgba(0,0,0,0.35)] transition-colors">
      <div className="max-w-[1680px] mx-auto px-[clamp(0.875rem,2vw,1.75rem)]">
        {/* Top Utility Strip: Hello "user"! + Account & Staff/Admin Controls */}
        <div className="py-2 flex flex-row items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 w-full flex-nowrap border-b border-slate-100 dark:border-slate-800/80">
          <div className="flex items-center gap-2 text-[11px] sm:text-xs min-w-0">
            <span className="font-medium text-slate-500 dark:text-slate-400 truncate">
              Hello <span className="font-semibold text-slate-900 dark:text-white">"{user?.displayName || user?.username || 'user'}"</span>!
            </span>
          </div>

          <div className="flex items-center gap-1.5 font-sans shrink-0">
            {/* Post button (Staff & Admin only) */}
            {isAuthenticated && user && (user.role === 'staff' || user.role === 'admin' || user.permissions?.canPublishNews) && (
              <button
                type="button"
                onClick={onOpenCreatePost}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-[11px] sm:text-xs font-semibold cursor-pointer transition-colors shadow-xs shrink-0 whitespace-nowrap"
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
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-semibold cursor-pointer transition-colors border shrink-0 whitespace-nowrap ${
                  currentCategory === 'Song List'
                    ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900 dark:border-blue-500'
                    : 'bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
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
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-[11px] sm:text-xs font-semibold cursor-pointer transition-colors shrink-0 whitespace-nowrap"
              >
                <Shield className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span className="hidden sm:inline">Admin Panel</span>
              </button>
            )}

            {/* Account Button */}
            {isAuthenticated && user ? (
              <button
                type="button"
                onClick={() => onOpenAccount('profile')}
                className="flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 text-[11px] sm:text-xs transition-colors cursor-pointer group shrink-0 whitespace-nowrap"
              >
                <UserAvatar src={user.avatar} size="xs" />
                <span className="font-semibold text-slate-800 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors truncate max-w-[85px] sm:max-w-[140px]">
                  {user.displayName || user.username}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenAccount('login')}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-[11px] sm:text-xs font-semibold cursor-pointer transition-colors shadow-xs shrink-0 whitespace-nowrap"
              >
                <User className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </div>

        {/* Brand Masthead Row: RoBeats!News + Light/Dark Mode Icons (Left) + Discussion & RoBeats! Time Clock (Right) */}
        <div className="py-2 sm:py-2.5 flex flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <h1
              onClick={() => onSelectCategory('Today News')}
              className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white cursor-pointer text-left inline-flex items-center gap-2 hover:opacity-85 transition-opacity whitespace-nowrap shrink-0 select-none"
            >
              <img
                src="/assets/aistudio/5e2ae5a35b9afad91b12a1699b6a19ff_7403289f.webp"
                alt="RoBeats!News"
                className="w-7 h-7 sm:w-8 sm:h-8 object-contain shrink-0 rounded-lg"
              />
              <span className="inline-flex items-baseline">
                <span>RoBeats</span>
                <span className="text-blue-600 dark:text-blue-400">!</span>
                <span className="font-bold text-slate-700 dark:text-slate-200">News</span>
              </span>
            </h1>

            {/* Light Mode & Dark Mode Icon Toggle Buttons */}
            <div
              className="inline-flex items-center p-0.5 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0"
              role="group"
              aria-label="Theme mode"
            >
              <button
                type="button"
                onClick={() => setTheme('light')}
                title="Light Mode"
                aria-label="Light Mode"
                aria-pressed={theme === 'light'}
                className={`w-7 h-7 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                  theme === 'light'
                    ? 'bg-white text-amber-500 shadow-xs'
                    : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setTheme('dark')}
                title="Dark Mode"
                aria-label="Dark Mode"
                aria-pressed={theme === 'dark'}
                className={`w-7 h-7 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                  theme === 'dark'
                    ? 'bg-slate-950 text-blue-400 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Right Controls: Discussion Button (left) + RoBeats! Time Clock Icon Button (right) */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onOpenDiscussion}
              className={`w-9 h-9 sm:w-auto sm:h-9 sm:px-3.5 rounded-full border flex items-center justify-center gap-1.5 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                isDiscussionPage
                  ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                  : 'bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
              }`}
              aria-label="Discussion"
              aria-current={isDiscussionPage ? 'page' : undefined}
            >
              <MessageSquare className={`w-4 h-4 shrink-0 ${isDiscussionPage ? 'text-white' : 'text-blue-600 dark:text-blue-400'}`} />
              <span className="hidden sm:inline">Discussion</span>
            </button>

            {/* RoBeats! Time Clock Icon Button + Rounded Popup */}
            <div className="relative shrink-0" ref={timePopupRef}>
              <button
                type="button"
                onClick={() => setIsTimePopupOpen((prev) => !prev)}
                className={`w-9 h-9 rounded-full border flex items-center justify-center transition-all cursor-pointer ${
                  isTimePopupOpen
                    ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                    : 'bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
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
                  className="absolute right-0 top-full mt-2 w-60 sm:w-64 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl p-4 z-50 animate-modal-pop"
                >
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                        RoBeats! Time
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsTimePopupOpen(false)}
                      className="p-1 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      aria-label="Close RoBeats! Time popup"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="pt-3 text-center">
                    <div className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white font-mono-numbers tracking-tight">
                      {timeGmt8}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-1">
                      GMT-8 (RoBeats Server Time)
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Centered Rounded Category Navigation Rail */}
        <div className="border-t border-slate-100 dark:border-slate-800/80 py-1.5 flex items-center">
          <nav className="flex items-center gap-1 overflow-x-auto w-fit max-w-full mx-auto scrollbar-none text-xs">
            {CATEGORIES.map((category) => {
              const isActive = !isDiscussionPage && currentCategory === category;
              const tabStyle = getCategoryTabStyle(category, isActive);

              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => onSelectCategory(category)}
                  className={`px-3.5 py-1.5 rounded-full font-semibold whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 transition-colors ${tabStyle}`}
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
});

Header.displayName = 'Header';
