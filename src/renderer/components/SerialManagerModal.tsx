import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Cable, Play, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { formatProfileCategory, Translations } from '../../shared/i18n';
import {
  SerialFlowControl,
  SerialParity,
  SerialPortInfo,
  SerialProfile,
} from '../../shared/types';

interface SerialManagerModalProps {
  t: Translations;
  profiles: SerialProfile[];
  onConnect: (profile: SerialProfile) => void;
  onSaveProfile: (profile: SerialProfile) => Promise<void>;
  onDeleteProfile: (profileId: string) => Promise<void>;
  onClose: () => void;
}

const BAUD_RATES = [9600, 19200, 38400, 57600, 115200, 230400, 460800, 921600, 1500000, 2000000];

function emptyDraft(defaultCategory: string, defaultPortPath = ''): SerialProfile {
  return {
    id: `serial-${Date.now().toString(36)}`,
    name: '',
    category: defaultCategory,
    path: defaultPortPath,
    baudRate: 115200,
    dataBits: 8,
    stopBits: 1,
    parity: 'none',
    flowControl: 'none',
    localEcho: false,
    autoCommand: '',
  };
}

export const SerialManagerModal: React.FC<SerialManagerModalProps> = ({
  t,
  profiles,
  onConnect,
  onSaveProfile,
  onDeleteProfile,
  onClose,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('__ALL__');
  const [draft, setDraft] = useState<SerialProfile | null>(null);
  const [availablePorts, setAvailablePorts] = useState<SerialPortInfo[]>([]);
  const [scanningPorts, setScanningPorts] = useState(false);

  const refreshPorts = useCallback(async () => {
    setScanningPorts(true);
    try {
      const ports = await window.novaTerm.serial.listPorts();
      setAvailablePorts(ports);
    } finally {
      setScanningPorts(false);
    }
  }, []);

  useEffect(() => {
    void refreshPorts();
  }, [refreshPorts]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const p of profiles) {
      set.add(formatProfileCategory(p.category, t.serialModal.defaultCategory));
    }
    return ['__ALL__', ...Array.from(set)];
  }, [profiles, t.serialModal.defaultCategory]);

  const filtered = useMemo(() => {
    if (selectedCategory === '__ALL__') return profiles;
    return profiles.filter(
      (p) =>
        formatProfileCategory(p.category, t.serialModal.defaultCategory) ===
        selectedCategory,
    );
  }, [profiles, selectedCategory, t.serialModal.defaultCategory]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft || !draft.path.trim()) return;
    await onSaveProfile({
      ...draft,
      path: draft.path.trim(),
      name: draft.name.trim() || `${draft.path.trim()} (${draft.baudRate})`,
      category: draft.category.trim() || t.serialModal.defaultCategory,
      baudRate: Number(draft.baudRate) || 115200,
    });
    setDraft(null);
  };

  const isKnownDetectedPort =
    draft !== null && availablePorts.some((p) => p.path === draft.path);

  return (
    <div className="modal-backdrop">
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Cable size={16} /> {t.serialModal.title}
          </h2>
          <button className="icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {categories.map((cat) => (
                <button
                  key={cat}
                  className={`btn ${selectedCategory === cat ? 'primary' : ''}`}
                  onClick={() => setSelectedCategory(cat)}
                >
                  {cat === '__ALL__' ? t.serialModal.allCategories : cat}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                className="btn"
                onClick={() => void refreshPorts()}
                disabled={scanningPorts}
                title={t.serialModal.refreshPorts}
              >
                <RefreshCw size={14} className={scanningPorts ? 'spin' : ''} />{' '}
                {t.serialModal.refreshPorts}
              </button>
              <button
                className="btn primary"
                onClick={() =>
                  setDraft(
                    emptyDraft(
                      t.serialModal.defaultCategory,
                      availablePorts[0]?.path ?? '',
                    ),
                  )
                }
              >
                <Plus size={14} /> {t.serialModal.newProfile}
              </button>
            </div>
          </div>

          {draft && (
            <form
              onSubmit={(e) => void handleSave(e)}
              style={{
                padding: 12,
                border: '1px solid var(--nt-border-color)',
                borderRadius: 8,
                background: 'var(--nt-window-bg)',
              }}
            >
              <div className="form-grid">
                <div className="form-field">
                  <label>{t.serialModal.profileName}</label>
                  <input
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    placeholder={t.serialModal.profileNamePlaceholder}
                  />
                </div>
                <div className="form-field">
                  <label>{t.serialModal.category}</label>
                  <input
                    value={draft.category}
                    onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                    placeholder={t.serialModal.categoryPlaceholder}
                  />
                </div>

                <div className="form-field full">
                  <label>{t.serialModal.port}</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {availablePorts.length > 0 && (
                      <select
                        value={isKnownDetectedPort ? draft.path : '__CUSTOM__'}
                        onChange={(e) => {
                          if (e.target.value !== '__CUSTOM__') {
                            setDraft({ ...draft, path: e.target.value });
                          }
                        }}
                        style={{ flex: 1 }}
                      >
                        {availablePorts.map((port) => {
                          const desc = port.friendlyName || port.manufacturer || '';
                          return (
                            <option key={port.path} value={port.path}>
                              {desc && !desc.includes(port.path)
                                ? `${port.path} — ${desc}`
                                : desc || port.path}
                            </option>
                          );
                        })}
                        <option value="__CUSTOM__">{t.serialModal.customPortOption}</option>
                      </select>
                    )}
                    <input
                      required
                      value={draft.path}
                      onChange={(e) => setDraft({ ...draft, path: e.target.value })}
                      placeholder={
                        availablePorts.length === 0
                          ? t.serialModal.noPortsDetected
                          : t.serialModal.portPlaceholder
                      }
                      style={{ flex: 1 }}
                    />
                  </div>
                </div>

                <div className="form-field">
                  <label>{t.serialModal.baudRate}</label>
                  <select
                    value={BAUD_RATES.includes(draft.baudRate) ? String(draft.baudRate) : '__CUSTOM__'}
                    onChange={(e) => {
                      if (e.target.value !== '__CUSTOM__') {
                        setDraft({ ...draft, baudRate: Number(e.target.value) });
                      }
                    }}
                  >
                    {BAUD_RATES.map((rate) => (
                      <option key={rate} value={rate}>
                        {rate}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-field">
                  <label>{t.serialModal.dataBits}</label>
                  <select
                    value={draft.dataBits}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        dataBits: Number(e.target.value) as 5 | 6 | 7 | 8,
                      })
                    }
                  >
                    <option value={8}>8</option>
                    <option value={7}>7</option>
                    <option value={6}>6</option>
                    <option value={5}>5</option>
                  </select>
                </div>

                <div className="form-field">
                  <label>{t.serialModal.stopBits}</label>
                  <select
                    value={draft.stopBits}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        stopBits: Number(e.target.value) as 1 | 1.5 | 2,
                      })
                    }
                  >
                    <option value={1}>1</option>
                    <option value={1.5}>1.5</option>
                    <option value={2}>2</option>
                  </select>
                </div>

                <div className="form-field">
                  <label>{t.serialModal.parity}</label>
                  <select
                    value={draft.parity}
                    onChange={(e) =>
                      setDraft({ ...draft, parity: e.target.value as SerialParity })
                    }
                  >
                    <option value="none">None</option>
                    <option value="even">Even</option>
                    <option value="odd">Odd</option>
                    <option value="mark">Mark</option>
                    <option value="space">Space</option>
                  </select>
                </div>

                <div className="form-field">
                  <label>{t.serialModal.flowControl}</label>
                  <select
                    value={draft.flowControl}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        flowControl: e.target.value as SerialFlowControl,
                      })
                    }
                  >
                    <option value="none">{t.serialModal.flowNone}</option>
                    <option value="rtscts">{t.serialModal.flowRtsCts}</option>
                    <option value="xonxoff">{t.serialModal.flowXonXoff}</option>
                  </select>
                </div>

                <div className="form-field" style={{ justifyContent: 'flex-end' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={Boolean(draft.localEcho)}
                      onChange={(e) => setDraft({ ...draft, localEcho: e.target.checked })}
                    />
                    <span>{t.serialModal.localEcho}</span>
                  </label>
                </div>

                <div className="form-field full">
                  <label>{t.serialModal.autoCommand}</label>
                  <input
                    value={draft.autoCommand ?? ''}
                    onChange={(e) => setDraft({ ...draft, autoCommand: e.target.value })}
                    placeholder={t.serialModal.autoCommandPlaceholder}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
                <button type="button" className="btn" onClick={() => setDraft(null)}>
                  {t.serialModal.cancel}
                </button>
                <button type="submit" className="btn primary">
                  {t.serialModal.saveProfile}
                </button>
              </div>
            </form>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {filtered.length === 0 ? (
              <div style={{ color: 'var(--nt-text-secondary)', fontSize: 12, padding: 12 }}>
                {t.serialModal.emptyList}
              </div>
            ) : (
              filtered.map((profile) => {
                const parityChar = (profile.parity || 'none')[0].toUpperCase();
                return (
                  <div
                    key={profile.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 12px',
                      borderRadius: 6,
                      border: '1px solid var(--nt-border-color)',
                      background: 'var(--nt-window-bg)',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span>{profile.name}</span>
                        <span
                          style={{
                            fontSize: 11,
                            padding: '1px 6px',
                            borderRadius: 4,
                            background: 'var(--nt-surface-bg)',
                            color: 'var(--nt-text-secondary)',
                          }}
                        >
                          {formatProfileCategory(profile.category, t.serialModal.defaultCategory)}
                        </span>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--nt-text-secondary)', marginTop: 2 }}>
                        {profile.path} • {profile.baudRate} {profile.dataBits}
                        {parityChar}
                        {profile.stopBits} • {profile.flowControl.toUpperCase()}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        className="btn primary"
                        onClick={() => {
                          onConnect(profile);
                          onClose();
                        }}
                      >
                        <Play size={13} /> {t.serialModal.connect}
                      </button>
                      <button
                        className="btn"
                        onClick={() =>
                          setDraft({
                            ...profile,
                            category: formatProfileCategory(
                              profile.category,
                              t.serialModal.defaultCategory,
                            ),
                          })
                        }
                      >
                        {t.serialModal.edit}
                      </button>
                      <button
                        className="btn danger"
                        onClick={() => void onDeleteProfile(profile.id)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn" onClick={onClose}>
            {t.serialModal.close}
          </button>
        </div>
      </div>
    </div>
  );
};
