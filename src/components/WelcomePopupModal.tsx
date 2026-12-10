import React from 'react';
import { X, Megaphone } from 'lucide-react';

interface WelcomePopupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenWebUpdates: () => void;
}

export const WelcomePopupModal: React.FC<WelcomePopupModalProps> = ({
  isOpen,
  onClose,
  onOpenWebUpdates,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-popup-heading"
    >
      <div className="relative w-full max-w-xl bg-[#0B0612] border border-[#967b02] shadow-[8px_8px_0_0_#020105] overflow-hidden animate-modal-pop">
        {/* Sharp Top Magenta-Pink Accent Bar */}
        <div className="h-2 w-full bg-[#600296] border-b border-[#967b02]" />

        <div className="p-5 sm:p-7 space-y-5">
          {/* Header */}
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#967b02]/60">
            <h2
              id="welcome-popup-heading"
              className="text-xl sm:text-2xl font-black text-white font-display tracking-tight leading-snug"
            >
              WELCOME TO ROBEATS<span className="text-pink-400">!</span> NEWS DEMO WEBSITE
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close welcome notice"
              className="p-1.5 text-zinc-300 hover:text-white hover:bg-[#600296] border border-[#967b02]/60 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Notice list */}
          <ul className="space-y-2.5 text-sm text-zinc-100 font-sans leading-relaxed list-disc pl-5 marker:text-pink-400">
            <li>
              Please keep, keep, keep in mind that this website is currently WIP!
            </li>
            <li>
              All Robeats!news staffs will have a permissions for posting news
            </li>
            <li>
              If you discover any bugs, please @meelo on any Discord server where you see meelo, or send a dm to meelo (@enaalsomeelo)
            </li>
            <li>
              For any website update, please visit{' '}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenWebUpdates();
                }}
                className="text-pink-300 hover:text-pink-200 underline underline-offset-4 font-semibold cursor-pointer"
              >
                Web Updates
              </button>
            </li>
            <li>
              In this time (Demo testing), you will need a google account for sign-in, this is temporary for testing and will delete all data after this website is officially published
            </li>
          </ul>

          {/* Closing paragraph */}
          <p className="text-sm text-zinc-200 font-sans leading-relaxed pt-3 border-t border-[#967b02]/60">
            And finally, please feel free to share this website with others &lt;3 here’s no limit to how many people can discover it! Also, feel free to share your feedback or any suggestions you might have
          </p>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenWebUpdates();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#06030A] hover:bg-[#600296]/70 text-pink-200 hover:text-white border border-[#967b02] text-xs font-bold transition-colors cursor-pointer"
            >
              <Megaphone className="w-3.5 h-3.5" />
              <span>Web Updates</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 sharp-btn-volt text-xs font-bold cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
