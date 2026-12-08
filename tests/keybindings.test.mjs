import assert from 'node:assert/strict';
import test from 'node:test';
import {
  captureShortcutFromKeyEvent,
  formatKeyCombo,
} from '../dist/shared/keybindings.js';

test('formatKeyCombo formats function keys, modifiers, and space', () => {
  assert.equal(
    formatKeyCombo({ ctrlKey: false, altKey: false, shiftKey: false, key: 'F1' }),
    'F1',
  );
  assert.equal(
    formatKeyCombo({ ctrlKey: true, altKey: false, shiftKey: true, key: 'p' }),
    'Ctrl+Shift+P',
  );
  assert.equal(
    formatKeyCombo({ ctrlKey: false, altKey: true, shiftKey: false, key: ' ' }),
    'Alt+Space',
  );
});

test('captureShortcutFromKeyEvent ignores standalone modifiers and cancels on bare Escape', () => {
  assert.deepEqual(
    captureShortcutFromKeyEvent({ ctrlKey: true, altKey: false, shiftKey: false, key: 'Control' }),
    { action: 'ignore' },
  );
  assert.deepEqual(
    captureShortcutFromKeyEvent({ ctrlKey: false, altKey: true, shiftKey: false, key: 'Alt' }),
    { action: 'ignore' },
  );
  assert.deepEqual(
    captureShortcutFromKeyEvent({ ctrlKey: false, altKey: false, shiftKey: false, key: 'Escape' }),
    { action: 'cancel' },
  );
  assert.deepEqual(
    captureShortcutFromKeyEvent({ ctrlKey: true, altKey: false, shiftKey: false, key: 'Escape' }),
    { action: 'set', shortcut: 'Ctrl+Escape' },
  );
  assert.deepEqual(
    captureShortcutFromKeyEvent({ ctrlKey: false, altKey: false, shiftKey: false, key: 'F5' }),
    { action: 'set', shortcut: 'F5' },
  );
});
