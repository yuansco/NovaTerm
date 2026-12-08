export interface KeyEventLike {
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  metaKey?: boolean;
  key: string;
}

const MODIFIER_KEYS = new Set(['Control', 'Alt', 'Shift', 'Meta', 'OS', 'Super']);

/**
 * Returns true when the key event's primary key is a standalone modifier.
 */
export function isModifierOnlyKey(key: string): boolean {
  return MODIFIER_KEYS.has(key);
}

/**
 * Formats a keyboard event into a normalized shortcut string such as
 * "F1", "Ctrl+Shift+1", or "Alt+P".
 */
export function formatKeyCombo(e: KeyEventLike): string {
  const parts: string[] = [];
  if (e.ctrlKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');

  let key = e.key;
  if (key === ' ') {
    key = 'Space';
  } else if (key.length === 1) {
    key = key.toUpperCase();
  }

  if (!isModifierOnlyKey(key)) {
    parts.push(key);
  }
  return parts.join('+');
}

export type ShortcutCaptureResult =
  | { action: 'ignore' }
  | { action: 'cancel' }
  | { action: 'set'; shortcut: string };

/**
 * Interprets a keydown event during shortcut recording.
 * Standalone modifiers are ignored until a non-modifier key is pressed,
 * and a bare Escape cancels recording.
 */
export function captureShortcutFromKeyEvent(e: KeyEventLike): ShortcutCaptureResult {
  if (isModifierOnlyKey(e.key)) {
    return { action: 'ignore' };
  }
  if (e.key === 'Escape' && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey) {
    return { action: 'cancel' };
  }
  const shortcut = formatKeyCombo(e);
  return shortcut ? { action: 'set', shortcut } : { action: 'ignore' };
}
