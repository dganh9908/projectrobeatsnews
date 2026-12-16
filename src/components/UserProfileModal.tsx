import React, { useState, useEffect } from 'react';
import {
  X,
  Crown,
  Shield,
  Zap,
  User as UserIcon,
  Edit3,
} from 'lucide-react';
import { User, RankConfig } from '../types';
import { useAuth } from '../context/AuthContext';
import { fetchRanksList, fetchUserProfile } from '../services/fandomService';
import { UserAvatar } from './UserAvatar';

interface UserProfileModalProps {
  user: User | {
    id?: string;
    name?: string;
    username?: string;
    displayName?: string;
    avatar?: string;
    role?: string;
    roBeatsRank?: string;
    [key: string]: any;
  } | null;
  isOpen: boolean;
  onClose: () => void;
  onEditOwnProfile?: () => void;
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  user: initialUser,
  isOpen,
  onClose,
  onEditOwnProfile,
}) => {
  const { user: currentUser } = useAuth();
  const [profileData, setProfileData] = useState<any>(initialUser);
  const [ranks, setRanks] = useState<RankConfig[]>([]);

  useEffect(() => {
    fetchRanksList().then(setRanks).catch(() => {});
  }, []);

  useEffect(() => {
    if (!initialUser || !isOpen) return;

    setProfileData(initialUser);
    const identifier = initialUser.username || initialUser.name || initialUser.displayName || initialUser.id;
    if (!identifier) return;

    fetchUserProfile(identifier)
      .then((fullUser) => {
        if (fullUser) {
          setProfileData((prev: any) => ({
            ...prev,
            ...fullUser,
          }));
        }
      })
      .catch(() => {});
  }, [initialUser, isOpen]);

  if (!isOpen || !profileData) return null;

  const rawRole = (profileData.role || 'player').toLowerCase();
  const roleName =
    rawRole === 'admin' ? 'Administrator' :
    rawRole === 'staff' ? 'RoBeats!News Staff' :
    rawRole === 'robeatsdev' ? 'RoBeats Developer' :
    'Rhythm Player';

  const roleColorClass =
    rawRole === 'admin' ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800' :
    rawRole === 'staff' ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800' :
    rawRole === 'robeatsdev' ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800' :
    'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';

  const username = profileData.username || profileData.name?.toLowerCase().replace(/\s+/g, '_') || 'player';
  const displayName = profileData.displayName || profileData.name || username;
  const avatar = profileData.avatar || '';

  const isSelf = currentUser && (currentUser.id === profileData.id || currentUser.username?.toLowerCase() === username.toLowerCase());

  const rankObj = profileData.roBeatsRank ? ranks.find(r => r.name.toLowerCase() === profileData.roBeatsRank.toLowerCase()) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/65 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-modal-pop"
        onClick={e => e.stopPropagation()}
      >
        {/* Header Bar */}
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900/90">
          <div className="flex items-center gap-2">
            <UserIcon className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span className="text-xs font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wider font-mono">User Profile</span>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Profile Content */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Hero Banner & Avatar */}
          <div className="relative rounded-2xl bg-slate-50 dark:bg-slate-800/70 p-5 border border-slate-200 dark:border-slate-700 flex flex-col items-center text-center">
            <div className="relative mb-3">
              <UserAvatar
                src={avatar}
                alt={displayName}
                size="xl"
              />
              {rawRole === 'admin' && (
                <span className="absolute -bottom-1 -right-1 p-1 rounded-full bg-amber-500 text-white shadow-sm z-20">
                  <Crown className="w-3.5 h-3.5" />
                </span>
              )}
              {rawRole === 'staff' && (
                <span className="absolute -bottom-1 -right-1 p-1 rounded-full bg-blue-600 text-white shadow-sm z-20">
                  <Shield className="w-3.5 h-3.5" />
                </span>
              )}
              {rawRole === 'robeatsdev' && (
                <span className="absolute -bottom-1 -right-1 p-1 rounded-full bg-indigo-600 text-white shadow-sm z-20">
                  <Zap className="w-3.5 h-3.5" />
                </span>
              )}
            </div>

            <h3 className="text-lg font-black text-slate-900 dark:text-white leading-tight font-display">{displayName}</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">@{username}</p>

            <div className="flex items-center gap-1.5 mt-3 flex-wrap justify-center">
              <span className={`text-[10px] uppercase font-bold tracking-wider px-2.5 py-0.5 rounded-full border ${roleColorClass}`}>
                {roleName}
              </span>

              {rankObj && (
                <span
                  className="text-[10px] font-bold px-2.5 py-0.5 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center gap-1"
                  style={{ color: rankObj.color }}
                >
                  {rankObj.iconUrl && (
                    <img src={rankObj.iconUrl} alt={rankObj.name} className="w-3 h-3 object-contain shrink-0" />
                  )}
                  <span>{rankObj.name}</span>
                </span>
              )}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-center">
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              User profile informations will be added soon! Working on this :)
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 flex items-center justify-between">
          {isSelf && onEditOwnProfile && (
            <button
              onClick={() => {
                onClose();
                onEditOwnProfile();
              }}
              className="text-xs text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit My Profile</span>
            </button>
          )}

          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-full bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs cursor-pointer transition-colors ml-auto"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
