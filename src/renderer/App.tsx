import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getTranslations } from '../shared/i18n';
import { BUILTIN_THEMES, resolveTheme } from '../shared/themes';
import { QuickCommandItem } from '../shared/types';
import { QuickCommandBar } from './components/QuickCommandBar';
import { SerialManagerModal } from './components/SerialManagerModal';
import { SettingsModal } from './components/SettingsModal';
import { SplitPaneContainer } from './components/SplitPaneContainer';
import { SshManagerModal } from './components/SshManagerModal';
import { TabBar } from './components/TabBar';
import { useWorkspaceStore } from './store/useWorkspaceStore';

export const App: React.FC = () => {
  const {
    isLoaded,
    tabs,
    activeTabId,
    config,
    sshProfiles,
    serialProfiles,
    setActiveTabId,
    addLocalTab,
    addSshTab,
    addSerialTab,
    closeTab,
    renameTab,
    reorderTabs,
    splitActivePane,
    closePane,
    setActivePane,
    focusAdjacentPane,
    resizePaneRatio,
    resizeActivePaneByDelta,
    setPaneLogging,
    updateConfig,
    upsertSshProfile,
    deleteSshProfile,
    upsertSerialProfile,
    deleteSerialProfile,
    exportConfig,
    importConfig,
  } = useWorkspaceStore();

  const [showSshModal, setShowSshModal] = useState(false);
  const [showSerialModal, setShowSerialModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const configRef = useRef(config);
  configRef.current = config;
  const tabsRef = useRef(tabs);
  tabsRef.current = tabs;
  const activeTabIdRef = useRef(activeTabId);
  activeTabIdRef.current = activeTabId;
  const isModalOpenRef = useRef(false);
  isModalOpenRef.current = showSshModal || showSerialModal || showSettingsModal;
  const uiFontSize = config?.uiFontSize ?? config?.fontSize ?? 14;

  const isQuickBarOpen = config?.showQuickCommandBar ?? true;
  const quickCommands: QuickCommandItem[] = useMemo(() => {
    if (config?.quickCommands && config.quickCommands.length > 0) {
      return config.quickCommands;
    }
    return [
      {
        id: 'qc-uname',
        label: 'uname -a',
        command: 'uname -a',
        appendNewline: true,
      },
    ];
  }, [config?.quickCommands]);

  const handleToggleQuickBar = () => {
    if (!config) return;
    void updateConfig({
      ...config,
      showQuickCommandBar: !isQuickBarOpen,
    });
  };

  const handleExecuteQuickCommand = (item: QuickCommandItem) => {
    const activeTab = tabs.find((tab) => tab.id === activeTabId);
    if (!activeTab) return;
    const normalized = item.command.replace(/\r\n/g, '\r').replace(/\n/g, '\r');
    const suffix = item.appendNewline ? '\r' : '';
    window.novaTerm.session.write(
      activeTab.activePaneId,
      `${normalized}${suffix}`,
    );
    window.dispatchEvent(
      new CustomEvent('novaterm:focus-pane', {
        detail: { paneId: activeTab.activePaneId },
      }),
    );
  };

  const handleSaveQuickCommands = async (nextCommands: QuickCommandItem[]) => {
    if (!config) return;
    await updateConfig({
      ...config,
      quickCommands: nextCommands,
    });
  };

  const t = useMemo(() => getTranslations(config?.language), [config?.language]);

  const activeTheme = useMemo(() => {
    if (!config) return resolveTheme('one-dark');
    return resolveTheme(config.themeId, config.customThemes);
  }, [config]);

  const handleToggleThemeMode = () => {
    if (!config) return;
    const allThemes = [...BUILTIN_THEMES, ...config.customThemes];
    const darkThemes = allThemes.filter((theme) => theme.isDark);
    const lightThemes = allThemes.filter((theme) => !theme.isDark);
    const targetDarkId =
      config.darkThemeId && darkThemes.some((theme) => theme.id === config.darkThemeId)
        ? config.darkThemeId
        : darkThemes[0]?.id ?? 'one-dark';
    const targetLightId =
      config.lightThemeId && lightThemes.some((theme) => theme.id === config.lightThemeId)
        ? config.lightThemeId
        : lightThemes[0]?.id ?? 'github-light';
    const nextThemeId = activeTheme.isDark ? targetLightId : targetDarkId;
    void updateConfig({
      ...config,
      themeId: nextThemeId,
      darkThemeId: targetDarkId,
      lightThemeId: targetLightId,
    });
  };

  // Apply dynamic UI theme CSS variables & custom CSS
  useEffect(() => {
    const root = document.documentElement.style;
    const { ui } = activeTheme;
    root.setProperty('--nt-window-bg', ui.windowBg);
    root.setProperty('--nt-tab-bar-bg', ui.tabBarBg);
    root.setProperty('--nt-tab-active-bg', ui.tabActiveBg);
    root.setProperty('--nt-tab-hover-bg', ui.tabHoverBg);
    root.setProperty('--nt-surface-bg', ui.surfaceBg);
    root.setProperty('--nt-border-color', ui.borderColor);
    root.setProperty('--nt-splitter-color', ui.splitterColor);
    root.setProperty('--nt-accent-color', ui.accentColor);
    root.setProperty('--nt-text-primary', ui.textPrimary);
    root.setProperty('--nt-text-secondary', ui.textSecondary);
    root.setProperty('--nt-danger-color', ui.dangerColor);
    root.setProperty('--nt-success-color', ui.successColor);

    const fs = uiFontSize;
    const tabFontSize = Math.max(12, fs);
    const paneHeaderFontSize = Math.max(11, fs - 2);
    root.setProperty('--nt-font-size', `${fs}px`);
    root.setProperty('--nt-ui-font-size', `${Math.max(11, fs - 1)}px`);
    root.setProperty('--nt-ui-small-font-size', `${Math.max(10, fs - 2)}px`);
    root.setProperty('--nt-ui-xs-font-size', `${Math.max(10, fs - 3)}px`);
    root.setProperty('--nt-tab-font-size', `${tabFontSize}px`);
    root.setProperty('--nt-tab-bar-height', `${Math.max(38, tabFontSize + 22)}px`);
    root.setProperty('--nt-tab-item-height', `${Math.max(32, tabFontSize + 16)}px`);
    root.setProperty('--nt-tab-item-max-width', `${Math.max(210, tabFontSize * 15)}px`);
    root.setProperty('--nt-pane-header-font-size', `${paneHeaderFontSize}px`);
    root.setProperty('--nt-pane-header-height', `${Math.max(22, paneHeaderFontSize + 11)}px`);

    let styleEl = document.getElementById('novaterm-custom-css') as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'novaterm-custom-css';
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = activeTheme.customCss ?? '';
  }, [activeTheme, uiFontSize]);

  // Ctrl+Wheel adjusts terminal font size; Ctrl+Alt+Wheel adjusts UI font size
  useEffect(() => {
    const handleWheel = (e: WheelEvent) => {
      if (!e.ctrlKey || e.shiftKey || e.deltaY === 0) return;
      const current = configRef.current;
      if (!current) return;

      e.preventDefault();
      e.stopPropagation();

      const delta = e.deltaY < 0 ? 1 : -1;
      if (e.altKey) {
        const curUi = current.uiFontSize ?? current.fontSize ?? 14;
        const nextUi = Math.min(28, Math.max(10, curUi + delta));
        if (nextUi !== curUi) {
          const nextConfig = { ...current, uiFontSize: nextUi };
          configRef.current = nextConfig;
          void updateConfig(nextConfig);
        }
      } else {
        const curTerm = current.fontSize ?? 14;
        const nextTerm = Math.min(32, Math.max(8, curTerm + delta));
        if (nextTerm !== curTerm) {
          const nextConfig = { ...current, fontSize: nextTerm };
          configRef.current = nextConfig;
          void updateConfig(nextConfig);
        }
      }
    };

    window.addEventListener('wheel', handleWheel, { passive: false, capture: true });
    return () => {
      window.removeEventListener('wheel', handleWheel, { capture: true });
    };
  }, [updateConfig]);

  // Global keyboard shortcuts for tabs, splits, pane focus, and resizing
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.dataset?.shortcutRecorder === 'true') {
        return;
      }
      if (e.ctrlKey && e.shiftKey && e.key.toUpperCase() === 'S') {
        e.preventDefault();
        setShowSerialModal(false);
        setShowSettingsModal(false);
        setShowSshModal((prev) => !prev);
        return;
      }
      if (e.ctrlKey && e.shiftKey && e.key.toUpperCase() === 'L') {
        e.preventDefault();
        setShowSshModal(false);
        setShowSettingsModal(false);
        setShowSerialModal((prev) => !prev);
        return;
      }
      if (isModalOpenRef.current) {
        return;
      }

      if (e.ctrlKey && e.shiftKey && e.key.toUpperCase() === 'T') {
        e.preventDefault();
        addLocalTab();
      } else if (e.ctrlKey && e.shiftKey && e.key.toUpperCase() === 'D') {
        e.preventDefault();
        void splitActivePane('vertical');
      } else if (e.ctrlKey && e.shiftKey && e.key.toUpperCase() === 'E') {
        e.preventDefault();
        void splitActivePane('horizontal');
      } else if (e.ctrlKey && e.shiftKey && e.key.toUpperCase() === 'W') {
        e.preventDefault();
        const activeTab = tabsRef.current.find((t) => t.id === activeTabIdRef.current);
        if (activeTab) {
          closePane(activeTab.id, activeTab.activePaneId);
        }
      } else if (e.altKey && !e.ctrlKey && (e.key === 'ArrowRight' || e.key === 'ArrowDown')) {
        e.preventDefault();
        focusAdjacentPane(1);
      } else if (e.altKey && !e.ctrlKey && (e.key === 'ArrowLeft' || e.key === 'ArrowUp')) {
        e.preventDefault();
        focusAdjacentPane(-1);
      } else if (e.ctrlKey && e.shiftKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        resizeActivePaneByDelta(-0.05, 'vertical');
      } else if (e.ctrlKey && e.shiftKey && e.key === 'ArrowRight') {
        e.preventDefault();
        resizeActivePaneByDelta(0.05, 'vertical');
      } else if (e.ctrlKey && e.shiftKey && e.key === 'ArrowUp') {
        e.preventDefault();
        resizeActivePaneByDelta(-0.05, 'horizontal');
      } else if (e.ctrlKey && e.shiftKey && e.key === 'ArrowDown') {
        e.preventDefault();
        resizeActivePaneByDelta(0.05, 'horizontal');
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [
    addLocalTab,
    splitActivePane,
    closePane,
    focusAdjacentPane,
    resizeActivePaneByDelta,
  ]);

  if (!isLoaded || !config) {
    return (
      <div
        className="app-shell"
        style={{ alignItems: 'center', justifyContent: 'center' }}
      >
        {t.loading}
      </div>
    );
  }

  return (
    <div className="app-shell">
      <TabBar
        t={t}
        tabs={tabs}
        activeTabId={activeTabId}
        fontSize={uiFontSize}
        onSelectTab={setActiveTabId}
        onAddTab={() => addLocalTab()}
        onCloseTab={closeTab}
        onRenameTab={renameTab}
        onReorderTabs={reorderTabs}
        onSplitPane={(dir) => splitActivePane(dir)}
        isQuickBarOpen={isQuickBarOpen}
        onToggleQuickBar={handleToggleQuickBar}
        onOpenSshManager={() => setShowSshModal(true)}
        onOpenSerialManager={() => setShowSerialModal(true)}
        isDark={activeTheme.isDark}
        onToggleThemeMode={handleToggleThemeMode}
        onOpenSettings={() => setShowSettingsModal(true)}
      />

      <main className="workspace-body">
        {tabs.map((tab) => {
          const isVisible = tab.id === activeTabId;
          return (
            <div
              key={tab.id}
              className={`tab-panel ${isVisible ? '' : 'hidden'}`}
            >
              <SplitPaneContainer
                t={t}
                node={tab.rootPane}
                activePaneId={tab.activePaneId}
                isTabVisible={isVisible}
                config={config}
                theme={activeTheme}
                onFocusPane={(paneId) => setActivePane(tab.id, paneId)}
                onSplitPane={(dir) => splitActivePane(dir)}
                onClosePane={(paneId) => closePane(tab.id, paneId)}
                onResizeRatio={(splitId, ratio) =>
                  resizePaneRatio(tab.id, splitId, ratio)
                }
                onLoggingChange={(paneId, logging) =>
                  setPaneLogging(tab.id, paneId, logging)
                }
              />
            </div>
          );
        })}
      </main>

      {isQuickBarOpen && (
        <QuickCommandBar
          t={t}
          commands={quickCommands}
          fontFamily={config.fontFamily}
          fontSize={uiFontSize}
          onExecute={handleExecuteQuickCommand}
          onSaveCommands={handleSaveQuickCommands}
          onClose={handleToggleQuickBar}
        />
      )}

      {showSshModal && (
        <SshManagerModal
          t={t}
          profiles={sshProfiles}
          onConnect={(profile) => addSshTab(profile)}
          onSaveProfile={upsertSshProfile}
          onDeleteProfile={deleteSshProfile}
          onClose={() => setShowSshModal(false)}
        />
      )}

      {showSerialModal && (
        <SerialManagerModal
          t={t}
          profiles={serialProfiles}
          onConnect={(profile) => addSerialTab(profile)}
          onSaveProfile={upsertSerialProfile}
          onDeleteProfile={deleteSerialProfile}
          onClose={() => setShowSerialModal(false)}
        />
      )}

      {showSettingsModal && (
        <SettingsModal
          config={config}
          tabs={tabs}
          activeTabId={activeTabId}
          onSave={updateConfig}
          onExportJson={exportConfig}
          onImportJson={importConfig}
          onClose={() => setShowSettingsModal(false)}
        />
      )}
    </div>
  );
};
