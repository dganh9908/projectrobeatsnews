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

  // When initialUser changes, fetch full profile so rank and role are up to date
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
    rawRole === 'admin' ? 'bg-amber-500/20 text-amber-200 border-[#967b02]' :
    rawRole === 'staff' ? 'bg-[#600296] text-white border-[#967b02]' :
    rawRole === 'robeatsdev' ? 'bg-[#600296]/70 text-pink-200 border-[#967b02]' :
    'bg-[#06030A] text-zinc-200 border-[#967b02]';

  const username = profileData.username || profileData.name?.toLowerCase().replace(/\s+/g, '_') || 'player';
  const displayName = profileData.displayName || profileData.name || username;
  const avatar = profileData.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80';

  const isSelf = currentUser && (currentUser.id === profileData.id || currentUser.username?.toLowerCase() === username.toLowerCase());

  const rankObj = profileData.roBeatsRank ? ranks.find(r => r.name.toLowerCase() === profileData.roBeatsRank.toLowerCase()) : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#020105]/85 backdrop-blur-md animate-in fade-in duration-200">
      <div
        className="w-full max-w-md bg-[#0B0612] border border-[#967b02] border-t-4 border-t-[#600296] shadow-[8px_8px_0_0_#020105] overflow-hidden flex flex-col max-h-[92vh] animate-post-entrance"
        onClick={e => e.stopPropagation()}
      >
        {/* Header Bar */}
        <div className="px-5 py-3.5 border-b border-[#967b02] flex items-center justify-between bg-[#06030A]">
          <div className="flex items-center gap-2">
            <UserIcon className="w-4 h-4 text-pink-400" />
            <span className="text-xs font-bold text-zinc-100 uppercase tracking-wider font-mono">User Profile</span>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-zinc-300 hover:text-white hover:bg-[#600296] border border-transparent hover:border-[#967b02] cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Profile Content */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Hero Banner & Avatar */}
          <div className="relative bg-gradient-to-br from-[#600296]/35 via-[#0B0612] to-[#06030A] p-4 border border-[#967b02] flex flex-col items-center text-center">
            {/* Avatar with Role Crown / Badge */}
            <div className="relative mb-3">
              <UserAvatar
                src={avatar}
                alt={displayName}
                size="xl"
              />
              {rawRole === 'admin' && (
                <span className="absolute -bottom-1 -right-1 p-1 bg-amber-500 text-zinc-950 border border-[#967b02] shadow-md z-20">
                  <Crown className="w-3.5 h-3.5" />
                </span>
              )}
              {rawRole === 'staff' && (
                <span className="absolute -bottom-1 -right-1 p-1 bg-[#600296] text-white border border-[#967b02] shadow-md z-20">
                  <Shield className="w-3.5 h-3.5" />
                </span>
              )}
              {rawRole === 'robeatsdev' && (
                <span className="absolute -bottom-1 -right-1 p-1 bg-[#600296] text-pink-200 border border-[#967b02] shadow-md z-20">
                  <Zap className="w-3.5 h-3.5" />
                </span>
              )}
            </div>

            {/* Display Name & Username */}
            <h3 className="text-lg font-black text-white leading-tight font-display">{displayName}</h3>
            <p className="text-xs text-pink-300 font-mono mt-0.5">@{username}</p>

            {/* Role & Rank Badges */}
            <div className="flex items-center gap-1.5 mt-2 flex-wrap justify-center">
              <span className={`text-[10px] uppercase font-bold tracking-wider px-2.5 py-0.5 border ${roleColorClass}`}>
                {roleName}
              </span>

              {rankObj && (
                <span
                  className="text-[10px] font-bold px-2 py-0.5 border border-[#967b02] bg-[#06030A] flex items-center gap-1"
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

          {/* Upcoming Profile Info Notice */}
          <div className="p-4 bg-[#06030A] border border-[#967b02] text-center">
            <p className="text-xs text-zinc-300 leading-relaxed">
              User profile informations will be added soon! Working on this :)
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#967b02] bg-[#06030A] flex items-center justify-between">
          {isSelf && onEditOwnProfile && (
            <button
              onClick={() => {
                onClose();
                onEditOwnProfile();
              }}
              className="text-xs text-pink-300 hover:text-pink-200 font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit My Profile</span>
            </button>
          )}

          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-[#0B0612] hover:bg-[#600296] border border-[#967b02] text-white font-semibold text-xs cursor-pointer transition-colors ml-auto"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
