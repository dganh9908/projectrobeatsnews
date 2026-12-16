import React, { useState, useEffect } from 'react';
import { X, Music, Disc, Image as ImageIcon, Check, Loader2, Activity, Clock } from 'lucide-react';
import { SongEntry, ElementConfig, DifficultyFramesConfig, DEFAULT_DIFFICULTY_FRAMES, hasDifficulty } from '../types';
import { fetchElementsList, adminEditSong, fetchDifficultyFrames } from '../services/fandomService';
import { getElementData } from '../constants/elements';
import { useAuth } from '../context/AuthContext';
import { FramedSongCover } from './FramedSongCover';

interface SongDetailsModalProps {
  song: SongEntry | null;
  onClose: () => void;
  onSongUpdated?: (updated: SongEntry) => void;
}

export const SongDetailsModal: React.FC<SongDetailsModalProps> = ({ song: initialSong, onClose, onSongUpdated }) => {
  const { user, isAuthenticated } = useAuth();
  const isAdmin = isAuthenticated && user?.role === 'admin';

  const [currentSong, setCurrentSong] = useState<SongEntry | null>(initialSong);
  const [elements, setElements] = useState<ElementConfig[]>([]);
  const [frames, setFrames] = useState<DifficultyFramesConfig>(DEFAULT_DIFFICULTY_FRAMES);
  const [selectedDifficulty, setSelectedDifficulty] = useState<'easy' | 'normal' | 'hard'>('normal');

  const [isEditingCover, setIsEditingCover] = useState(false);
  const [coverUrlInput, setCoverUrlInput] = useState('');
  const [isSavingCover, setIsSavingCover] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setCurrentSong(initialSong);
    if (initialSong) {
      setCoverUrlInput(initialSong.coverArt || initialSong.coverArtNormal || '');
    }
  }, [initialSong]);

  useEffect(() => {
    fetchElementsList().then(setElements).catch(() => {});
    fetchDifficultyFrames().then(setFrames).catch(() => {});
  }, []);

  useEffect(() => {
    if (currentSong) {
      const hasE = hasDifficulty(currentSong.difficulty?.easy);
      const hasN = hasDifficulty(currentSong.difficulty?.normal);
      const hasH = hasDifficulty(currentSong.difficulty?.hard);
      const cd = (currentSong.chosenDifficulty || '').toUpperCase();

      if (cd.startsWith('E') && hasE) {
        setSelectedDifficulty('easy');
      } else if (cd.startsWith('H') && hasH) {
        setSelectedDifficulty('hard');
      } else if (hasN) {
        setSelectedDifficulty('normal');
      } else if (hasH) {
        setSelectedDifficulty('hard');
      } else if (hasE) {
        setSelectedDifficulty('easy');
      } else {
        setSelectedDifficulty('normal');
      }
    }
  }, [currentSong]);

  if (!currentSong) return null;

  const song = currentSong;
  const elementData = getElementData(song.element || '', elements);
  const singleCover = (song.coverArt || song.coverArtNormal || '').trim();
  const hasEasy = hasDifficulty(song.difficulty?.easy);

  const handleSaveCover = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !song) return;

    setIsSavingCover(true);
    setStatusMsg(null);

    try {
      const trimmedUrl = coverUrlInput.trim();
      const updates: Partial<SongEntry> = {
        coverArt: trimmedUrl,
        coverArtNormal: trimmedUrl,
        coverArtEasy: trimmedUrl,
        coverArtHard: trimmedUrl,
      };

      const updated = await adminEditSong(song.id, updates);
      setCurrentSong(updated);
      setIsEditingCover(false);
      setStatusMsg({ type: 'success', text: 'Song cover art updated successfully!' });
      if (onSongUpdated) onSongUpdated(updated);
      setTimeout(() => setStatusMsg(null), 3000);
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err.message || 'Failed to update Cover Art URL' });
    } finally {
      setIsSavingCover(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/65 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-modal-pop"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900/90">
          <div className="flex items-center gap-2">
            <Music className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span className="text-xs font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wider font-mono">Song Details & Difficulty Frames</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Status Message */}
        {statusMsg && (
          <div className={`px-5 py-2.5 text-xs font-medium flex items-center gap-2 border-b ${
            statusMsg.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800'
              : 'bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-800'
          }`}>
            <Check className="w-4 h-4 shrink-0" />
            <span>{statusMsg.text}</span>
          </div>
        )}

        {/* Content */}
        <div className="p-5 space-y-5 overflow-y-auto">
          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center rounded-2xl bg-slate-50 dark:bg-slate-800/70 p-4 border border-slate-200 dark:border-slate-700">
            <div className="shrink-0 relative self-center sm:self-auto pt-2 pr-2 pb-1.5">
              <FramedSongCover
                coverArt={singleCover}
                difficulty={selectedDifficulty}
                frames={frames}
                song={song}
                hasEasyDifficulty={hasEasy}
                elementData={elementData}
                showElementBadge={Boolean(elementData)}
                showDifficultyLevel
                badgeSize="lg"
                className="w-24 h-24 sm:w-28 sm:h-28"
              />
            </div>

            <div className="min-w-0 flex-1 space-y-1.5 text-center sm:text-left">
              <div className="flex items-center gap-1.5 flex-wrap justify-center sm:justify-start">
                <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white leading-tight truncate font-display">{song.title}</h3>
                {song.isCustom && (
                  <span className="text-[9px] uppercase px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 font-mono font-bold">
                    Custom
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-medium">{song.artist}</p>

              <p className="text-xs text-slate-600 dark:text-slate-400">
                <span className="text-slate-500 dark:text-slate-400 font-semibold">Mapper: </span>
                <strong className="text-slate-900 dark:text-white">{(!song.mapper || song.mapper === 'Official RoBeats') ? 'Unknown' : song.mapper}</strong>
              </p>

              <div className="flex items-center gap-2 pt-1.5 flex-wrap justify-center sm:justify-start">
                {elementData && (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xs">
                    {elementData.imageUrl ? (
                      <img
                        src={elementData.imageUrl}
                        alt={elementData.name}
                        className="w-3.5 h-3.5 object-contain"
                        onError={e => { (e.target as HTMLElement).style.display = 'none'; }}
                      />
                    ) : (
                      <Disc className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    )}
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      {elementData.name}
                    </span>
                  </div>
                )}

                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-mono text-xs">
                  <Activity className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>
                    <strong className="text-slate-900 dark:text-white font-bold">{song.bpm || '-'}</strong>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 ml-1 font-sans">BPM</span>
                  </span>
                </div>

                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-mono text-xs">
                  <Clock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>
                    <strong className="text-slate-900 dark:text-white font-bold">{song.duration || '-'}</strong>
                  </span>
                </div>
              </div>
            </div>
          </div>

          {isAdmin && isEditingCover && (
            <form onSubmit={handleSaveCover} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-2">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Edit Song Cover Art Image Link (1 Cover Art)</span>
                </span>
                <button
                  type="button"
                  onClick={() => setIsEditingCover(false)}
                  className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white text-xs cursor-pointer px-2 py-1"
                >
                  Cancel
                </button>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Cover Art Image URL
                </label>
                <input
                  type="url"
                  required
                  value={coverUrlInput}
                  onChange={e => setCoverUrlInput(e.target.value)}
                  placeholder="https://... direct image link for song cover"
                  className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Each song has 1 cover art. Difficulty frames are automatically applied over it.
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setIsEditingCover(false)}
                  className="px-3.5 py-1.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingCover}
                  className="px-4 py-1.5 rounded-full bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isSavingCover ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  <span>Save Cover Art Link</span>
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 flex items-center justify-between">
          {isAdmin && !isEditingCover && (
            <button
              onClick={() => setIsEditingCover(true)}
              className="text-xs text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 flex items-center gap-1.5 font-semibold cursor-pointer"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Change Song Cover URL</span>
            </button>
          )}
          <div className="ml-auto">
            <button
              onClick={onClose}
              className="px-4 py-1.5 rounded-full bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs cursor-pointer transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
