import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Translations } from '../../../shared/i18n';
import { captureShortcutFromKeyEvent } from '../../../shared/keybindings';
import { AppConfig, KeyMacro } from '../../../shared/types';

interface MacrosTabProps {
  t: Translations;
  draft: AppConfig;
  onApplyDraft: (nextDraft: AppConfig) => void;
}

export const MacrosTab: React.FC<MacrosTabProps> = ({
  t,
  draft,
  onApplyDraft,
}) => {
  const [recordingMacroId, setRecordingMacroId] = useState<string | null>(null);

  const addMacro = () => {
    const newMacro: KeyMacro = {
      id: `macro-${Date.now().toString(36)}`,
      name: draft.language === 'en' ? 'New Macro' : '新快捷指令',
      shortcut: 'F2',
      command: 'ls -la',
      appendNewline: true,
    };
    onApplyDraft({ ...draft, macros: [...draft.macros, newMacro] });
  };

  const updateMacro = (id: string, patch: Partial<KeyMacro>) => {
    onApplyDraft({
      ...draft,
      macros: draft.macros.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    });
  };

  const removeMacro = (id: string) => {
    onApplyDraft({
      ...draft,
      macros: draft.macros.filter((m) => m.id !== id),
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ color: 'var(--nt-text-secondary)', fontSize: 12 }}>
          {t.settingsModal.macros.hint}
        </span>
        <button className="btn primary" onClick={addMacro}>
          <Plus size={14} /> {t.settingsModal.macros.addMacro}
        </button>
      </div>

      {draft.macros.map((macro) => (
        <div
          key={macro.id}
          style={{
            display: 'grid',
            gridTemplateColumns: '130px 130px 1fr auto auto',
            gap: 8,
            alignItems: 'center',
            padding: 8,
            borderRadius: 6,
            border: '1px solid var(--nt-border-color)',
            background: 'var(--nt-window-bg)',
          }}
        >
          <input
            value={macro.name}
            onChange={(e) => updateMacro(macro.id, { name: e.target.value })}
            placeholder={t.settingsModal.macros.namePlaceholder}
          />
          <input
            readOnly
            data-shortcut-recorder="true"
            value={recordingMacroId === macro.id ? '' : macro.shortcut}
            placeholder={
              recordingMacroId === macro.id
                ? t.settingsModal.macros.recordingPlaceholder
                : t.settingsModal.macros.shortcutPlaceholder
            }
            onFocus={() => setRecordingMacroId(macro.id)}
            onBlur={() =>
              setRecordingMacroId((prev) => (prev === macro.id ? null : prev))
            }
            onKeyDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              const result = captureShortcutFromKeyEvent(e);
              if (result.action === 'cancel') {
                e.currentTarget.blur();
                return;
              }
              if (result.action === 'set') {
                updateMacro(macro.id, { shortcut: result.shortcut });
                e.currentTarget.blur();
              }
            }}
            style={{
              cursor: 'pointer',
              textAlign: 'center',
              borderColor:
                recordingMacroId === macro.id ? 'var(--nt-accent)' : undefined,
              boxShadow:
                recordingMacroId === macro.id
                  ? '0 0 0 1px var(--nt-accent)'
                  : undefined,
            }}
          />
          <input
            value={macro.command}
            onChange={(e) => updateMacro(macro.id, { command: e.target.value })}
            placeholder={t.settingsModal.macros.commandPlaceholder}
          />
          <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11 }}>
            <input
              type="checkbox"
              checked={macro.appendNewline}
              onChange={(e) =>
                updateMacro(macro.id, { appendNewline: e.target.checked })
              }
            />
            {t.settingsModal.macros.appendNewline}
          </label>
          <button
            className="btn danger"
            onClick={() => removeMacro(macro.id)}
          >
            <Trash2 size={13} />
          </button>
        </div>
      ))}
    </div>
  );
};
