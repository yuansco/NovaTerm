import React, { useEffect, useState } from 'react';
import { Check, Download, ExternalLink, Loader2, RefreshCw, Sparkles, Terminal } from 'lucide-react';
import { Translations } from '../../../shared/i18n';
import { UpdateCheckResult, UpdateProgressEvent } from '../../../shared/types';

interface AboutTabProps {
  t: Translations;
}

export const AboutTab: React.FC<AboutTabProps> = ({ t }) => {
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);
  const [updateSuccessMsg, setUpdateSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    const cleanup = window.novaTerm.updater.onProgress((p: UpdateProgressEvent) => {
      setDownloadProgress(p.percent);
    });
    return cleanup;
  }, []);

  const handleCheckForUpdates = async () => {
    setCheckingUpdate(true);
    setUpdateError(null);
    setUpdateSuccessMsg(null);
    try {
      const result = await window.novaTerm.updater.checkForUpdates();
      setUpdateInfo(result);
    } catch (err) {
      setUpdateError(err instanceof Error ? err.message : String(err));
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleDownloadAndInstall = async () => {
    if (!updateInfo?.downloadUrl) {
      setUpdateError(t.settingsModal.updater.noAssetFound);
      return;
    }
    setIsUpdating(true);
    setUpdateError(null);
    setUpdateSuccessMsg(null);
    setDownloadProgress(0);
    try {
      const res = await window.novaTerm.updater.downloadAndInstall(
        updateInfo.downloadUrl,
        updateInfo.fileName || '',
      );
      if (res.success) {
        setUpdateSuccessMsg(res.message || t.settingsModal.updater.updateReadyRestart);
      } else {
        setUpdateError(res.message || 'Unknown error');
      }
    } catch (err) {
      setUpdateError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          padding: 14,
          borderRadius: 8,
          border: '1px solid var(--nt-border-color)',
          background: 'var(--nt-window-bg)',
        }}
      >
        <div
          style={{
            width: 44,
            height: 44,
            borderRadius: 10,
            background: 'var(--nt-accent-color)',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <Terminal size={24} />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 16, fontWeight: 700 }}>NovaTerm</div>
          <div style={{ fontSize: 12, color: 'var(--nt-text-secondary)', marginTop: 2 }}>
            {t.settingsModal.about.subtitle}
          </div>
        </div>
        <button
          className="btn"
          onClick={() => void handleCheckForUpdates()}
          disabled={checkingUpdate || isUpdating}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}
        >
          {checkingUpdate ? (
            <Loader2 size={14} className="spin" />
          ) : (
            <RefreshCw size={14} />
          )}
          <span>
            {checkingUpdate
              ? t.settingsModal.updater.checkingForUpdates
              : t.settingsModal.updater.checkForUpdates}
          </span>
        </button>
      </div>

      {(updateInfo || updateError || isUpdating || updateSuccessMsg) && (
        <div
          style={{
            padding: 12,
            borderRadius: 8,
            border: '1px solid var(--nt-border-color)',
            background: 'var(--nt-window-bg)',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          {updateError && (
            <div style={{ fontSize: 12, color: 'var(--nt-danger-color)' }}>
              {t.settingsModal.updater.updateFailed} {updateError}
            </div>
          )}

          {updateSuccessMsg && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 12,
                color: 'var(--nt-success-color)',
              }}
            >
              <Check size={14} />
              <span>{updateSuccessMsg}</span>
            </div>
          )}

          {updateInfo && !updateInfo.hasUpdate && !updateError && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 12,
                color: 'var(--nt-success-color)',
              }}
            >
              <Check size={14} />
              <span>
                {t.settingsModal.updater.upToDate} (v{updateInfo.currentVersion})
              </span>
            </div>
          )}

          {updateInfo && updateInfo.hasUpdate && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                <Sparkles size={15} style={{ color: 'var(--nt-accent-color)' }} />
                <span>
                  {t.settingsModal.updater.updateAvailable}{' '}
                  <strong>v{updateInfo.latestVersion}</strong>
                </span>
                {updateInfo.fileName && (
                  <span style={{ fontSize: 12, color: 'var(--nt-text-secondary)' }}>
                    ({updateInfo.fileName})
                  </span>
                )}
              </div>
              <button
                className="btn primary"
                onClick={() => void handleDownloadAndInstall()}
                disabled={isUpdating || !updateInfo.downloadUrl}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                {isUpdating ? (
                  <Loader2 size={14} className="spin" />
                ) : (
                  <Download size={14} />
                )}
                <span>
                  {isUpdating
                    ? t.settingsModal.updater.downloadingUpdate
                    : t.settingsModal.updater.downloadAndInstall}
                </span>
              </button>
            </div>
          )}

          {isUpdating && downloadProgress !== null && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div
                style={{
                  height: 6,
                  width: '100%',
                  borderRadius: 999,
                  background: 'var(--nt-border-color)',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    height: '100%',
                    width: `${Math.min(100, Math.max(0, downloadProgress))}%`,
                    background: 'var(--nt-accent-color)',
                    transition: 'width 150ms ease',
                  }}
                />
              </div>
              <div
                style={{
                  fontSize: 11,
                  color: 'var(--nt-text-secondary)',
                  textAlign: 'right',
                }}
              >
                {downloadProgress}%
              </div>
            </div>
          )}
        </div>
      )}

      <p style={{ margin: 0, lineHeight: 1.6, color: 'var(--nt-text-primary)' }}>
        {t.settingsModal.about.description}
      </p>

      <div
        style={{
          padding: 12,
          borderRadius: 8,
          border: '1px solid var(--nt-border-color)',
          background: 'var(--nt-window-bg)',
        }}
      >
        <div style={{ fontWeight: 600, marginBottom: 8 }}>
          {t.settingsModal.about.featuresTitle}
        </div>
        <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7, color: 'var(--nt-text-secondary)' }}>
          {t.settingsModal.about.features.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>

      <div style={{ fontSize: 12, color: 'var(--nt-text-secondary)' }}>
        {t.settingsModal.about.techStack}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ fontSize: 12, color: 'var(--nt-text-secondary)' }}>
          {t.settingsModal.about.repoLabel}:
        </span>
        <a
          href="https://github.com/yuansco/NovaTerm"
          target="_blank"
          rel="noreferrer"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            color: 'var(--nt-accent-color)',
            textDecoration: 'none',
            fontWeight: 500,
          }}
        >
          https://github.com/yuansco/NovaTerm <ExternalLink size={13} />
        </a>
      </div>
    </div>
  );
};
