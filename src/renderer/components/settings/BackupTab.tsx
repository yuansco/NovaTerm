import React from 'react';
import { Copy, Download, Upload } from 'lucide-react';
import { Translations } from '../../../shared/i18n';

interface BackupTabProps {
  t: Translations;
  jsonPreview: string;
  statusMessage: string;
  onExportJson: () => Promise<{ filePath: string } | null>;
  onImportJson: () => Promise<unknown>;
  onSetStatusMessage: (msg: string) => void;
  onClose: () => void;
}

export const BackupTab: React.FC<BackupTabProps> = ({
  t,
  jsonPreview,
  statusMessage,
  onExportJson,
  onImportJson,
  onSetStatusMessage,
  onClose,
}) => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <p style={{ margin: 0, color: 'var(--nt-text-secondary)' }}>
        {t.settingsModal.backup.description}
      </p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button
          className="btn primary"
          onClick={() => {
            void onExportJson().then((res) => {
              if (res) {
                onSetStatusMessage(`${t.settingsModal.backup.exportedMsg}${res.filePath}`);
              }
            });
          }}
        >
          <Download size={14} /> {t.settingsModal.backup.exportBtn}
        </button>
        <button
          className="btn"
          onClick={() => {
            void onImportJson().then((res) => {
              if (res) {
                onSetStatusMessage(t.settingsModal.backup.importedMsg);
                onClose();
              }
            });
          }}
        >
          <Upload size={14} /> {t.settingsModal.backup.importBtn}
        </button>
        <button
          className="btn"
          onClick={() => {
            void navigator.clipboard.writeText(jsonPreview).then(() => {
              onSetStatusMessage(t.settingsModal.backup.copiedMsg);
            });
          }}
        >
          <Copy size={14} /> {t.settingsModal.backup.copyBtn}
        </button>
      </div>
      {statusMessage && (
        <div style={{ color: 'var(--nt-success-color)', fontSize: 12 }}>
          {statusMessage}
        </div>
      )}
      <div className="form-field">
        <label>{t.settingsModal.backup.previewLabel}</label>
        <textarea
          className="json-preview-box"
          readOnly
          value={jsonPreview}
          spellCheck={false}
        />
      </div>
    </div>
  );
};
