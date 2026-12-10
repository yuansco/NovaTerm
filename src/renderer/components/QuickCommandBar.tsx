import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { GripVertical, Plus, Settings, Trash2, X } from 'lucide-react';
import { Translations } from '../../shared/i18n';
import { QuickCommandItem } from '../../shared/types';

interface QuickCommandBarProps {
  t: Translations;
  commands: QuickCommandItem[];
  fontFamily: string;
  fontSize: number;
  onExecute: (item: QuickCommandItem) => void;
  onSaveCommands: (nextCommands: QuickCommandItem[]) => Promise<void>;
  onClose: () => void;
}

function computeIdealSize(commands: QuickCommandItem[], fontSize: number): {
  width: number;
  height: number;
} {
  const maxLabelLen = commands.reduce(
    (max, item) => Math.max(max, (item.label || item.command).length),
    10,
  );
  const width = Math.min(380, Math.max(230, maxLabelLen * (fontSize * 0.65) + 64));
  const rowHeight = Math.max(30, fontSize + 20);
  const idealHeight = 46 + commands.length * rowHeight + Math.max(0, commands.length - 1) * 6 + 14;
  const maxAllowedHeight = typeof window !== 'undefined' ? window.innerHeight * 0.65 : 500;
  return {
    width: Math.round(width),
    height: Math.round(Math.min(maxAllowedHeight, Math.max(88, idealHeight))),
  };
}

export const QuickCommandBar: React.FC<QuickCommandBarProps> = ({
  t,
  commands,
  fontFamily,
  fontSize,
  onExecute,
  onSaveCommands,
  onClose,
}) => {
  const barRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ width: number; height: number }>(() =>
    computeIdealSize(commands, fontSize),
  );
  const [pos, setPos] = useState<{ top: number; left: number }>(() => {
    const initial = computeIdealSize(commands, fontSize);
    return {
      top: 46,
      left: Math.max(16, window.innerWidth - initial.width - 18),
    };
  });
  const [hasManualResize, setHasManualResize] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState<QuickCommandItem[]>([]);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const draftRef = useRef<QuickCommandItem[]>([]);
  draftRef.current = draft;
  const modalBodyRef = useRef<HTMLDivElement>(null);
  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const dragRef = useRef<{
    id: string;
    pointerOffsetY: number;
    lastClientY: number;
    dy: number;
  } | null>(null);

  React.useEffect(() => {
    if (!hasManualResize) {
      setSize(computeIdealSize(commands, fontSize));
    }
  }, [commands, fontSize, hasManualResize]);

  const startDrag = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const initialTop = pos.top;
    const initialLeft = pos.left;

    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      setPos({
        top: Math.max(40, Math.min(window.innerHeight - 60, initialTop + dy)),
        left: Math.max(8, Math.min(window.innerWidth - 180, initialLeft + dx)),
      });
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setHasManualResize(true);
    const startX = e.clientX;
    const startY = e.clientY;
    const initialW = size.width;
    const initialH = size.height;

    const onMove = (ev: MouseEvent) => {
      setSize({
        width: Math.max(180, Math.min(window.innerWidth * 0.9, initialW + (ev.clientX - startX))),
        height: Math.max(76, Math.min(window.innerHeight * 0.75, initialH + (ev.clientY - startY))),
      });
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const openEditor = () => {
    setDraft(JSON.parse(JSON.stringify(commands)) as QuickCommandItem[]);
    setIsEditing(true);
  };

  const addDraftItem = () => {
    setDraft((prev) => [
      ...prev,
      {
        id: `qc-${Date.now().toString(36)}`,
        label: 'ls -la',
        command: 'ls -la',
        appendNewline: true,
      },
    ]);
  };

  const updateDraftItem = (id: string, patch: Partial<QuickCommandItem>) => {
    setDraft((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  };

  const removeDraftItem = (id: string) => {
    setDraft((prev) => prev.filter((item) => item.id !== id));
  };

  const moveDraftItem = (fromIndex: number, toIndex: number) => {
    setDraft((prev) => {
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= prev.length ||
        toIndex >= prev.length ||
        fromIndex === toIndex
      ) {
        return prev;
      }
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  };

  useLayoutEffect(() => {
    const d = dragRef.current;
    if (!d) return;
    const rowEl = rowRefs.current.get(d.id);
    if (!rowEl) return;
    const naturalTop = rowEl.getBoundingClientRect().top - d.dy;
    const nextDy = d.lastClientY - d.pointerOffsetY - naturalTop;
    d.dy = nextDy;
    rowEl.style.transform = `translateY(${nextDy}px)`;
  }, [draft]);

  useEffect(() => {
    if (!draggedId) return;

    const handlePointerMove = (ev: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      d.lastClientY = ev.clientY;

      const bodyEl = modalBodyRef.current;
      if (bodyEl) {
        const bodyRect = bodyEl.getBoundingClientRect();
        const edgeThreshold = 42;
        if (ev.clientY < bodyRect.top + edgeThreshold) {
          bodyEl.scrollTop -= Math.max(4, Math.round((bodyRect.top + edgeThreshold - ev.clientY) * 0.35));
        } else if (ev.clientY > bodyRect.bottom - edgeThreshold) {
          bodyEl.scrollTop += Math.max(4, Math.round((ev.clientY - (bodyRect.bottom - edgeThreshold)) * 0.35));
        }
      }

      const rowEl = rowRefs.current.get(d.id);
      if (!rowEl) return;

      const naturalTop = rowEl.getBoundingClientRect().top - d.dy;
      const nextDy = ev.clientY - d.pointerOffsetY - naturalTop;
      d.dy = nextDy;
      rowEl.style.transform = `translateY(${nextDy}px)`;

      const items = draftRef.current;
      const idx = items.findIndex((item) => item.id === d.id);
      if (idx === -1) return;

      if (idx > 0) {
        const prevEl = rowRefs.current.get(items[idx - 1].id);
        if (prevEl) {
          const prevRect = prevEl.getBoundingClientRect();
          if (ev.clientY < prevRect.top + prevRect.height * 0.5) {
            moveDraftItem(idx, idx - 1);
            return;
          }
        }
      }

      if (idx < items.length - 1) {
        const nextEl = rowRefs.current.get(items[idx + 1].id);
        if (nextEl) {
          const nextRect = nextEl.getBoundingClientRect();
          if (ev.clientY > nextRect.top + nextRect.height * 0.5) {
            moveDraftItem(idx, idx + 1);
          }
        }
      }
    };

    const handlePointerUp = () => {
      const d = dragRef.current;
      if (d) {
        const rowEl = rowRefs.current.get(d.id);
        if (rowEl) {
          rowEl.style.transform = '';
        }
      }
      dragRef.current = null;
      setDraggedId(null);
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
    };
  }, [draggedId]);

  const handleSave = async () => {
    const cleaned = draft
      .filter((item) => item.command.trim() !== '')
      .map((item) => ({
        ...item,
        label: item.label.trim() || item.command.trim(),
      }));
    await onSaveCommands(cleaned);
    setIsEditing(false);
  };

  return (
    <>
      <div
        ref={barRef}
        className="quick-bar-floating"
        style={{ top: pos.top, left: pos.left, width: size.width, height: size.height }}
      >
        <div className="quick-bar-header">
          <span
            className="quick-bar-grip"
            onMouseDown={startDrag}
            title={t.quickBar.dragTitle}
          >
            <GripVertical size={17} />
          </span>

          <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <button
              className="icon-btn"
              onClick={openEditor}
              title={t.quickBar.editTitle}
            >
              <Settings size={14} />
            </button>
            <button
              className="icon-btn danger"
              onClick={onClose}
              title={t.quickBar.closeTitle}
            >
              <X size={13} />
            </button>
          </div>
        </div>

        <div className="quick-bar-buttons">
          {commands.map((item) => (
            <button
              key={item.id}
              className="quick-cmd-btn"
              style={{ fontFamily, fontSize }}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onExecute(item)}
              title={item.command}
            >
              {item.label || item.command}
            </button>
          ))}
        </div>

        <div className="quick-bar-resizer" onMouseDown={startResize} />
      </div>

      {isEditing && (
        <div className="modal-backdrop">
          <div
            className="modal-card"
            style={{ width: 640 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h2>{t.quickBar.editorTitle}</h2>
            </div>

            <div
              ref={modalBodyRef}
              className="modal-body"
              style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
            >
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button className="btn primary" onClick={addDraftItem}>
                  <Plus size={14} /> {t.quickBar.addBtn}
                </button>
              </div>

              {draft.map((item) => {
                const isDragging = draggedId === item.id;
                return (
                <div
                  key={item.id}
                  ref={(el) => {
                    if (el) {
                      rowRefs.current.set(item.id, el);
                    } else {
                      rowRefs.current.delete(item.id);
                    }
                  }}
                  style={{
                    position: 'relative',
                    zIndex: isDragging ? 10 : 1,
                    display: 'grid',
                    gridTemplateColumns: 'auto 140px 1fr auto auto',
                    gap: 8,
                    alignItems: 'center',
                    padding: 8,
                    borderRadius: 6,
                    border: isDragging
                      ? '1px solid var(--nt-accent)'
                      : '1px solid var(--nt-border-color)',
                    boxShadow: isDragging
                      ? '0 8px 20px rgba(0, 0, 0, 0.35), 0 0 0 1px var(--nt-accent)'
                      : undefined,
                    background: isDragging
                      ? 'var(--nt-surface-bg)'
                      : 'var(--nt-window-bg)',
                  }}
                >
                  <div
                    onPointerDown={(e) => {
                      if (e.button !== 0) return;
                      e.preventDefault();
                      const rowEl = rowRefs.current.get(item.id);
                      if (!rowEl) return;
                      const rect = rowEl.getBoundingClientRect();
                      dragRef.current = {
                        id: item.id,
                        pointerOffsetY: e.clientY - rect.top,
                        lastClientY: e.clientY,
                        dy: 0,
                      };
                      setDraggedId(item.id);
                      document.body.style.userSelect = 'none';
                      document.body.style.cursor = 'grabbing';
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: isDragging ? 'grabbing' : 'grab',
                      color: isDragging
                        ? 'var(--nt-accent)'
                        : 'var(--nt-text-secondary)',
                      padding: '8px 4px',
                      touchAction: 'none',
                    }}
                  >
                    <GripVertical size={15} />
                  </div>
                  <input
                    value={item.label}
                    onChange={(e) =>
                      updateDraftItem(item.id, { label: e.target.value })
                    }
                    placeholder={t.quickBar.labelPlaceholder}
                  />
                  <textarea
                    rows={3}
                    value={item.command}
                    onChange={(e) =>
                      updateDraftItem(item.id, { command: e.target.value })
                    }
                    placeholder={t.quickBar.commandPlaceholder}
                    style={{
                      resize: 'vertical',
                      fontFamily: 'monospace',
                      fontSize: 12,
                      padding: '6px 8px',
                      background: 'var(--nt-surface-bg)',
                      color: 'var(--nt-text-primary)',
                      border: '1px solid var(--nt-border-color)',
                      borderRadius: 5,
                    }}
                  />
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 4,
                      fontSize: 11,
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={item.appendNewline}
                      onChange={(e) =>
                        updateDraftItem(item.id, {
                          appendNewline: e.target.checked,
                        })
                      }
                    />
                    {t.quickBar.autoEnter}
                  </label>
                  <button
                    className="btn danger"
                    onClick={() => removeDraftItem(item.id)}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
                );
              })}
            </div>

            <div className="modal-footer">
              <button className="btn" onClick={() => setIsEditing(false)}>
                {t.quickBar.cancelBtn}
              </button>
              <button className="btn primary" onClick={() => void handleSave()}>
                {t.quickBar.saveBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
