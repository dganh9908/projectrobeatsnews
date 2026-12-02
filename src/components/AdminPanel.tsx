import React, { useState, useEffect } from 'react';
import {
  Users,
  Award,
  Send,
  Layers,
  X,
  Shield,
  Trash2,
  Edit2,
  Plus,
  Save,
  CheckCircle,
  AlertCircle,
  Lock,
  RotateCcw,
  Square,
  Image as ImageIcon,
  FileText,
  ChevronDown,
  ChevronUp,
  Eye,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AdminEditUserModal } from './AdminEditUserModal';
import {
  fetchElementsList,
  updateElementsList,
  fetchDiscordWebhooks,
  updateDiscordWebhooks,
  fetchRanksList,
  updateRanksList,
} from '../services/api';
import {
  ElementConfig,
  RankConfig,
  DiscordWebhooksConfig,
  WebhookTemplateConfig,
  User,
  DEFAULT_ROBEATS_RANKS,
  RoBeatsRank,
  DifficultyFramesConfig,
  DEFAULT_DIFFICULTY_FRAMES,
} from '../types';
import { fetchDifficultyFrames, updateDifficultyFrames } from '../services/fandomService';
import { BOOTSTRAP_ADMIN_EMAILS } from '../services/firestoreService';
import { FramedSongCover } from './FramedSongCover';

const WEBHOOK_CATEGORIES = ['Daily mission', 'Weekly mission', 'New song', 'Updates'] as const;
type WebhookCatKey = (typeof WEBHOOK_CATEGORIES)[number];

const DEFAULT_WEBHOOK_TEMPLATES: Record<WebhookCatKey, Required<WebhookTemplateConfig>> = {
  'Daily mission': {
    titleTemplate: 'Header: " {title}"',
    bodyTemplate: [
      '## <:star:1295611495383695451> - Star missions',
      '{star_songs}',
      '{nomiss_star}',
      '',
      '## <:pro:1295611421866070016> - Pro missions',
      '{pro_songs}',
      '{nomiss_pro}',
      '',
      '## <:amateur:1295611203325792287> - Amateur missions',
      '{amateur_songs}',
      '{nomiss_amateur}',
      '',
      '## <:novice:1284381928044367944> - Novice missions',
      '{novice_songs}',
      '',
      '## <:beginner:1284381903578861578> ',
      ' - Beginner missions',
      '{beginner_songs}',
    ].join('\n'),
    footerTemplate: 'Poster: "{author}" | Post date: "{date}"',
  },
  'Weekly mission': {
    titleTemplate: '🎶 {title}',
    bodyTemplate: '{content}\n\n{songs}',
    footerTemplate: 'RoBeats News Network • Posted by {author}',
  },
  'New song': {
    titleTemplate: '🎶 {title}',
    bodyTemplate: '{content}\n\n{songs}',
    footerTemplate: 'RoBeats News Network • Posted by {author}',
  },
  Updates: {
    titleTemplate: '🎶 {title}',
    bodyTemplate: '{content}',
    footerTemplate: 'RoBeats News Network • Posted by {author}',
  },
};

const WEBHOOK_TEMPLATE_VARIABLES: Record<WebhookCatKey, string[]> = {
  'Daily mission': [
    '{title}',
    '{author}',
    '{date}',
    '{category}',
    '{star_songs}',
    '{nomiss_star}',
    '{pro_songs}',
    '{nomiss_pro}',
    '{amateur_songs}',
    '{nomiss_amateur}',
    '{novice_songs}',
    '{beginner_songs}',
    '{nomiss_song}',
  ],
  'Weekly mission': ['{title}', '{author}', '{date}', '{category}', '{content}', '{songs}'],
  'New song': ['{title}', '{author}', '{date}', '{category}', '{content}', '{songs}'],
  Updates: ['{title}', '{author}', '{date}', '{category}', '{content}'],
};

function renderWebhookTemplatePreview(cat: WebhookCatKey, tpl: WebhookTemplateConfig, authorName: string) {
  const defaults = DEFAULT_WEBHOOK_TEMPLATES[cat];
  const sampleDate = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  const sampleTitle =
    cat === 'Daily mission'
      ? 'Today daily missions'
      : cat === 'Weekly mission'
      ? 'Weekly missions'
      : cat === 'New song'
      ? 'New Song Release'
      : 'RoBeats Game Update';

  const replaceVars = (input: string) =>
    input
      .replace(/\{title\}/g, sampleTitle)
      .replace(/\{author\}/g, authorName)
      .replace(/\{poster\}/g, authorName)
      .replace(/\{date\}/g, sampleDate)
      .replace(/\{category\}/g, cat)
      .replace(/\{content\}/g, `Sample ${cat} announcement content...`)
      .replace(/\{star_songs\}/g, '- `28` <:Beat:1176283551113687051> GHOUL (Hard)')
      .replace(/\{nomiss_star\}/g, '- `27` <:Beat:1176283551113687051> Star No Miss Song (Hard) <:star:1310519474058956861>')
      .replace(/\{pro_songs\}/g, '- `22` <:Rush:1176283545673666620> Track Name (Hard)')
      .replace(/\{nomiss_pro\}/g, '- `21` <:Rush:1176283545673666620> Pro No Miss Song (Hard) <:star:1310519474058956861>')
      .replace(/\{amateur_songs\}/g, '- `16` <:Flow:1176283549331116133> Track Name (Normal)')
      .replace(/\{nomiss_amateur\}/g, '- `15` <:Flow:1176283549331116133> Amateur No Miss Song (Normal) <:star:1310519474058956861>')
      .replace(/\{novice_songs\}/g, '- `10` <:Chill:1176283540476924004> Track Name (Normal)')
      .replace(/\{beginner_songs\}/g, '- `4` <:Vibe:1176283542343397407> Track Name (Easy)')
      .replace(/\{nomiss_song\}/g, '- `28` <:Beat:1176283551113687051> GHOUL (Hard) <:star:1310519474058956861>')
      .replace(/\{songs\}/g, '1. <:Beat:1176283551113687051> **GHOUL** by Camellia [**H 28**]');

  return {
    title: replaceVars(tpl.titleTemplate?.trim() ? tpl.titleTemplate : defaults.titleTemplate),
    body: replaceVars(tpl.bodyTemplate?.trim() ? tpl.bodyTemplate : defaults.bodyTemplate),
    footer: replaceVars(tpl.footerTemplate?.trim() ? tpl.footerTemplate : defaults.footerTemplate),
  };
}

export const AdminPanel: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  onDataChanged?: () => void;
  onOpenAccount?: (tab?: 'login' | 'profile') => void;
}> = ({ isOpen, onClose, onDataChanged }) => {
  const { 
    user: currentUser,
    adminGetUsers,
    adminUpdateUser,
    adminDeleteUser,
  } = useAuth();
  const [activeTab, setActiveTab] = useState<'users' | 'webhooks' | 'ranks' | 'elements' | 'frames'>('users');

  // Users state
  const [userList, setUserList] = useState<User[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [selectedUserForEdit, setSelectedUserForEdit] = useState<User | null>(null);
  const [isEditUserModalOpen, setIsEditUserModalOpen] = useState(false);
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);

  // Webhooks state
  const [webhooks, setWebhooks] = useState<DiscordWebhooksConfig>({
    'Daily mission': '',
    'Weekly mission': '',
    'New song': '',
    'Updates': '',
  });
  const [expandedWebhookTemplates, setExpandedWebhookTemplates] = useState<Record<string, boolean>>({
    'Daily mission': true,
  });
  const [previewWebhookCategory, setPreviewWebhookCategory] = useState<Record<string, boolean>>({});

  // Ranks state
  const [ranks, setRanks] = useState<RankConfig[]>([]);

  // Elements state
  const [elements, setElements] = useState<ElementConfig[]>([]);

  // Difficulty Cover Art Frames state
  const [frames, setFrames] = useState<DifficultyFramesConfig>(DEFAULT_DIFFICULTY_FRAMES);

  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadAllSettings();
    }
  }, [isOpen]);

  const loadAllSettings = async () => {
    try {
      const [elList, rankList, hookConfig, framesConfig] = await Promise.all([
        fetchElementsList().catch(() => []),
        fetchRanksList().catch(() => []),
        fetchDiscordWebhooks().catch(() => ({})),
        fetchDifficultyFrames().catch(() => DEFAULT_DIFFICULTY_FRAMES),
      ]);
      setElements(elList);
      setRanks(rankList);
      setWebhooks(hookConfig);
      setFrames(framesConfig);

      loadUsers();
    } catch (err) {
      console.error('Error loading admin settings:', err);
    }
  };

  const loadUsers = async () => {
    setUsersLoading(true);
    try {
      const data = await adminGetUsers();
      if (Array.isArray(data)) {
        setUserList(data);
      }
    } catch (err) {
      console.error('Error fetching users:', err);
    } finally {
      setUsersLoading(false);
    }
  };

  const handleOpenEditUser = (user: User) => {
    setSelectedUserForEdit(user);
    setIsEditUserModalOpen(true);
  };

  const handleSaveEditedUser = async (updatedData: any) => {
    if (!selectedUserForEdit) return { success: false, error: 'No user selected' };
    const res = await adminUpdateUser(selectedUserForEdit.id, updatedData);
    if (res.success) {
      showBanner(`User @${selectedUserForEdit.username} updated successfully!`);
      loadUsers();
      if (onDataChanged) onDataChanged();
    }
    return res;
  };

  const handleDeleteUser = async (userId: string, username: string, email?: string) => {
    const isProtectedBootstrap =
      username.toLowerCase() === 'meelo' ||
      (email ? BOOTSTRAP_ADMIN_EMAILS.includes(email.toLowerCase()) : false) ||
      BOOTSTRAP_ADMIN_EMAILS.some((e) => e.split('@')[0].toLowerCase() === username.toLowerCase());
    if (isProtectedBootstrap) {
      alert('Primary administrator accounts cannot be deleted.');
      return;
    }
    if (currentUser?.id === userId) {
      alert('You cannot delete your own active administrator account.');
      return;
    }
    if (!confirm(`Are you sure you want to delete the user account @${username}?`)) {
      return;
    }

    setDeletingUserId(userId);
    try {
      const res = await adminDeleteUser(userId);
      if (res.success) {
        showBanner(`Account @${username} deleted.`);
        loadUsers();
        if (onDataChanged) onDataChanged();
      } else {
        alert(res.error || 'Failed to delete user');
      }
    } catch (err: any) {
      alert(err.message || 'Error deleting user');
    } finally {
      setDeletingUserId(null);
    }
  };

  const handleSaveWebhooks = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateDiscordWebhooks(webhooks);
      showBanner('Discord Webhook configurations updated successfully!');
    } catch (err: any) {
      alert(err.message || 'Failed to update webhooks');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRanks = async () => {
    setSaving(true);
    try {
      await updateRanksList(ranks);
      showBanner('Player ranks updated successfully!');
      if (onDataChanged) onDataChanged();
    } catch (err: any) {
      alert(err.message || 'Failed to update ranks');
    } finally {
      setSaving(false);
    }
  };

  const handleResetRanks = () => {
    if (confirm('Reset player ranks to the 5 official RoBeats tiers (Star, Pro, Amateur, Novice, Beginner)?')) {
      setRanks([...DEFAULT_ROBEATS_RANKS]);
    }
  };

  const handleAddRank = () => {
    const existingNames = new Set(ranks.map(r => r.name.toLowerCase()));
    const missing = DEFAULT_ROBEATS_RANKS.find(r => !existingNames.has(r.name.toLowerCase()));
    if (missing) {
      setRanks([...ranks, { ...missing }]);
    } else {
      const newId = `rank_${Date.now()}`;
      setRanks([
        ...ranks,
        {
          id: newId,
          name: 'Beginner' as RoBeatsRank,
          iconUrl: 'https://raw.githubusercontent.com/feathericons/feather/master/icons/disc.svg',
          color: '#64748B',
          description: 'Custom RoBeats rhythm rank tier',
        },
      ]);
    }
  };

  const handleDeleteRank = (idx: number) => {
    if (ranks.length <= 1) {
      alert('You must keep at least one rank tier.');
      return;
    }
    const copy = [...ranks];
    copy.splice(idx, 1);
    setRanks(copy);
  };

  const handleSaveElements = async () => {
    setSaving(true);
    try {
      await updateElementsList(elements);
      showBanner('Elements and icons updated successfully!');
      if (onDataChanged) onDataChanged();
    } catch (err: any) {
      alert(err.message || 'Failed to update elements');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveFrames = async () => {
    setSaving(true);
    try {
      const updated = await updateDifficultyFrames(frames);
      setFrames(updated);
      showBanner('Difficulty cover art frames updated successfully!');
      if (onDataChanged) onDataChanged();
    } catch (err: any) {
      alert(err.message || 'Failed to update difficulty frames');
    } finally {
      setSaving(false);
    }
  };

  const handleResetFrames = () => {
    if (!window.confirm('Clear all difficulty frames? (No default frames for Easy, Normal, or Hard)')) return;
    setFrames(DEFAULT_DIFFICULTY_FRAMES);
  };

  const showBanner = (msg: string) => {
    setSavedBanner(msg);
    setTimeout(() => setSavedBanner(null), 3000);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 animate-fadeIn">
      <div className="bg-[#0E131F] border border-zinc-800 rounded-2xl w-full max-w-5xl h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Panel Header */}
        <div className="p-4 px-6 border-b border-zinc-800 flex items-center justify-between bg-zinc-950/60">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-orange-500/10 border border-orange-500/30 text-orange-400">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-zinc-100">RoBeats Newsroom Administration</h1>
              <p className="text-xs text-zinc-400">Database bindings, edge APIs, permissions, and webhook automations</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-zinc-100 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-zinc-800/80 bg-zinc-900/40 px-6 overflow-x-auto gap-2 py-2">
          <button
            onClick={() => setActiveTab('users')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition shrink-0 ${
              activeTab === 'users'
                ? 'bg-cyan-500 text-black shadow-md'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50'
            }`}
          >
            <Users className="w-4 h-4" />
            Users & Roles
          </button>

          <button
            onClick={() => setActiveTab('webhooks')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition shrink-0 ${
              activeTab === 'webhooks'
                ? 'bg-indigo-500 text-white shadow-md'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50'
            }`}
          >
            <Send className="w-4 h-4" />
            Discord Webhooks
          </button>

          <button
            onClick={() => setActiveTab('ranks')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition shrink-0 ${
              activeTab === 'ranks'
                ? 'bg-amber-500 text-white shadow-md'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50'
            }`}
          >
            <Award className="w-4 h-4" />
            RoBeats Ranks
          </button>

          <button
            onClick={() => setActiveTab('elements')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition shrink-0 ${
              activeTab === 'elements'
                ? 'bg-purple-500 text-white shadow-md'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50'
            }`}
          >
            <Layers className="w-4 h-4" />
            Song Elements
          </button>

          <button
            onClick={() => setActiveTab('frames')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition shrink-0 ${
              activeTab === 'frames'
                ? 'bg-emerald-500 text-black shadow-md'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50'
            }`}
          >
            <Square className="w-4 h-4" />
            Difficulty Frames
          </button>
        </div>

        {/* Notification Banner */}
        {savedBanner && (
          <div className="bg-emerald-950/70 border-b border-emerald-500/30 text-emerald-200 text-xs px-6 py-2.5 flex items-center gap-2 font-mono">
            <CheckCircle className="w-4 h-4 text-emerald-400" />
            {savedBanner}
          </div>
        )}

        {/* Tab Content Body */}
        <div className="flex-1 overflow-y-auto p-6">

          {/* TAB 2: DISCORD WEBHOOKS & PUBLISHING TEMPLATES (Admin Only) */}
          {activeTab === 'webhooks' && (
            <form onSubmit={handleSaveWebhooks} className="space-y-6 max-w-4xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-zinc-900/40 p-4 rounded-xl border border-zinc-800/80">
                <div>
                  <h3 className="text-sm font-bold text-zinc-100">Discord Webhooks &amp; Publishing Templates</h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Configure Discord webhook URLs and customize the embed publishing template (title, body, footer) for each category.
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs rounded-xl shadow-md transition disabled:opacity-50 flex items-center gap-2 shrink-0 cursor-pointer self-start sm:self-auto"
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? 'Saving...' : 'Save Webhooks & Templates'}</span>
                </button>
              </div>

              {WEBHOOK_CATEGORIES.map((cat) => {
                const entry = webhooks[cat];
                const curUrl = typeof entry === 'string' ? entry : entry?.url || '';
                const curTemplate: WebhookTemplateConfig =
                  entry && typeof entry === 'object' && entry.template ? entry.template : {};
                const defaults = DEFAULT_WEBHOOK_TEMPLATES[cat];
                const hasCustomTemplate = Boolean(
                  curTemplate.titleTemplate?.trim() ||
                    curTemplate.bodyTemplate?.trim() ||
                    curTemplate.footerTemplate?.trim()
                );
                const isExpanded = Boolean(expandedWebhookTemplates[cat]);
                const isPreviewOpen = Boolean(previewWebhookCategory[cat]);

                const updateTemplateField = (field: keyof WebhookTemplateConfig, value: string) => {
                  setWebhooks((prev) => {
                    const prevEntry = prev[cat];
                    const prevUrl = typeof prevEntry === 'string' ? prevEntry : prevEntry?.url || '';
                    const prevTpl =
                      prevEntry && typeof prevEntry === 'object' && prevEntry.template ? prevEntry.template : {};
                    return {
                      ...prev,
                      [cat]: {
                        url: prevUrl,
                        template: {
                          ...prevTpl,
                          [field]: value,
                        },
                      },
                    };
                  });
                };

                const handleLoadDefaultTemplate = () => {
                  setWebhooks((prev) => {
                    const prevEntry = prev[cat];
                    const prevUrl = typeof prevEntry === 'string' ? prevEntry : prevEntry?.url || '';
                    return {
                      ...prev,
                      [cat]: {
                        url: prevUrl,
                        template: { ...defaults },
                      },
                    };
                  });
                };

                const handleResetTemplate = () => {
                  setWebhooks((prev) => {
                    const prevEntry = prev[cat];
                    const prevUrl = typeof prevEntry === 'string' ? prevEntry : prevEntry?.url || '';
                    return {
                      ...prev,
                      [cat]: {
                        url: prevUrl,
                        template: {
                          titleTemplate: '',
                          bodyTemplate: '',
                          footerTemplate: '',
                        },
                      },
                    };
                  });
                };

                const previewData = renderWebhookTemplatePreview(
                  cat,
                  curTemplate,
                  currentUser?.displayName || currentUser?.username || 'Admin'
                );

                return (
                  <div key={cat} className="p-4 rounded-xl bg-zinc-900/60 border border-zinc-800 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-zinc-200 flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-indigo-500" />
                        <span>{cat} Discord Webhook</span>
                        <span
                          className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                            hasCustomTemplate
                              ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                              : 'bg-zinc-800 text-zinc-400 border-zinc-700'
                          }`}
                        >
                          {hasCustomTemplate ? 'Custom Template' : 'Default Template'}
                        </span>
                      </label>

                      <button
                        type="button"
                        onClick={() =>
                          setExpandedWebhookTemplates((prev) => ({ ...prev, [cat]: !prev[cat] }))
                        }
                        className="px-2.5 py-1 rounded-lg bg-zinc-800/90 hover:bg-indigo-500/20 text-zinc-200 hover:text-indigo-200 border border-zinc-700 hover:border-indigo-500/40 text-[11px] font-semibold flex items-center gap-1.5 transition cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-indigo-400" />
                        <span>{isExpanded ? 'Hide Template' : 'View / Edit Template'}</span>
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    </div>

                    <input
                      type="url"
                      placeholder="https://discord.com/api/webhooks/..."
                      value={curUrl}
                      onChange={(e) => {
                        const val = e.target.value;
                        setWebhooks((prev) => ({
                          ...prev,
                          [cat]:
                            prev[cat] && typeof prev[cat] === 'object'
                              ? { ...(prev[cat] as any), url: val }
                              : val,
                        }));
                      }}
                      className="w-full px-3 py-2 bg-black/60 border border-zinc-700/80 rounded-lg text-xs text-zinc-100 font-mono focus:outline-none focus:border-indigo-500"
                    />

                    {/* Admin-Only Publishing Template Editor */}
                    {isExpanded && (
                      <div className="pt-3 mt-2 border-t border-zinc-800/90 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-indigo-300 uppercase tracking-wider flex items-center gap-1.5">
                            <FileText className="w-3.5 h-3.5" />
                            <span>Publishing Embed Template ({cat})</span>
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewWebhookCategory((prev) => ({ ...prev, [cat]: !prev[cat] }))
                              }
                              className="px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-cyan-300 border border-zinc-700 text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition"
                            >
                              <Eye className="w-3 h-3" />
                              <span>{isPreviewOpen ? 'Hide Preview' : 'Preview'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={handleLoadDefaultTemplate}
                              className="px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-700 text-[11px] font-semibold cursor-pointer transition"
                              title="Fill fields with the default template so you can customize it"
                            >
                              Load Default
                            </button>
                            {hasCustomTemplate && (
                              <button
                                type="button"
                                onClick={handleResetTemplate}
                                className="px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-rose-950/60 text-zinc-400 hover:text-rose-300 border border-zinc-700 hover:border-rose-500/40 text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition"
                                title="Clear custom template and revert to built-in default"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Reset</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Available Variables */}
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-zinc-400">
                          <span className="font-semibold text-zinc-300">Variables:</span>
                          {WEBHOOK_TEMPLATE_VARIABLES[cat].map((variable) => (
                            <button
                              key={variable}
                              type="button"
                              onClick={() => {
                                const currentBody = curTemplate.bodyTemplate ?? '';
                                const nextBody = currentBody
                                  ? `${currentBody}${currentBody.endsWith('\n') || currentBody.endsWith(' ') ? '' : ' '}${variable}`
                                  : variable;
                                updateTemplateField('bodyTemplate', nextBody);
                              }}
                              title={`Click to append ${variable} to Body Template`}
                              className="px-1.5 py-0.5 rounded bg-black/70 hover:bg-indigo-500/20 text-indigo-300 border border-zinc-700/80 hover:border-indigo-500/40 font-mono cursor-pointer transition"
                            >
                              {variable}
                            </button>
                          ))}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="text-[11px] font-semibold text-zinc-300 block mb-1">
                              Embed Title Template
                            </label>
                            <input
                              type="text"
                              value={curTemplate.titleTemplate || ''}
                              onChange={(e) => updateTemplateField('titleTemplate', e.target.value)}
                              placeholder={defaults.titleTemplate}
                              className="w-full px-3 py-2 bg-black/60 border border-zinc-700/80 rounded-lg text-xs text-zinc-100 font-mono focus:outline-none focus:border-indigo-500"
                            />
                          </div>

                          <div>
                            <label className="text-[11px] font-semibold text-zinc-300 block mb-1">
                              Embed Footer Template
                            </label>
                            <input
                              type="text"
                              value={curTemplate.footerTemplate || ''}
                              onChange={(e) => updateTemplateField('footerTemplate', e.target.value)}
                              placeholder={defaults.footerTemplate}
                              className="w-full px-3 py-2 bg-black/60 border border-zinc-700/80 rounded-lg text-xs text-zinc-100 font-mono focus:outline-none focus:border-indigo-500"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="text-[11px] font-semibold text-zinc-300 block mb-1">
                            Embed Body Template (leave empty to use default)
                          </label>
                          <textarea
                            rows={cat === 'Daily mission' ? 10 : 5}
                            value={curTemplate.bodyTemplate || ''}
                            onChange={(e) => updateTemplateField('bodyTemplate', e.target.value)}
                            placeholder={defaults.bodyTemplate}
                            className="w-full px-3 py-2 bg-black/60 border border-zinc-700/80 rounded-lg text-xs text-zinc-100 font-mono leading-relaxed focus:outline-none focus:border-indigo-500"
                          />
                        </div>

                        {isPreviewOpen && (
                          <div className="p-3.5 rounded-xl bg-[#1E1F22] border-l-4 border-indigo-500 space-y-2">
                            <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                              Discord Embed Preview ({cat})
                            </div>
                            <div className="text-xs font-bold text-white whitespace-pre-wrap break-words">
                              {previewData.title}
                            </div>
                            <pre className="text-[11px] text-zinc-200 whitespace-pre-wrap break-words font-sans leading-relaxed">
                              {previewData.body}
                            </pre>
                            <div className="text-[10px] text-zinc-400 pt-1 border-t border-zinc-700/60">
                              {previewData.footer}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs rounded-xl shadow-md transition disabled:opacity-50 flex items-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving...' : 'Save Discord Webhooks & Templates'}</span>
              </button>
            </form>
          )}

          {/* TAB 3: ROBEATS RANKS */}
          {activeTab === 'ranks' && (
            <div className="space-y-6 max-w-3xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                    <Award className="w-4 h-4 text-amber-400" />
                    RoBeats Player Ranks & Badge Icons
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Official RoBeats ranks: <strong>Star, Pro, Amateur, Novice, Beginner</strong>. Customize colors, icons, and descriptions.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleResetRanks}
                    className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-medium rounded-lg border border-zinc-700 transition flex items-center gap-1.5 cursor-pointer"
                    title="Reset to official 5 RoBeats rank tiers"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
                    Reset Official 5 Tiers
                  </button>
                  <button
                    type="button"
                    onClick={handleAddRank}
                    className="px-3 py-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 text-xs font-medium rounded-lg border border-amber-500/30 transition flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Rank
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {ranks.map((r, idx) => (
                  <div key={r.id || idx} className="p-4 rounded-xl bg-zinc-900/60 border border-zinc-800 flex flex-col sm:flex-row items-start sm:items-center gap-4">
                    <div
                      className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0 border shadow-inner"
                      style={{ borderColor: r.color, backgroundColor: `${r.color}18` }}
                    >
                      {r.iconUrl ? (
                        <img src={r.iconUrl} alt={r.name} className="w-7 h-7 object-contain" />
                      ) : (
                        <Award className="w-7 h-7" style={{ color: r.color }} />
                      )}
                    </div>

                    <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs w-full">
                      <div>
                        <span className="text-[10px] text-zinc-400 block font-medium">Rank Tier Name</span>
                        <input
                          type="text"
                          value={r.name}
                          placeholder="e.g. Star, Pro, Amateur, Novice, Beginner"
                          onChange={(e) => {
                            const copy = [...ranks];
                            copy[idx].name = e.target.value as any;
                            setRanks(copy);
                          }}
                          className="w-full px-2.5 py-1.5 bg-black/60 border border-zinc-700 rounded-lg text-zinc-100 font-semibold focus:outline-none focus:border-amber-400"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] text-zinc-400 block font-medium">Theme Color</span>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="color"
                            value={r.color.startsWith('#') && r.color.length === 7 ? r.color : '#F59E0B'}
                            onChange={(e) => {
                              const copy = [...ranks];
                              copy[idx].color = e.target.value;
                              setRanks(copy);
                            }}
                            className="w-7 h-7 rounded border border-zinc-700 bg-transparent cursor-pointer shrink-0"
                          />
                          <input
                            type="text"
                            value={r.color}
                            onChange={(e) => {
                              const copy = [...ranks];
                              copy[idx].color = e.target.value;
                              setRanks(copy);
                            }}
                            className="w-full px-2 py-1.5 bg-black/60 border border-zinc-700 rounded-lg text-zinc-100 font-mono text-xs focus:outline-none focus:border-amber-400"
                          />
                        </div>
                      </div>
                      <div>
                        <span className="text-[10px] text-zinc-400 block font-medium">Icon SVG / Image URL</span>
                        <input
                          type="text"
                          value={r.iconUrl}
                          placeholder="https://..."
                          onChange={(e) => {
                            const copy = [...ranks];
                            copy[idx].iconUrl = e.target.value;
                            setRanks(copy);
                          }}
                          className="w-full px-2.5 py-1.5 bg-black/60 border border-zinc-700 rounded-lg text-zinc-100 font-mono text-xs truncate focus:outline-none focus:border-amber-400"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <span className="text-[10px] text-zinc-400 block font-medium">Description</span>
                        <input
                          type="text"
                          value={r.description || ''}
                          placeholder="Short description of this rank..."
                          onChange={(e) => {
                            const copy = [...ranks];
                            copy[idx].description = e.target.value;
                            setRanks(copy);
                          }}
                          className="w-full px-2.5 py-1.5 bg-black/40 border border-zinc-800 rounded-lg text-zinc-300 text-xs focus:outline-none focus:border-amber-400"
                        />
                      </div>
                    </div>

                    <div className="shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => handleDeleteRank(idx)}
                        disabled={ranks.length <= 1}
                        className="p-2 text-zinc-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                        title="Delete rank tier"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleSaveRanks}
                  disabled={saving}
                  className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs rounded-xl shadow-md transition disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  Save RoBeats Ranks
                </button>
                <span className="text-xs text-zinc-400">
                  {ranks.length} rank tier{ranks.length !== 1 ? 's' : ''} configured
                </span>
              </div>
            </div>
          )}

          {/* TAB 4: SONG ELEMENTS */}
          {activeTab === 'elements' && (
            <div className="space-y-6 max-w-3xl">
              <div>
                <h3 className="text-sm font-bold text-zinc-100">Song Elements Configuration</h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Manage element colors and custom icons (Rush, Flow, Beat, Vibe, Chill, Dual elements).
                </p>
              </div>

              <div className="space-y-3">
                {elements.map((el, idx) => (
                  <div key={el.name || idx} className="p-4 rounded-xl bg-zinc-900/60 border border-zinc-800 flex items-center gap-4">
                    <span
                      className="w-6 h-6 rounded-full shrink-0 border border-white/20"
                      style={{ backgroundColor: el.hexColor || el.color || '#94A3B8' }}
                    />
                    <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                      <div>
                        <span className="text-[10px] text-zinc-400 block">Element</span>
                        <input
                          type="text"
                          value={el.name}
                          onChange={(e) => {
                            const copy = [...elements];
                            copy[idx].name = e.target.value;
                            setElements(copy);
                          }}
                          className="w-full px-2 py-1.5 bg-black/60 border border-zinc-700 rounded text-zinc-100"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] text-zinc-400 block">Hex Color</span>
                        <input
                          type="text"
                          value={el.hexColor || ''}
                          onChange={(e) => {
                            const copy = [...elements];
                            copy[idx].hexColor = e.target.value;
                            setElements(copy);
                          }}
                          className="w-full px-2 py-1.5 bg-black/60 border border-zinc-700 rounded text-zinc-100 font-mono"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] text-zinc-400 block">Custom Icon URL</span>
                        <input
                          type="text"
                          placeholder="Optional image url..."
                          value={el.imageUrl || ''}
                          onChange={(e) => {
                            const copy = [...elements];
                            copy[idx].imageUrl = e.target.value;
                            setElements(copy);
                          }}
                          className="w-full px-2 py-1.5 bg-black/60 border border-zinc-700 rounded text-zinc-100 font-mono truncate"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={handleSaveElements}
                disabled={saving}
                className="px-5 py-2.5 bg-purple-600 hover:bg-purple-700 text-white font-semibold text-xs rounded-xl shadow-md transition disabled:opacity-50 flex items-center gap-2"
              >
                <Save className="w-4 h-4" />
                Save Song Elements
              </button>
            </div>
          )}

          {/* TAB: DIFFICULTY COVER ART FRAMES */}
          {activeTab === 'frames' && (
            <div className="space-y-6 max-w-4xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-zinc-900/40 p-4 rounded-xl border border-zinc-800/80">
                <div>
                  <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                    <Square className="w-4 h-4 text-emerald-400" />
                    Difficulty Cover Art Frame Overlays
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Per song 1 cover art. Per difficulty will have its own frame overlay (Easy has Easy frame, Hard has Hard frame, Normal has nothing frame). Edit any frame with an image link below.
                  </p>
                </div>

                <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
                  <button
                    type="button"
                    onClick={handleResetFrames}
                    className="px-3 py-1.5 rounded-xl border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition"
                    title="Reset to standard frames"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Defaults</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveFrames}
                    disabled={saving}
                    className="px-4 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-bold flex items-center gap-1.5 shadow-md disabled:opacity-50 cursor-pointer transition"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{saving ? 'Saving...' : 'Save Frames'}</span>
                  </button>
                </div>
              </div>

              {/* The 3 Difficulty Frame Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* 1. EASY FRAME */}
                <div className="p-4 bg-zinc-950/70 border border-emerald-500/30 rounded-2xl space-y-3 flex flex-col justify-between">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-sm shadow-emerald-500/50"></span>
                        <span>Easy Difficulty Frame</span>
                      </span>
                      <span className="text-[10px] font-mono text-emerald-300 px-1.5 py-0.5 rounded bg-emerald-950/80 border border-emerald-800/40">
                        Easy Overlay
                      </span>
                    </div>

                    {/* Sample Preview */}
                    <div className="flex flex-col items-center justify-center p-3 bg-zinc-900/60 rounded-xl border border-zinc-800/80">
                      <FramedSongCover
                        coverArt="https://static.wikia.nocookie.net/robeats/images/f/f6/Mondaynightnormal.png/revision/latest/scale-to-width-down/100?cb=20200703131704"
                        difficulty="easy"
                        frames={frames}
                        className="w-28 h-28 rounded-xl shadow-lg"
                        showDifficultyBadge
                      />
                      <span className="text-[10px] text-zinc-400 mt-2 font-mono">Live Preview (Easy)</span>
                    </div>

                    <div>
                      <label className="text-[11px] font-semibold text-zinc-300 block mb-1">
                        Frame Image Link (PNG / SVG URL)
                      </label>
                      <input
                        type="text"
                        value={frames.easy}
                        onChange={(e) => setFrames({ ...frames, easy: e.target.value })}
                        placeholder="https://... direct image link for Easy frame"
                        className="w-full px-3 py-2 bg-zinc-900 border border-zinc-800 rounded-xl text-white text-xs placeholder-zinc-600 focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-end pt-2 border-t border-zinc-800/60">
                    {frames.easy && (
                      <button
                        type="button"
                        onClick={() => setFrames({ ...frames, easy: '' })}
                        className="text-[10px] text-zinc-500 hover:text-rose-400 cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                {/* 2. NORMAL FRAME (NOTHING FRAME) */}
                <div className="p-4 bg-zinc-950/70 border border-blue-500/30 rounded-2xl space-y-3 flex flex-col justify-between">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-blue-400 flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-blue-500 shadow-sm shadow-blue-500/50"></span>
                        <span>Normal Difficulty Frame</span>
                      </span>
                      <span className="text-[10px] font-mono text-blue-300 px-1.5 py-0.5 rounded bg-blue-950/80 border border-blue-800/40">
                        Normal (Clean)
                      </span>
                    </div>

                    {/* Sample Preview */}
                    <div className="flex flex-col items-center justify-center p-3 bg-zinc-900/60 rounded-xl border border-zinc-800/80">
                      <FramedSongCover
                        coverArt="https://static.wikia.nocookie.net/robeats/images/f/f6/Mondaynightnormal.png/revision/latest/scale-to-width-down/100?cb=20200703131704"
                        difficulty="normal"
                        frames={frames}
                        className="w-28 h-28 rounded-xl shadow-lg"
                        showDifficultyBadge
                      />
                      <span className="text-[10px] text-zinc-400 mt-2 font-mono">Live Preview (Normal)</span>
                    </div>

                    <div>
                      <label className="text-[11px] font-semibold text-zinc-300 block mb-1">
                        Frame Image Link (Optional, default empty)
                      </label>
                      <input
                        type="text"
                        value={frames.normal}
                        onChange={(e) => setFrames({ ...frames, normal: e.target.value })}
                        placeholder="Leave empty for Normal (default)"
                        className="w-full px-3 py-2 bg-zinc-900 border border-zinc-800 rounded-xl text-white text-xs placeholder-zinc-600 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-zinc-800/60">
                    <button
                      type="button"
                      onClick={() => setFrames({ ...frames, normal: '' })}
                      className="text-[10px] text-zinc-400 hover:text-blue-400 cursor-pointer"
                    >
                      Clear (Normal)
                    </button>
                  </div>
                </div>

                {/* 3. HARD FRAME */}
                <div className="p-4 bg-zinc-950/70 border border-rose-500/30 rounded-2xl space-y-3 flex flex-col justify-between">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-rose-400 flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shadow-sm shadow-rose-500/50"></span>
                        <span>Hard Difficulty Frame</span>
                      </span>
                      <span className="text-[10px] font-mono text-rose-300 px-1.5 py-0.5 rounded bg-rose-950/80 border border-rose-800/40">
                        Hard Overlay
                      </span>
                    </div>

                    {/* Sample Preview */}
                    <div className="flex flex-col items-center justify-center p-3 bg-zinc-900/60 rounded-xl border border-zinc-800/80">
                      <FramedSongCover
                        coverArt="https://static.wikia.nocookie.net/robeats/images/f/f6/Mondaynightnormal.png/revision/latest/scale-to-width-down/100?cb=20200703131704"
                        difficulty="hard"
                        frames={frames}
                        className="w-28 h-28 rounded-xl shadow-lg"
                        showDifficultyBadge
                      />
                      <span className="text-[10px] text-zinc-400 mt-2 font-mono">Live Preview (Hard)</span>
                    </div>

                    <div>
                      <label className="text-[11px] font-semibold text-zinc-300 block mb-1">
                        Frame Image Link (PNG / SVG URL)
                      </label>
                      <input
                        type="text"
                        value={frames.hard}
                        onChange={(e) => setFrames({ ...frames, hard: e.target.value })}
                        placeholder="https://... direct image link for Hard frame"
                        className="w-full px-3 py-2 bg-zinc-900 border border-zinc-800 rounded-xl text-white text-xs placeholder-zinc-600 focus:outline-none focus:border-rose-500"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-end pt-2 border-t border-zinc-800/60">
                    {frames.hard && (
                      <button
                        type="button"
                        onClick={() => setFrames({ ...frames, hard: '' })}
                        className="text-[10px] text-zinc-500 hover:text-rose-400 cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: USERS & ROLES */}
          {activeTab === 'users' && (
            <div className="space-y-4 max-w-4xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-zinc-900/40 p-4 rounded-xl border border-zinc-800/80">
                <div>
                  <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                    <Shield className="w-4 h-4 text-cyan-400" />
                    Google Users & Role Management
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Users appear here after signing in with Google. Admins have <strong>full permissions</strong>; Staff <strong>can create and manage posts</strong>.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={loadUsers}
                    disabled={usersLoading}
                    className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs rounded-xl transition cursor-pointer"
                  >
                    Refresh
                  </button>
                </div>
              </div>

              {usersLoading ? (
                <div className="p-12 text-center text-xs text-zinc-500 flex flex-col items-center justify-center gap-2">
                  <div className="w-5 h-5 border-2 border-cyan-500/30 border-t-cyan-500 rounded-full animate-spin" />
                  Loading accounts...
                </div>
              ) : (
                <div className="rounded-xl border border-zinc-800 overflow-hidden bg-zinc-900/60 shadow-lg">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-zinc-950 text-zinc-300 border-b border-zinc-800">
                      <tr>
                        <th className="px-4 py-3 font-semibold">User Profile</th>
                        <th className="px-4 py-3 font-semibold">Role</th>
                        <th className="px-4 py-3 font-semibold">Capabilities</th>
                        <th className="px-4 py-3 font-semibold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/60">
                      {userList.map((u) => {
                        const isSelf = currentUser?.id === u.id;
                        const isPrimaryAdmin =
                          u.username.toLowerCase() === 'meelo' ||
                          (u.email ? BOOTSTRAP_ADMIN_EMAILS.includes(u.email.toLowerCase()) : false) ||
                          BOOTSTRAP_ADMIN_EMAILS.some((e) => e.split('@')[0].toLowerCase() === u.username.toLowerCase());

                        return (
                          <tr key={u.id} className="hover:bg-zinc-800/30 transition">
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-3">
                                <div className="relative shrink-0">
                                  {u.avatar ? (
                                    <img
                                      src={u.avatar}
                                      alt={u.displayName || u.username}
                                      className="w-8 h-8 rounded-lg object-cover border border-zinc-700/60"
                                      onError={(e) => {
                                        (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80';
                                      }}
                                    />
                                  ) : (
                                    <div className="w-8 h-8 rounded-lg bg-cyan-950 text-cyan-400 font-bold text-xs flex items-center justify-center border border-cyan-800/40 uppercase">
                                      {u.username[0]}
                                    </div>
                                  )}
                                  {u.role === 'admin' && (
                                    <div className="absolute -bottom-1 -right-1 w-3.5 h-3.5 bg-orange-500 rounded-full border-2 border-zinc-950 flex items-center justify-center text-[7px] text-white">
                                      ★
                                    </div>
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="font-medium text-zinc-100 flex items-center gap-1.5 truncate">
                                    <span>{u.displayName || u.username}</span>
                                    {isSelf && (
                                      <span className="text-[10px] text-cyan-400 font-mono bg-cyan-950/60 px-1.5 py-0.2 rounded border border-cyan-800/40">
                                        You
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] text-zinc-400 font-mono flex items-center gap-2">
                                    <span>@{u.username}</span>
                                    {u.email && <span className="text-zinc-600">• {u.email}</span>}
                                  </div>
                                </div>
                              </div>
                            </td>

                            <td className="px-4 py-3 whitespace-nowrap">
                              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                u.role === 'admin'
                                  ? 'bg-orange-950/80 text-orange-400 border border-orange-700/50'
                                  : u.role === 'staff'
                                  ? 'bg-cyan-950/80 text-cyan-400 border border-cyan-700/50'
                                  : 'bg-zinc-800 text-zinc-400 border border-zinc-700/50'
                              }`}>
                                {u.role === 'admin' && <Shield className="w-3 h-3 text-orange-400" />}
                                {u.role}
                              </span>
                            </td>

                            <td className="px-4 py-3 text-zinc-400 text-[11px]">
                              {u.role === 'admin' ? (
                                <span className="text-orange-300 font-medium flex items-center gap-1">
                                  <CheckCircle className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                                  Fully permissions (All access)
                                </span>
                              ) : u.role === 'staff' ? (
                                <span className="text-cyan-300 font-medium flex items-center gap-1">
                                  <CheckCircle className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                                  Can post posts (Staff publisher)
                                </span>
                              ) : (
                                <span className="text-zinc-500">Standard Player Access</span>
                              )}
                            </td>

                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditUser(u)}
                                  className="px-2.5 py-1.5 bg-zinc-800 hover:bg-cyan-950 hover:text-cyan-300 hover:border-cyan-700/50 border border-transparent text-zinc-300 text-xs rounded-lg transition flex items-center gap-1.5 font-medium"
                                  title="Edit user role, nickname, avatar, or password"
                                >
                                  <Edit2 className="w-3.5 h-3.5 text-cyan-400" />
                                  Edit User
                                </button>

                                {!isPrimaryAdmin && !isSelf && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteUser(u.id, u.username, u.email)}
                                    disabled={deletingUserId === u.id}
                                    className="p-1.5 hover:bg-red-950 text-zinc-500 hover:text-red-400 rounded-lg transition"
                                    title="Delete Account"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Admin Edit User Modal */}
      <AdminEditUserModal
        isOpen={isEditUserModalOpen}
        user={selectedUserForEdit}
        onClose={() => {
          setIsEditUserModalOpen(false);
          setSelectedUserForEdit(null);
        }}
        onSave={handleSaveEditedUser}
      />
    </div>
  );
};
