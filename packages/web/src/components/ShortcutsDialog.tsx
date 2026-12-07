import { Modal } from './Modal';

const SHORTCUTS = [
  ['Space', 'Play or pause'],
  ['← / →', 'Seek backward / forward 5s'],
  ['N / P', 'Next / previous track (or hook)'],
  ['B', 'Bookmark current moment to Best Parts'],
  ['M', 'Mute or unmute'],
  ['L', 'Toggle lyrics studio'],
  ['E', 'Toggle 10-band Audio EQ'],
  ['F', 'Toggle full-screen Now Playing'],
  ['V', 'Toggle synced music video'],
  ['⌘ \\', 'Expand or collapse navigation rail'],
  ['⌘ K or /', 'Search songs, artists, albums'],
] as const;

export function ShortcutsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Keyboard shortcuts">
      <ul className="divide-y divide-[var(--hairline)]">
        {SHORTCUTS.map(([keys, desc]) => (
          <li key={keys} className="flex items-center justify-between py-2.5 text-[13px]">
            <span className="text-[var(--text-secondary)]">{desc}</span>
            <kbd className="rounded-md bg-[var(--bg-raised)] border border-[var(--hairline-strong)] px-2 py-0.5 text-[12px] font-mono text-[var(--text-primary)]">
              {keys}
            </kbd>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
