import React, { useState, useEffect } from 'react';
import { X, Shield, User as UserIcon, Image, Check, AlertCircle, Sparkles } from 'lucide-react';
import { User, UserRole, UserPermissions } from '../types';

interface AdminEditUserModalProps {
  user: User | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (updatedData: {
    displayName?: string;
    avatar?: string;
    role?: UserRole;
    permissions?: UserPermissions;
  }) => Promise<{ success: boolean; error?: string }>;
}

const PRESET_AVATARS = [
  { label: 'Admin Crest', url: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80' },
  { label: 'Neon Cyber', url: 'https://images.unsplash.com/photo-1566492031773-4f4e44671857?w=150&auto=format&fit=crop&q=80' },
  { label: 'Rhythm Staff', url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80' },
  { label: 'Synth Gamer', url: 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=150&auto=format&fit=crop&q=80' },
];

export const AdminEditUserModal: React.FC<AdminEditUserModalProps> = ({
  user,
  isOpen,
  onClose,
  onSave,
}) => {
  const [displayName, setDisplayName] = useState('');
  const [avatar, setAvatar] = useState('');
  const [role, setRole] = useState<UserRole>('player');
  const [showPermissions, setShowPermissions] = useState(false);
  const [permissions, setPermissions] = useState<UserPermissions>({
    canPublishNews: false,
    canManageUsers: false,
    canChangePasswords: false,
    canEditProfiles: false,
    canManageRoles: false,
    canDeleteContent: false,
    canAccessAdminPanel: false,
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setDisplayName(user.displayName || user.username || '');
      setAvatar(user.avatar || '');
      setRole(user.role || 'player');
      setError(null);
      setPermissions({
        canPublishNews: user.permissions?.canPublishNews || false,
        canManageUsers: user.permissions?.canManageUsers || false,
        canChangePasswords: user.permissions?.canChangePasswords || false,
        canEditProfiles: user.permissions?.canEditProfiles || false,
        canManageRoles: user.permissions?.canManageRoles || false,
        canDeleteContent: user.permissions?.canDeleteContent || false,
        canAccessAdminPanel: user.permissions?.canAccessAdminPanel || false,
        canEditAllNews: user.permissions?.canEditAllNews || false,
        canManageSongs: user.permissions?.canManageSongs || false,
        canManageWebhooks: user.permissions?.canManageWebhooks || false,
        canManageRanks: user.permissions?.canManageRanks || false,
      });
    }
  }, [user, isOpen]);

  if (!isOpen || !user) return null;

  // Change role handler with auto-preset permissions:
  // Admin: Fully permissions
  // Staff: Can post posts
  // Player: Standard access
  const handleRoleChange = (newRole: UserRole) => {
    setRole(newRole);
    if (newRole === 'admin') {
      setPermissions({
        canPublishNews: true,
        canManageUsers: true,
        canChangePasswords: true,
        canEditProfiles: true,
        canManageRoles: true,
        canDeleteContent: true,
        canAccessAdminPanel: true,
        canEditAllNews: true,
        canManageSongs: true,
        canManageWebhooks: true,
        canManageRanks: true,
      });
    } else if (newRole === 'staff') {
      setPermissions({
        canPublishNews: true, // Staff can post posts
        canManageUsers: false,
        canChangePasswords: false,
        canEditProfiles: false,
        canManageRoles: false,
        canDeleteContent: false,
        canAccessAdminPanel: false,
        canEditAllNews: false,
        canManageSongs: false,
        canManageWebhooks: false,
        canManageRanks: false,
      });
    } else {
      setPermissions({
        canPublishNews: false,
        canManageUsers: false,
        canChangePasswords: false,
        canEditProfiles: false,
        canManageRoles: false,
        canDeleteContent: false,
        canAccessAdminPanel: false,
        canEditAllNews: false,
        canManageSongs: false,
        canManageWebhooks: false,
        canManageRanks: false,
      });
    }
  };

  const handleTogglePermission = (key: keyof UserPermissions) => {
    setPermissions(prev => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    setIsSubmitting(true);
    try {
      const payload: any = {
        displayName: displayName.trim(),
        avatar: avatar.trim(),
        role,
        permissions,
      };

      const res = await onSave(payload);
      if (!res.success) {
        setError(res.error || 'Failed to update user');
      } else {
        onClose();
      }
    } catch (err: any) {
      setError(err.message || 'Error occurred while saving');
    } finally {
      setIsSubmitting(false);
    }
  };

  const isMeelo = user.username.toLowerCase() === 'meelo';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 dark:bg-black/75 backdrop-blur-xs animate-fadeIn">
      <div
        className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/90">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-full bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800/60 text-blue-600 dark:text-blue-400">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                Manage User: @{user.username}
                {isMeelo && (
                  <span className="text-[10px] uppercase font-bold tracking-wider px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-700/60">
                    Lead Admin
                  </span>
                )}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Update role, permissions, avatar, and display name</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 flex items-center gap-2.5 text-xs text-rose-700 dark:text-rose-300">
              <AlertCircle className="w-4 h-4 text-rose-500 dark:text-rose-400 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* User Preview & Avatar Section */}
          <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/80 flex items-center gap-4">
            <div className="relative group shrink-0">
              {avatar ? (
                <img
                  src={avatar}
                  alt={displayName || user.username}
                  className="w-16 h-16 rounded-full object-cover border-2 border-slate-200 dark:border-slate-700 shadow-xs"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80';
                  }}
                />
              ) : (
                <div className="w-16 h-16 rounded-full bg-blue-600 text-white font-bold text-xl flex items-center justify-center border-2 border-blue-200 dark:border-blue-700 uppercase">
                  {user.username[0]}
                </div>
              )}
            </div>

            <div className="flex-1 min-w-0">
              <div className="text-xs text-slate-400 dark:text-slate-500 font-mono">User ID: {user.id}</div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {displayName || user.username}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 truncate font-mono">{user.email || 'No email registered'}</div>
            </div>
          </div>

          {/* 1. Nickname / Display Name */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5 flex items-center gap-1.5">
              <UserIcon className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              Change Nickname / Display Name
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. DJ Spark, Rhythm Master"
              className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition"
            />
          </div>

          {/* 2. Avatar URL & Presets */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5 flex items-center gap-1.5">
              <Image className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              Change Avatar URL
            </label>
            <input
              type="url"
              value={avatar}
              onChange={(e) => setAvatar(e.target.value)}
              placeholder="https://example.com/avatar.jpg"
              className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition"
            />
            {/* Quick presets */}
            <div className="flex items-center flex-wrap gap-2 mt-2">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-amber-500" /> Presets:
              </span>
              {PRESET_AVATARS.map((p) => (
                <button
                  type="button"
                  key={p.label}
                  onClick={() => setAvatar(p.url)}
                  className="px-2.5 py-1 rounded-full text-[10px] font-medium bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/60 border border-slate-200 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-700 text-slate-700 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-300 transition cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
              {avatar && (
                <button
                  type="button"
                  onClick={() => setAvatar('')}
                  className="px-2.5 py-1 rounded-full text-[10px] font-medium bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition ml-auto cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* 3. Role Selection */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2 flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              Change Role
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {/* Admin Option */}
              <button
                type="button"
                onClick={() => handleRoleChange('admin')}
                className={`p-3 rounded-2xl border text-left transition flex flex-col justify-between cursor-pointer ${
                  role === 'admin'
                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-400 dark:border-amber-600 text-slate-900 dark:text-white shadow-xs ring-2 ring-amber-400/20'
                    : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-white dark:hover:bg-slate-800'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">Admin</span>
                    {role === 'admin' && <Check className="w-4 h-4 text-amber-600 dark:text-amber-400" />}
                  </div>
                  <p className="text-[11px] mt-1 text-slate-600 dark:text-slate-400 font-sans">
                    <strong className="text-slate-800 dark:text-slate-200">Fully permissions</strong>: users, passwords, news, webhooks, ranks, & settings.
                  </p>
                </div>
              </button>

              {/* Staff Option */}
              <button
                type="button"
                onClick={() => handleRoleChange('staff')}
                className={`p-3 rounded-2xl border text-left transition flex flex-col justify-between cursor-pointer ${
                  role === 'staff'
                    ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-400 dark:border-blue-600 text-slate-900 dark:text-white shadow-xs ring-2 ring-blue-400/20'
                    : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-white dark:hover:bg-slate-800'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">Staff</span>
                    {role === 'staff' && <Check className="w-4 h-4 text-blue-600 dark:text-blue-400" />}
                  </div>
                  <p className="text-[11px] mt-1 text-slate-600 dark:text-slate-400 font-sans">
                    <strong className="text-slate-800 dark:text-slate-200">Can post posts</strong>: publish articles, updates, and missions across all news categories.
                  </p>
                </div>
              </button>

              {/* Player Option */}
              <button
                type="button"
                onClick={() => handleRoleChange('player')}
                className={`p-3 rounded-2xl border text-left transition flex flex-col justify-between cursor-pointer ${
                  role === 'player'
                    ? 'bg-slate-900 dark:bg-slate-700 border-slate-900 dark:border-slate-500 text-white shadow-xs'
                    : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-white dark:hover:bg-slate-800'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className={`text-xs font-bold uppercase tracking-wider ${role === 'player' ? 'text-white' : 'text-slate-800 dark:text-slate-200'}`}>Player</span>
                    {role === 'player' && <Check className="w-4 h-4 text-white" />}
                  </div>
                  <p className={`text-[11px] mt-1 font-sans ${role === 'player' ? 'text-slate-200' : 'text-slate-600 dark:text-slate-400'}`}>
                    Standard player access: browse news, comment on posts, and view songs list.
                  </p>
                </div>
              </button>
            </div>
          </div>

          {/* Detailed Permissions Toggler */}
          <div className="border border-slate-200 dark:border-slate-700/80 rounded-2xl overflow-hidden bg-slate-50/70 dark:bg-slate-800/40">
            <button
              type="button"
              onClick={() => setShowPermissions(!showPermissions)}
              className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                Detailed Role Permissions ({Object.values(permissions).filter(Boolean).length} enabled)
              </span>
              <span className="text-[11px] text-blue-600 dark:text-blue-400 font-mono font-semibold">
                {showPermissions ? 'Hide' : 'Configure'}
              </span>
            </button>

            {showPermissions && (
              <div className="p-4 border-t border-slate-200 dark:border-slate-700/80 space-y-2.5 bg-white dark:bg-slate-900">
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mb-2">
                  Toggle fine-grained system capabilities for this user account:
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition border border-slate-200 dark:border-slate-700">
                    <input
                      type="checkbox"
                      checked={Boolean(permissions.canPublishNews)}
                      onChange={() => handleTogglePermission('canPublishNews')}
                      className="rounded border-slate-300 dark:border-slate-600 accent-blue-600 focus:ring-0"
                    />
                    <div className="text-[11px]">
                      <span className="font-semibold text-slate-900 dark:text-white">Can Publish News</span>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">Post daily missions & articles</p>
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition border border-slate-200 dark:border-slate-700">
                    <input
                      type="checkbox"
                      checked={Boolean(permissions.canManageUsers)}
                      onChange={() => handleTogglePermission('canManageUsers')}
                      className="rounded border-slate-300 dark:border-slate-600 accent-blue-600 focus:ring-0"
                    />
                    <div className="text-[11px]">
                      <span className="font-semibold text-slate-900 dark:text-white">Can Manage Users</span>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">View and edit registered accounts</p>
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition border border-slate-200 dark:border-slate-700">
                    <input
                      type="checkbox"
                      checked={Boolean(permissions.canManageRoles)}
                      onChange={() => handleTogglePermission('canManageRoles')}
                      className="rounded border-slate-300 dark:border-slate-600 accent-blue-600 focus:ring-0"
                    />
                    <div className="text-[11px]">
                      <span className="font-semibold text-slate-900 dark:text-white">Can Manage Roles</span>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">Promote to Admin or Staff</p>
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition border border-slate-200 dark:border-slate-700">
                    <input
                      type="checkbox"
                      checked={Boolean(permissions.canEditProfiles)}
                      onChange={() => handleTogglePermission('canEditProfiles')}
                      className="rounded border-slate-300 dark:border-slate-600 accent-blue-600 focus:ring-0"
                    />
                    <div className="text-[11px]">
                      <span className="font-semibold text-slate-900 dark:text-white">Can Edit Profiles</span>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">Change nicknames & avatars</p>
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition border border-slate-200 dark:border-slate-700">
                    <input
                      type="checkbox"
                      checked={Boolean(permissions.canDeleteContent)}
                      onChange={() => handleTogglePermission('canDeleteContent')}
                      className="rounded border-slate-300 dark:border-slate-600 accent-blue-600 focus:ring-0"
                    />
                    <div className="text-[11px]">
                      <span className="font-semibold text-slate-900 dark:text-white">Can Delete Content</span>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">Remove posts & user comments</p>
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition border border-slate-200 dark:border-slate-700 sm:col-span-2">
                    <input
                      type="checkbox"
                      checked={Boolean(permissions.canAccessAdminPanel)}
                      onChange={() => handleTogglePermission('canAccessAdminPanel')}
                      className="rounded border-slate-300 dark:border-slate-600 accent-blue-600 focus:ring-0"
                    />
                    <div className="text-[11px]">
                      <span className="font-semibold text-slate-900 dark:text-white">Can Access Admin Panel</span>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">Open Admin Panel dialog with Discord Webhooks and Ranks settings</p>
                    </div>
                  </label>
                </div>
              </div>
            )}
          </div>

          {/* Footer Controls */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 rounded-full bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-2 shadow-sm transition disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <div className="w-3.5 h-3.5 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                  Saving Changes...
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  Save User Details
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
