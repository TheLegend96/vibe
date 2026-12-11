import { Modal } from './Modal';

const SHORTCUTS = [
  ['Space', 'Play or pause'],
  ['← / →', 'Seek back / forward 5s'],
  ['N / P', 'Next / previous'],
  ['B', 'Save current moment'],
  ['M', 'Mute or unmute'],
  ['L', 'Toggle lyrics'],
  ['E', 'Toggle sound equalizer'],
  ['F', 'Full-screen Now Playing'],
  ['V', 'Toggle music video'],
  ['⌘ \\', 'Collapse or expand sidebar'],
  ['⌘ K or /', 'Search'],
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
