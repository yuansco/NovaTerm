import React from 'react';
import { Translations } from '../../../shared/i18n';
import { AppConfig, AppLanguage, ThemeSchema } from '../../../shared/types';

interface AppearanceTabProps {
  t: Translations;
  draft: AppConfig;
  darkThemes: ThemeSchema[];
  lightThemes: ThemeSchema[];
  selectedDarkThemeId: string;
  selectedLightThemeId: string;
  onApplyDraft: (nextDraft: AppConfig) => void;
}

export const AppearanceTab: React.FC<AppearanceTabProps> = ({
  t,
  draft,
  darkThemes,
  lightThemes,
  selectedDarkThemeId,
  selectedLightThemeId,
  onApplyDraft,
}) => {
  return (
    <div className="form-grid">
      <div className="form-field">
        <label>{t.settingsModal.appearance.language}</label>
        <select
          value={draft.language || 'zh-TW'}
          onChange={(e) =>
            onApplyDraft({ ...draft, language: e.target.value as AppLanguage })
          }
        >
          <option value="zh-TW">繁體中文 (zh-TW)</option>
          <option value="en">English (en)</option>
        </select>
      </div>
      <div className="form-field">
        <label>{t.settingsModal.appearance.fontFamily}</label>
        <input
          value={draft.fontFamily}
          onChange={(e) => onApplyDraft({ ...draft, fontFamily: e.target.value })}
        />
      </div>
      <div className="form-field">
        <label>{t.settingsModal.appearance.darkTheme}</label>
        <select
          value={selectedDarkThemeId}
          onChange={(e) =>
            onApplyDraft({
              ...draft,
              darkThemeId: e.target.value,
              themeId: e.target.value,
            })
          }
        >
          {darkThemes.map((theme) => (
            <option key={theme.id} value={theme.id}>
              {theme.name}
            </option>
          ))}
        </select>
      </div>
      <div className="form-field">
        <label>{t.settingsModal.appearance.lightTheme}</label>
        <select
          value={selectedLightThemeId}
          onChange={(e) =>
            onApplyDraft({
              ...draft,
              lightThemeId: e.target.value,
              themeId: e.target.value,
            })
          }
        >
          {lightThemes.map((theme) => (
            <option key={theme.id} value={theme.id}>
              {theme.name}
            </option>
          ))}
        </select>
      </div>
      <div className="form-field">
        <label>{t.settingsModal.appearance.fontSize}</label>
        <input
          type="number"
          min={8}
          max={32}
          value={draft.fontSize}
          onChange={(e) =>
            onApplyDraft({
              ...draft,
              fontSize: Math.min(32, Math.max(8, Number(e.target.value) || 14)),
            })
          }
        />
      </div>
      <div className="form-field">
        <label>{t.settingsModal.appearance.uiFontSize}</label>
        <input
          type="number"
          min={10}
          max={28}
          value={draft.uiFontSize ?? draft.fontSize ?? 14}
          onChange={(e) =>
            onApplyDraft({
              ...draft,
              uiFontSize: Math.min(28, Math.max(10, Number(e.target.value) || 14)),
            })
          }
        />
      </div>
      <div className="form-field">
        <label>{t.settingsModal.appearance.lineHeight}</label>
        <input
          type="number"
          step={0.05}
          min={1}
          max={2}
          value={draft.lineHeight}
          onChange={(e) =>
            onApplyDraft({ ...draft, lineHeight: Number(e.target.value) || 1.25 })
          }
        />
      </div>
      <div className="form-field">
        <label>{t.settingsModal.appearance.scrollback}</label>
        <input
          type="number"
          min={500}
          max={100000}
          value={draft.scrollback}
          onChange={(e) =>
            onApplyDraft({ ...draft, scrollback: Number(e.target.value) || 10000 })
          }
        />
      </div>
      <div className="form-field full">
        <label>{t.settingsModal.appearance.webgl}</label>
        <select
          value={draft.useWebGL ? 'true' : 'false'}
          onChange={(e) =>
            onApplyDraft({ ...draft, useWebGL: e.target.value === 'true' })
          }
        >
          <option value="true">{t.settingsModal.appearance.webglEnabled}</option>
          <option value="false">{t.settingsModal.appearance.webglDisabled}</option>
        </select>
      </div>
    </div>
  );
};
