import React from 'react';
import { Translations } from '../../../shared/i18n';
import { AppConfig } from '../../../shared/types';

interface AutoCommandsTabProps {
  t: Translations;
  draft: AppConfig;
  onApplyDraft: (nextDraft: AppConfig) => void;
}

export const AutoCommandsTab: React.FC<AutoCommandsTabProps> = ({
  t,
  draft,
  onApplyDraft,
}) => {
  return (
    <div className="form-grid">
      <div className="form-field full">
        <label>{t.settingsModal.autoCommands.localLabel}</label>
        <input
          value={draft.autoCommands.onNewLocalTab}
          onChange={(e) =>
            onApplyDraft({
              ...draft,
              autoCommands: {
                ...draft.autoCommands,
                onNewLocalTab: e.target.value,
              },
            })
          }
          placeholder="fastfetch"
        />
      </div>
      <div className="form-field full">
        <label>{t.settingsModal.autoCommands.sshLabel}</label>
        <input
          value={draft.autoCommands.onNewSshTab}
          onChange={(e) =>
            onApplyDraft({
              ...draft,
              autoCommands: {
                ...draft.autoCommands,
                onNewSshTab: e.target.value,
              },
            })
          }
          placeholder="uname -a"
        />
      </div>
      <div className="form-field">
        <label>{t.settingsModal.autoCommands.delayLabel}</label>
        <input
          type="number"
          min={100}
          max={5000}
          value={draft.autoCommands.delayMs}
          onChange={(e) =>
            onApplyDraft({
              ...draft,
              autoCommands: {
                ...draft.autoCommands,
                delayMs: Number(e.target.value) || 350,
              },
            })
          }
        />
      </div>
    </div>
  );
};
