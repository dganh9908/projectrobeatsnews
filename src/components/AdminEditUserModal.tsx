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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#020105]/85 backdrop-blur-sm animate-fadeIn">
      <div 
        className="w-full max-w-xl bg-[#0B0612] border border-[#967b02] border-t-4 border-t-[#600296] shadow-[8px_8px_0_0_#020105] overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#967b02] bg-[#06030A]">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-[#600296] border border-[#967b02] text-white">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                Manage User: @{user.username}
                {isMeelo && (
                  <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 bg-amber-500/20 text-amber-200 border border-[#967b02]">
                    Lead Admin
                  </span>
                )}
              </h2>
              <p className="text-xs text-zinc-300">Update role, permissions, avatar, and display name</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-zinc-300 hover:text-white hover:bg-[#600296] border border-transparent hover:border-[#967b02] transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {error && (
            <div className="p-3 bg-red-950/60 border border-[#967b02] flex items-center gap-2.5 text-xs text-red-200">
              <AlertCircle className="w-4 h-4 text-red-300 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* User Preview & Avatar Section */}
          <div className="bg-[#06030A] p-4 border border-[#967b02] flex items-center gap-4">
            <div className="relative group shrink-0">
              {avatar ? (
                <img
                  src={avatar}
                  alt={displayName || user.username}
                  className="w-16 h-16 object-cover border-2 border-[#967b02] shadow-md"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80';
                  }}
                />
              ) : (
                <div className="w-16 h-16 bg-[#600296] text-white font-bold text-xl flex items-center justify-center border-2 border-[#967b02] uppercase">
                  {user.username[0]}
                </div>
              )}
            </div>

            <div className="flex-1 min-w-0">
              <div className="text-xs text-zinc-400 font-mono">User ID: {user.id}</div>
              <div className="text-sm font-semibold text-white truncate">
                {displayName || user.username}
              </div>
              <div className="text-xs text-zinc-300 truncate font-mono">{user.email || 'No email registered'}</div>
            </div>
          </div>

          {/* 1. Nickname / Display Name */}
          <div>
            <label className="block text-xs font-semibold text-zinc-200 mb-1.5 flex items-center gap-1.5">
              <UserIcon className="w-3.5 h-3.5 text-pink-400" />
              Change Nickname / Display Name
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. DJ Spark, Rhythm Master"
              className="w-full bg-[#06030A] border border-[#967b02] px-3.5 py-2.5 text-xs text-white placeholder-zinc-400 focus:outline-none focus:border-pink-400 transition"
            />
          </div>

          {/* 2. Avatar URL & Presets */}
          <div>
            <label className="block text-xs font-semibold text-zinc-200 mb-1.5 flex items-center gap-1.5">
              <Image className="w-3.5 h-3.5 text-pink-400" />
              Change Avatar URL
            </label>
            <input
              type="url"
              value={avatar}
              onChange={(e) => setAvatar(e.target.value)}
              placeholder="https://example.com/avatar.jpg"
              className="w-full bg-[#06030A] border border-[#967b02] px-3.5 py-2.5 text-xs text-white placeholder-zinc-400 focus:outline-none focus:border-pink-400 transition"
            />
            {/* Quick presets */}
            <div className="flex items-center flex-wrap gap-2 mt-2">
              <span className="text-[11px] text-zinc-400 flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-amber-300" /> Presets:
              </span>
              {PRESET_AVATARS.map((p) => (
                <button
                  type="button"
                  key={p.label}
                  onClick={() => setAvatar(p.url)}
                  className="px-2 py-0.5 text-[10px] bg-[#06030A] hover:bg-[#600296] border border-[#967b02] text-zinc-200 hover:text-white transition cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
              {avatar && (
                <button
                  type="button"
                  onClick={() => setAvatar('')}
                  className="px-2 py-0.5 text-[10px] bg-red-950/60 border border-[#967b02] text-red-200 hover:bg-red-900/60 transition ml-auto cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* 3. Role Selection */}
          <div>
            <label className="block text-xs font-semibold text-zinc-200 mb-2 flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-pink-400" />
              Change Role
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {/* Admin Option */}
              <button
                type="button"
                onClick={() => handleRoleChange('admin')}
                className={`p-3 border text-left transition flex flex-col justify-between cursor-pointer ${
                  role === 'admin'
                    ? 'bg-[#600296] border-[#967b02] text-white shadow-[3px_3px_0_0_#020105]'
                    : 'bg-[#06030A] border-[#967b02]/60 text-zinc-300 hover:border-[#967b02] hover:bg-[#140920]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-300">Admin</span>
                    {role === 'admin' && <Check className="w-4 h-4 text-amber-300" />}
                  </div>
                  <p className="text-[11px] mt-1 text-zinc-200 font-sans">
                    <strong>Fully permissions</strong>: users, passwords, news, webhooks, ranks, & settings.
                  </p>
                </div>
              </button>

              {/* Staff Option */}
              <button
                type="button"
                onClick={() => handleRoleChange('staff')}
                className={`p-3 border text-left transition flex flex-col justify-between cursor-pointer ${
                  role === 'staff'
                    ? 'bg-[#600296] border-[#967b02] text-white shadow-[3px_3px_0_0_#020105]'
                    : 'bg-[#06030A] border-[#967b02]/60 text-zinc-300 hover:border-[#967b02] hover:bg-[#140920]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-pink-300">Staff</span>
                    {role === 'staff' && <Check className="w-4 h-4 text-pink-300" />}
                  </div>
                  <p className="text-[11px] mt-1 text-zinc-200 font-sans">
                    <strong>Can post posts</strong>: publish articles, updates, and missions across all news categories.
                  </p>
                </div>
              </button>

              {/* Player Option */}
              <button
                type="button"
                onClick={() => handleRoleChange('player')}
                className={`p-3 border text-left transition flex flex-col justify-between cursor-pointer ${
                  role === 'player'
                    ? 'bg-[#600296] border-[#967b02] text-white shadow-[3px_3px_0_0_#020105]'
                    : 'bg-[#06030A] border-[#967b02]/60 text-zinc-300 hover:border-[#967b02] hover:bg-[#140920]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-zinc-100">Player</span>
                    {role === 'player' && <Check className="w-4 h-4 text-white" />}
                  </div>
                  <p className="text-[11px] mt-1 text-zinc-300 font-sans">
                    Standard player access: browse news, comment on posts, and view songs list.
                  </p>
                </div>
              </button>
            </div>
          </div>

          {/* Detailed Permissions Toggler */}
          <div className="border border-[#967b02] overflow-hidden bg-[#06030A]">
            <button
              type="button"
              onClick={() => setShowPermissions(!showPermissions)}
              className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-semibold text-zinc-200 hover:bg-[#140920] transition cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-pink-400" />
                Detailed Role Permissions ({Object.values(permissions).filter(Boolean).length} enabled)
              </span>
              <span className="text-[11px] text-pink-300 font-mono">
                {showPermissions ? 'Hide' : 'Configure'}
              </span>
            </button>

            {showPermissions && (
              <div className="p-4 border-t border-[#967b02] space-y-2.5 bg-[#06030A]">
                <div className="text-[11px] text-zinc-300 mb-2">
                  Toggle fine-grained system capabilities for this user account:
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className="flex items-center gap-2.5 p-2 bg-[#0B0612] hover:bg-[#140920] cursor-pointer transition border border-[#967b02]/60">
                    <input
                      type="checkbox"
                      checked={Boolean(permissions.canPublishNews)}
                      onChange={() => handleTogglePermission('canPublishNews')}
                      className="bg-[#06030A] border-[#967b02] accent-[#600296] focus:ring-0"
                    />
                    <div className="text-[11px]">
                      <span className="font-semibold text-white">Can Publish News</span>
                      <p className="text-[10px] text-zinc-300">Post daily missions & articles</p>
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-2 bg-[#0B0612] hover:bg-[#140920] cursor-pointer transition border border-[#967b02]/60">
                    <input
                      type="checkbox"
                      checked={Boolean(permissions.canManageUsers)}
                      onChange={() => handleTogglePermission('canManageUsers')}
                      className="bg-[#06030A] border-[#967b02] accent-[#600296] focus:ring-0"
                    />
                    <div className="text-[11px]">
                      <span className="font-semibold text-white">Can Manage Users</span>
                      <p className="text-[10px] text-zinc-300">View and edit registered accounts</p>
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-2 bg-[#0B0612] hover:bg-[#140920] cursor-pointer transition border border-[#967b02]/60">
                    <input
                      type="checkbox"
                      checked={Boolean(permissions.canManageRoles)}
                      onChange={() => handleTogglePermission('canManageRoles')}
                      className="bg-[#06030A] border-[#967b02] accent-[#600296] focus:ring-0"
                    />
                    <div className="text-[11px]">
                      <span className="font-semibold text-white">Can Manage Roles</span>
                      <p className="text-[10px] text-zinc-300">Promote to Admin or Staff</p>
                    </div>
                  </label>


                  <label className="flex items-center gap-2.5 p-2 bg-[#0B0612] hover:bg-[#140920] cursor-pointer transition border border-[#967b02]/60">
                    <input
                      type="checkbox"
                      checked={Boolean(permissions.canEditProfiles)}
                      onChange={() => handleTogglePermission('canEditProfiles')}
                      className="bg-[#06030A] border-[#967b02] accent-[#600296] focus:ring-0"
                    />
                    <div className="text-[11px]">
                      <span className="font-semibold text-white">Can Edit Profiles</span>
                      <p className="text-[10px] text-zinc-300">Change nicknames & avatars</p>
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-2 bg-[#0B0612] hover:bg-[#140920] cursor-pointer transition border border-[#967b02]/60">
                    <input
                      type="checkbox"
                      checked={Boolean(permissions.canDeleteContent)}
                      onChange={() => handleTogglePermission('canDeleteContent')}
                      className="bg-[#06030A] border-[#967b02] accent-[#600296] focus:ring-0"
                    />
                    <div className="text-[11px]">
                      <span className="font-semibold text-white">Can Delete Content</span>
                      <p className="text-[10px] text-zinc-300">Remove posts & user comments</p>
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-2 bg-[#0B0612] hover:bg-[#140920] cursor-pointer transition border border-[#967b02]/60 sm:col-span-2">
                    <input
                      type="checkbox"
                      checked={Boolean(permissions.canAccessAdminPanel)}
                      onChange={() => handleTogglePermission('canAccessAdminPanel')}
                      className="bg-[#06030A] border-[#967b02] accent-[#600296] focus:ring-0"
                    />
                    <div className="text-[11px]">
                      <span className="font-semibold text-white">Can Access Admin Panel</span>
                      <p className="text-[10px] text-zinc-300">Open Admin Panel dialog with Discord Webhooks and Ranks settings</p>
                    </div>
                  </label>
                </div>
              </div>
            )}
          </div>


          {/* Footer Controls */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#967b02]">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 bg-[#06030A] hover:bg-[#140920] border border-[#967b02] text-zinc-200 text-xs font-semibold transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 sharp-btn-volt text-xs font-bold flex items-center gap-2 transition disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white animate-spin" />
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
