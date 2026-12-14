import React from 'react';
import { Translations } from '../../../shared/i18n';
import { AppConfig } from '../../../shared/types';

interface LoggingTabProps {
  t: Translations;
  draft: AppConfig;
  onApplyDraft: (nextDraft: AppConfig) => void;
}

export const LoggingTab: React.FC<LoggingTabProps> = ({
  t,
  draft,
  onApplyDraft,
}) => {
  return (
    <div className="form-grid">
      <div className="form-field">
        <label>{t.settingsModal.logging.autoStart}</label>
        <select
          value={draft.logQuota.enabled ? 'true' : 'false'}
          onChange={(e) =>
            onApplyDraft({
              ...draft,
              logQuota: {
                ...draft.logQuota,
                enabled: e.target.value === 'true',
              },
            })
          }
        >
          <option value="false">{t.settingsModal.logging.autoStartDisabled}</option>
          <option value="true">{t.settingsModal.logging.autoStartEnabled}</option>
        </select>
      </div>
      <div className="form-field">
        <label>{t.settingsModal.logging.stripAnsi}</label>
        <select
          value={draft.logQuota.stripAnsi ? 'true' : 'false'}
          onChange={(e) =>
            onApplyDraft({
              ...draft,
              logQuota: {
                ...draft.logQuota,
                stripAnsi: e.target.value === 'true',
              },
            })
          }
        >
          <option value="true">{t.settingsModal.logging.stripAnsiYes}</option>
          <option value="false">{t.settingsModal.logging.stripAnsiNo}</option>
        </select>
      </div>
      <div className="form-field">
        <label>{t.settingsModal.logging.maxSizeMB}</label>
        <input
          type="number"
          min={1}
          max={1024}
          value={draft.logQuota.maxFileSizeMB}
          onChange={(e) =>
            onApplyDraft({
              ...draft,
              logQuota: {
                ...draft.logQuota,
                maxFileSizeMB: Number(e.target.value) || 10,
              },
            })
          }
        />
      </div>
      <div className="form-field">
        <label>{t.settingsModal.logging.maxLines}</label>
        <input
          type="number"
          min={100}
          max={10000000}
          value={draft.logQuota.maxLines}
          onChange={(e) =>
            onApplyDraft({
              ...draft,
              logQuota: {
                ...draft.logQuota,
                maxLines: Number(e.target.value) || 100000,
              },
            })
          }
        />
      </div>
      <div className="form-field">
        <label>{t.settingsModal.logging.maxRotated}</label>
        <input
          type="number"
          min={1}
          max={50}
          value={draft.logQuota.maxRotatedFiles}
          onChange={(e) =>
            onApplyDraft({
              ...draft,
              logQuota: {
                ...draft.logQuota,
                maxRotatedFiles: Number(e.target.value) || 5,
              },
            })
          }
        />
      </div>
      <div className="form-field">
        <label>{t.settingsModal.logging.logDir}</label>
        <input
          value={draft.logQuota.logDirectory}
          onChange={(e) =>
            onApplyDraft({
              ...draft,
              logQuota: {
                ...draft.logQuota,
                logDirectory: e.target.value,
              },
            })
          }
        />
      </div>
    </div>
  );
};
