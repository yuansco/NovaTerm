import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { SearchAddon } from '@xterm/addon-search';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { WebglAddon } from '@xterm/addon-webgl';
import { ChevronDown, ChevronUp, RotateCw, Search, X } from 'lucide-react';
import { Translations } from '../../shared/i18n';
import { formatKeyCombo } from '../../shared/keybindings';
import {
  AppConfig,
  KeyMacro,
  PaneLeafNode,
  SplitDirection,
  ThemeSchema,
} from '../../shared/types';
import { ContextMenu } from './ContextMenu';

interface TerminalViewProps {
  t: Translations;
  pane: PaneLeafNode;
  isActive: boolean;
  isTabVisible: boolean;
  config: AppConfig;
  theme: ThemeSchema;
  onFocus: () => void;
  onSplit: (direction: SplitDirection) => void;
  onClosePane: () => void;
  onLoggingChange: (isLogging: boolean) => void;
}

function extractFullTerminalBuffer(term: Terminal): string {
  const buffer = term.buffer.active;
  const lines: string[] = [];
  for (let i = 0; i < buffer.length; i++) {
    const line = buffer.getLine(i);
    if (line) {
      lines.push(line.translateToString(true));
    }
  }
  while (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  return lines.join('\n');
}

interface CachedTerminal {
  term: Terminal;
  fitAddon: FitAddon;
  searchAddon: SearchAddon;
  webglAddon?: WebglAddon | null;
  wrapperEl: HTMLDivElement;
  sessionState: 'idle' | 'connected' | 'disconnected' | 'error';
  onStatusChange?: (state: 'idle' | 'connected' | 'disconnected' | 'error') => void;
  dispose: () => void;
}

const terminalCache = new Map<string, CachedTerminal>();

export function disposeTerminalInstance(paneId: string): void {
  const cached = terminalCache.get(paneId);
  if (!cached) return;
  terminalCache.delete(paneId);
  cached.dispose();
}

export const TerminalView: React.FC<TerminalViewProps> = ({
  t,
  pane,
  isActive,
  isTabVisible,
  config,
  theme,
  onFocus,
  onSplit,
  onClosePane,
  onLoggingChange,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const searchAddonRef = useRef<SearchAddon | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const macrosRef = useRef<KeyMacro[]>(config.macros);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(
    null,
  );
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sessionState, setSessionState] = useState<'idle' | 'connected' | 'disconnected' | 'error'>(
    () => terminalCache.get(pane.id)?.sessionState ?? 'idle',
  );

  const statusLabel =
    sessionState === 'connected'
      ? pane.sessionConfig.type === 'ssh'
        ? t.terminal.sshConnected
        : pane.sessionConfig.type === 'serial'
          ? t.terminal.serialConnected
          : t.terminal.local
      : sessionState === 'disconnected'
        ? t.terminal.disconnected
        : sessionState === 'error'
          ? t.terminal.error
          : pane.sessionConfig.type === 'ssh'
            ? t.terminal.ssh
            : pane.sessionConfig.type === 'serial'
              ? t.terminal.serial
              : t.terminal.local;

  macrosRef.current = config.macros;

  const handleCopy = useCallback(() => {
    const term = termRef.current;
    if (!term) return;
    const text = term.hasSelection()
      ? term.getSelection()
      : extractFullTerminalBuffer(term);
    if (text) {
      void navigator.clipboard.writeText(text);
    }
    term.focus();
    requestAnimationFrame(() => {
      term.focus();
    });
  }, []);

  const handlePaste = useCallback(async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        if (termRef.current) {
          termRef.current.paste(text);
        } else {
          window.novaTerm.session.write(
            pane.id,
            text.replace(/\r\n/g, '\r').replace(/\n/g, '\r'),
          );
        }
      }
    } catch (err) {
      console.error('Clipboard paste failed:', err);
    } finally {
      termRef.current?.focus();
      requestAnimationFrame(() => {
        termRef.current?.focus();
      });
    }
  }, [pane.id]);

  const handleClear = useCallback(() => {
    const term = termRef.current;
    if (!term) return;
    term.clear();
    term.focus();
  }, []);

  const handleSaveSnapshot = useCallback(async () => {
    const term = termRef.current;
    if (!term) return;
    const fullText = extractFullTerminalBuffer(term);
    await window.novaTerm.log.saveSnapshot(pane.id, fullText);
  }, [pane.id]);

  const handleToggleContinuousLog = useCallback(async () => {
    if (pane.isLogging) {
      await window.novaTerm.log.stopContinuous(pane.id);
      onLoggingChange(false);
    } else {
      const res = await window.novaTerm.log.startContinuous(pane.id);
      if (res) {
        onLoggingChange(true);
      }
    }
  }, [pane.id, pane.isLogging, onLoggingChange]);

  // Mount xterm.js (or re-attach cached instance on split-pane tree restructure)
  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    let cached = terminalCache.get(pane.id);

    if (!cached) {
      const wrapperEl = document.createElement('div');
      wrapperEl.style.width = '100%';
      wrapperEl.style.height = '100%';

      const term = new Terminal({
        allowProposedApi: true,
        cursorBlink: true,
        smoothScrollDuration: 0,
        fontFamily: config.fontFamily,
        fontSize: config.fontSize,
        lineHeight: config.lineHeight,
        scrollback: config.scrollback,
        theme: theme.terminal,
      });

      const fitAddon = new FitAddon();
      const searchAddon = new SearchAddon();
      const webLinksAddon = new WebLinksAddon();

      term.loadAddon(fitAddon);
      term.loadAddon(searchAddon);
      term.loadAddon(webLinksAddon);

      container.appendChild(wrapperEl);
      term.open(wrapperEl);

      let initialWebglAddon: WebglAddon | null = null;
      if (config.useWebGL) {
        try {
          initialWebglAddon = new WebglAddon();
          initialWebglAddon.onContextLoss(() => {
            initialWebglAddon?.dispose();
            const currentCached = terminalCache.get(pane.id);
            if (currentCached) currentCached.webglAddon = null;
          });
          term.loadAddon(initialWebglAddon);
        } catch {
          initialWebglAddon = null;
          // Fallback to standard canvas/DOM renderer
        }
      }

      fitAddon.fit();

      term.attachCustomKeyEventHandler((e: KeyboardEvent) => {
        if (e.type !== 'keydown') return true;

        if (e.ctrlKey && e.shiftKey && e.key.toUpperCase() === 'C') {
          e.preventDefault();
          handleCopy();
          return false;
        }
        if (e.ctrlKey && e.shiftKey && e.key.toUpperCase() === 'V') {
          e.preventDefault();
          void handlePaste();
          return false;
        }
        if (e.ctrlKey && e.shiftKey && e.key.toUpperCase() === 'F') {
          e.preventDefault();
          setShowSearch(true);
          requestAnimationFrame(() => {
            searchInputRef.current?.focus();
            searchInputRef.current?.select();
          });
          return false;
        }

        const combo = formatKeyCombo(e);
        const matchedMacro = macrosRef.current.find(
          (m) => m.shortcut.toLowerCase() === combo.toLowerCase(),
        );
        if (matchedMacro) {
          e.preventDefault();
          const normalized = matchedMacro.command.replace(/\r\n/g, '\r').replace(/\n/g, '\r');
          const suffix = matchedMacro.appendNewline ? '\r' : '';
          window.novaTerm.session.write(pane.id, `${normalized}${suffix}`);
          return false;
        }

        return true;
      });

      const newCached: CachedTerminal = {
        term,
        fitAddon,
        searchAddon,
        webglAddon: initialWebglAddon,
        wrapperEl,
        sessionState: 'idle',
        dispose: () => {},
      };

      const unsubscribeData = window.novaTerm.session.onData(pane.id, (data) => {
        term.write(data);
      });

      const unsubscribeStatus = window.novaTerm.session.onStatus((event) => {
        if (event.paneId === pane.id) {
          const nextState =
            event.status === 'connected'
              ? 'connected'
              : event.status === 'disconnected'
                ? 'disconnected'
                : 'error';
          newCached.sessionState = nextState;
          newCached.onStatusChange?.(nextState);
        }
      });

      const disposeInput = term.onData((data) => {
        window.novaTerm.session.write(pane.id, data);
      });

      newCached.dispose = () => {
        disposeInput.dispose();
        unsubscribeData();
        unsubscribeStatus();
        try {
          newCached.webglAddon?.dispose();
        } catch {
          // ignore dispose error
        }
        newCached.webglAddon = null;
        term.dispose();
        wrapperEl.remove();
      };

      terminalCache.set(pane.id, newCached);
      cached = newCached;

      void window.novaTerm.session.create({
        paneId: pane.id,
        cols: term.cols,
        rows: term.rows,
        config: pane.sessionConfig,
      });

      void window.novaTerm.log.getStatus(pane.id).then((active) => {
        onLoggingChange(active);
      });
    } else {
      container.appendChild(cached.wrapperEl);
      cached.fitAddon.fit();
      window.novaTerm.session.resize(pane.id, cached.term.cols, cached.term.rows);
    }

    termRef.current = cached.term;
    fitAddonRef.current = cached.fitAddon;
    searchAddonRef.current = cached.searchAddon;
    cached.onStatusChange = setSessionState;
    setSessionState(cached.sessionState);

    let resizeRaf: number | null = null;
    let lastCols = cached.term.cols;
    let lastRows = cached.term.rows;

    const resizeObserver = new ResizeObserver(() => {
      if (!container || container.clientWidth === 0 || container.clientHeight === 0) {
        return;
      }
      if (resizeRaf !== null) return;
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = null;
        if (!container || !cached || container.clientWidth === 0 || container.clientHeight === 0) {
          return;
        }
        try {
          cached.fitAddon.fit();
          const { cols, rows } = cached.term;
          if (cols > 0 && rows > 0 && (cols !== lastCols || rows !== lastRows)) {
            lastCols = cols;
            lastRows = rows;
            window.novaTerm.session.resize(pane.id, cols, rows);
          }
        } catch {
          // Ignore transient resize errors while hidden
        }
      });
    });
    resizeObserver.observe(container);

    return () => {
      if (resizeRaf !== null) {
        cancelAnimationFrame(resizeRaf);
        resizeRaf = null;
      }
      resizeObserver.disconnect();
      if (cached) {
        cached.onStatusChange = undefined;
      }
      termRef.current = null;
      fitAddonRef.current = null;
      searchAddonRef.current = null;
    };
    // Intentionally mount/reattach session per pane.id
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pane.id]);

  // Dynamic 24-bit theme, font & WebGL/GPU acceleration updates without recreating session
  useEffect(() => {
    const cached = terminalCache.get(pane.id);
    const term = termRef.current;
    if (!term || !cached) return;
    term.options.theme = theme.terminal;
    term.options.fontFamily = config.fontFamily;
    term.options.fontSize = config.fontSize;
    term.options.lineHeight = config.lineHeight;
    term.options.scrollback = config.scrollback;

    // Dynamically attach or detach WebGL hardware acceleration based on setting
    if (config.useWebGL && !cached.webglAddon) {
      try {
        const addon = new WebglAddon();
        addon.onContextLoss(() => {
          addon.dispose();
          const cur = terminalCache.get(pane.id);
          if (cur) cur.webglAddon = null;
        });
        term.loadAddon(addon);
        cached.webglAddon = addon;
      } catch {
        cached.webglAddon = null;
      }
    } else if (!config.useWebGL && cached.webglAddon) {
      try {
        cached.webglAddon.dispose();
      } catch {
        // ignore dispose error
      }
      cached.webglAddon = null;
    }

    fitAddonRef.current?.fit();
    window.novaTerm.session.resize(pane.id, term.cols, term.rows);
  }, [theme, config, pane.id]);

  // Focus & refit when pane or tab becomes active
  useEffect(() => {
    if (isActive && isTabVisible) {
      requestAnimationFrame(() => {
        fitAddonRef.current?.fit();
        termRef.current?.focus();
      });
    }
  }, [isActive, isTabVisible]);

  // Restore focus when explicitly requested (e.g. after clicking Quick Command Bar)
  useEffect(() => {
    const handleFocusPane = (event: Event) => {
      const customEvent = event as CustomEvent<{ paneId?: string }>;
      if (customEvent.detail?.paneId === pane.id) {
        requestAnimationFrame(() => {
          termRef.current?.focus();
        });
      }
    };
    window.addEventListener('novaterm:focus-pane', handleFocusPane);
    return () => {
      window.removeEventListener('novaterm:focus-pane', handleFocusPane);
    };
  }, [pane.id]);

  return (
    <div
      className={`terminal-pane ${isActive ? 'active' : ''}`}
      onMouseDown={onFocus}
      onContextMenu={(e) => {
        e.preventDefault();
        onFocus();
        termRef.current?.focus();
        setContextMenu({ x: e.clientX, y: e.clientY });
      }}
    >
      <div className="terminal-pane-header">
        <span className="terminal-pane-badge">
          {pane.isLogging && (
            <span className="logging-dot" title={t.terminal.loggingActive} />
          )}
          <span>{pane.title}</span>
          <span>•</span>
          <span>{statusLabel}</span>
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          {(sessionState === 'disconnected' || sessionState === 'error') && (
            <button
              className="icon-btn"
              onClick={(e) => {
                e.stopPropagation();
                const term = termRef.current;
                if (!term) return;
                const cached = terminalCache.get(pane.id);
                if (cached) {
                  cached.sessionState = 'idle';
                }
                setSessionState('idle');
                void window.novaTerm.session.create({
                  paneId: pane.id,
                  cols: term.cols,
                  rows: term.rows,
                  config: pane.sessionConfig,
                });
                term.focus();
              }}
              title={t.terminal.reconnect}
              style={{ padding: 2 }}
            >
              <RotateCw size={Math.max(11, Math.round((config.fontSize || 14) * 0.72))} />
            </button>
          )}
          <button
            className={`icon-btn ${showSearch ? 'active' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              setShowSearch((prev) => {
                const next = !prev;
                if (next) {
                  requestAnimationFrame(() => {
                    searchInputRef.current?.focus();
                    searchInputRef.current?.select();
                  });
                } else {
                  termRef.current?.focus();
                }
                return next;
              });
            }}
            title={t.terminal.search}
            style={{ padding: 2 }}
          >
            <Search size={Math.max(11, Math.round((config.fontSize || 14) * 0.72))} />
          </button>
          <button
            className="icon-btn danger"
            onClick={(e) => {
              e.stopPropagation();
              onClosePane();
            }}
            title={t.terminal.closePane}
            style={{ padding: 2 }}
          >
            <X size={Math.max(11, Math.round((config.fontSize || 14) * 0.75))} />
          </button>
        </div>
      </div>

      {showSearch && (
        <div
          className="terminal-search-bar"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <input
            ref={searchInputRef}
            className="terminal-search-input"
            value={searchQuery}
            placeholder={t.terminal.searchPlaceholder}
            onChange={(e) => {
              const val = e.target.value;
              setSearchQuery(val);
              if (val) {
                searchAddonRef.current?.findNext(val);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (searchQuery) {
                  if (e.shiftKey) {
                    searchAddonRef.current?.findPrevious(searchQuery);
                  } else {
                    searchAddonRef.current?.findNext(searchQuery);
                  }
                }
              } else if (e.key === 'Escape') {
                e.preventDefault();
                setShowSearch(false);
                termRef.current?.focus();
              }
            }}
          />
          <button
            className="icon-btn"
            title={t.terminal.searchPrev}
            onClick={() => {
              if (searchQuery) searchAddonRef.current?.findPrevious(searchQuery);
            }}
          >
            <ChevronUp size={14} />
          </button>
          <button
            className="icon-btn"
            title={t.terminal.searchNext}
            onClick={() => {
              if (searchQuery) searchAddonRef.current?.findNext(searchQuery);
            }}
          >
            <ChevronDown size={14} />
          </button>
          <button
            className="icon-btn"
            title={t.terminal.closeSearch}
            onClick={() => {
              setShowSearch(false);
              termRef.current?.focus();
            }}
          >
            <X size={14} />
          </button>
        </div>
      )}

      <div ref={hostRef} className="terminal-xterm-host" />

      {contextMenu && (
        <ContextMenu
          t={t}
          x={contextMenu.x}
          y={contextMenu.y}
          hasSelection={Boolean(termRef.current?.hasSelection())}
          isLogging={Boolean(pane.isLogging)}
          onCopy={handleCopy}
          onPaste={() => void handlePaste()}
          onClear={handleClear}
          onSaveSnapshot={() => void handleSaveSnapshot()}
          onToggleContinuousLog={() => void handleToggleContinuousLog()}
          onSplit={onSplit}
          onClosePane={onClosePane}
          onClose={() => {
            setContextMenu(null);
            termRef.current?.focus();
            requestAnimationFrame(() => {
              termRef.current?.focus();
            });
          }}
        />
      )}
    </div>
  );
};
