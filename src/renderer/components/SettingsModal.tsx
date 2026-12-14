import React, { useEffect, useMemo, useState } from 'react';
import { Settings, X } from 'lucide-react';
import { getTranslations } from '../../shared/i18n';
import { BUILTIN_THEMES, resolveTheme } from '../../shared/themes';
import { AppConfig, TabState } from '../../shared/types';
import { AboutTab } from './settings/AboutTab';
import { AppearanceTab } from './settings/AppearanceTab';
import { AutoCommandsTab } from './settings/AutoCommandsTab';
import { BackupTab } from './settings/BackupTab';
import { LoggingTab } from './settings/LoggingTab';
import { MacrosTab } from './settings/MacrosTab';

interface SettingsModalProps {
  config: AppConfig;
  tabs: TabState[];
  activeTabId: string;
  onSave: (nextConfig: AppConfig) => Promise<void>;
  onExportJson: () => Promise<{ filePath: string } | null>;
  onImportJson: () => Promise<unknown>;
  onClose: () => void;
}

type SettingsTab = 'appearance' | 'macros' | 'autocommands' | 'logging' | 'backup' | 'about';

export const SettingsModal: React.FC<SettingsModalProps> = ({
  config,
  tabs,
  activeTabId,
  onSave,
  onExportJson,
  onImportJson,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>('appearance');
  const [draft, setDraft] = useState<AppConfig>(() =>
    JSON.parse(JSON.stringify(config)) as AppConfig,
  );
  const [statusMessage, setStatusMessage] = useState<string>('');

  // Live preview of selected language inside the modal!
  const t = useMemo(() => getTranslations(draft.language), [draft.language]);
  const allThemes = [...BUILTIN_THEMES, ...draft.customThemes];
  const darkThemes = allThemes.filter((theme) => theme.isDark);
  const lightThemes = allThemes.filter((theme) => !theme.isDark);
  const activeThemeObj = resolveTheme(draft.themeId, draft.customThemes);
  const selectedDarkThemeId =
    draft.darkThemeId && darkThemes.some((theme) => theme.id === draft.darkThemeId)
      ? draft.darkThemeId
      : activeThemeObj.isDark
        ? activeThemeObj.id
        : darkThemes[0]?.id ?? 'one-dark';
  const selectedLightThemeId =
    draft.lightThemeId && lightThemes.some((theme) => theme.id === draft.lightThemeId)
      ? draft.lightThemeId
      : !activeThemeObj.isDark
        ? activeThemeObj.id
        : lightThemes[0]?.id ?? 'github-light';

  const jsonPreview = useMemo(() => {
    const previewPayload: AppConfig = {
      ...draft,
      sshProfiles: draft.sshProfiles.map((p) => ({
        ...p,
        password: undefined,
        passphrase: undefined,
      })),
      workspaceSnapshot: {
        tabs,
        activeTabId,
      },
    };
    return JSON.stringify(previewPayload, null, 2);
  }, [draft, tabs, activeTabId]);

  useEffect(() => {
    setDraft((prev) => ({
      ...prev,
      fontSize: config.fontSize,
      uiFontSize: config.uiFontSize,
    }));
  }, [config.fontSize, config.uiFontSize]);

  const applyDraft = (nextDraft: AppConfig) => {
    setDraft(nextDraft);
    void onSave(nextDraft);
  };

  const handleSave = async () => {
    await onSave(draft);
    setStatusMessage(t.settingsModal.savedMsg);
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Settings size={16} /> {t.settingsModal.title}
          </h2>
          <button className="icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            gap: 6,
            padding: '10px 16px',
            borderBottom: '1px solid var(--nt-border-color)',
            background: 'var(--nt-window-bg)',
            flexWrap: 'wrap',
          }}
        >
          {(
            [
              ['appearance', t.settingsModal.tabs.appearance],
              ['macros', t.settingsModal.tabs.macros],
              ['autocommands', t.settingsModal.tabs.autocommands],
              ['logging', t.settingsModal.tabs.logging],
              ['backup', t.settingsModal.tabs.backup],
              ['about', t.settingsModal.tabs.about],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              className={`btn ${activeTab === id ? 'primary' : ''}`}
              onClick={() => setActiveTab(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="modal-body">
          {activeTab === 'appearance' && (
            <AppearanceTab
              t={t}
              draft={draft}
              darkThemes={darkThemes}
              lightThemes={lightThemes}
              selectedDarkThemeId={selectedDarkThemeId}
              selectedLightThemeId={selectedLightThemeId}
              onApplyDraft={applyDraft}
            />
          )}

          {activeTab === 'macros' && (
            <MacrosTab t={t} draft={draft} onApplyDraft={applyDraft} />
          )}

          {activeTab === 'autocommands' && (
            <AutoCommandsTab t={t} draft={draft} onApplyDraft={applyDraft} />
          )}

          {activeTab === 'logging' && (
            <LoggingTab t={t} draft={draft} onApplyDraft={applyDraft} />
          )}

          {activeTab === 'backup' && (
            <BackupTab
              t={t}
              jsonPreview={jsonPreview}
              statusMessage={statusMessage}
              onExportJson={onExportJson}
              onImportJson={onImportJson}
              onSetStatusMessage={setStatusMessage}
              onClose={onClose}
            />
          )}

          {activeTab === 'about' && <AboutTab t={t} />}
        </div>

        <div className="modal-footer">
          <button className="btn" onClick={onClose}>
            {t.settingsModal.cancel}
          </button>
          <button className="btn primary" onClick={() => void handleSave()}>
            {t.settingsModal.save}
          </button>
        </div>
      </div>
    </div>
  );
};
