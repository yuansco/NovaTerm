import { execFile } from 'child_process';
import fs from 'fs';
import https from 'https';
import os from 'os';
import path from 'path';
import { app, BrowserWindow, shell } from 'electron';
import {
  IPC_CHANNELS,
  UpdateCheckResult,
  UpdateInstallResult,
  UpdateProgressEvent,
} from '../../shared/types';
import { compareVersions } from '../../shared/version';

export { compareVersions };

const GITHUB_REPO = 'yuansco/NovaTerm';
const LATEST_RELEASE_API = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
const MAX_REDIRECTS = 5;

interface GitHubAsset {
  name: string;
  size: number;
  browser_download_url: string;
}

interface GitHubRelease {
  tag_name: string;
  name: string;
  body: string;
  published_at: string;
  assets: GitHubAsset[];
}

function selectAssetForPlatform(assets: GitHubAsset[]): GitHubAsset | undefined {
  if (process.platform === 'win32') {
    return (
      assets.find((a) => a.name.endsWith('.exe') && a.name.toLowerCase().includes('setup')) ??
      assets.find((a) => a.name.endsWith('.exe'))
    );
  }
  return (
    assets.find((a) => a.name.endsWith('.deb')) ??
    assets.find((a) => a.name.endsWith('.AppImage'))
  );
}

/**
 * Checks GitHub Releases for a newer version of NovaTerm.
 */
export async function checkForUpdates(): Promise<UpdateCheckResult> {
  const currentVersion = app.getVersion();
  const res = await fetch(LATEST_RELEASE_API, {
    headers: {
      'User-Agent': `NovaTerm/${currentVersion}`,
      Accept: 'application/vnd.github.v3+json',
    },
  });

  if (!res.ok) {
    throw new Error(`GitHub API returned status ${res.status}: ${res.statusText}`);
  }

  const release = (await res.json()) as GitHubRelease;
  const latestTag = release.tag_name || '';
  const hasUpdate = compareVersions(latestTag, currentVersion) > 0;
  const matchedAsset = selectAssetForPlatform(release.assets || []);

  return {
    hasUpdate,
    currentVersion,
    latestVersion: latestTag.replace(/^v/i, ''),
    releaseName: release.name || latestTag,
    releaseNotes: release.body || '',
    downloadUrl: matchedAsset?.browser_download_url,
    fileName: matchedAsset?.name,
    fileSize: matchedAsset?.size,
    publishedAt: release.published_at,
  };
}

function downloadFileWithProgress(
  url: string,
  destPath: string,
  onProgress: (progress: UpdateProgressEvent) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    function request(targetUrl: string, redirectCount: number) {
      https
        .get(
          targetUrl,
          {
            headers: {
              'User-Agent': 'NovaTerm-Updater',
            },
          },
          (res) => {
            if (
              res.statusCode &&
              res.statusCode >= 300 &&
              res.statusCode < 400 &&
              res.headers.location
            ) {
              res.resume();
              if (redirectCount >= MAX_REDIRECTS) {
                reject(new Error('Too many redirects while downloading update'));
                return;
              }
              request(res.headers.location, redirectCount + 1);
              return;
            }

            if (res.statusCode !== 200) {
              res.resume();
              reject(new Error(`Download failed with status ${res.statusCode}`));
              return;
            }

            const totalBytes = parseInt(res.headers['content-length'] || '0', 10);
            let receivedBytes = 0;
            const fileStream = fs.createWriteStream(destPath);

            res.on('data', (chunk: Buffer) => {
              receivedBytes += chunk.length;
              fileStream.write(chunk);
              const percent = totalBytes > 0 ? Math.round((receivedBytes / totalBytes) * 100) : 0;
              onProgress({
                receivedBytes,
                totalBytes,
                percent,
              });
            });

            res.on('end', () => {
              fileStream.end();
            });

            fileStream.on('finish', () => {
              resolve();
            });

            fileStream.on('error', (err) => {
              res.destroy();
              fs.unlink(destPath, () => {});
              reject(err);
            });

            res.on('error', (err) => {
              fileStream.close();
              fs.unlink(destPath, () => {});
              reject(err);
            });
          },
        )
        .on('error', (err) => {
          reject(err);
        });
    }

    request(url, 0);
  });
}

/**
 * Downloads the release asset and launches the platform-appropriate installer.
 */
export async function downloadAndInstallUpdate(
  downloadUrl: string,
  fileName: string,
  getMainWindow: () => BrowserWindow | null,
): Promise<UpdateInstallResult> {
  const safeBaseName = path.basename(fileName && fileName.trim() ? fileName : `novaterm-update-${Date.now()}`);
  const filePath = path.join(os.tmpdir(), safeBaseName);

  const emitProgress = (progress: UpdateProgressEvent) => {
    const win = getMainWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send(IPC_CHANNELS.UPDATER_PROGRESS, progress);
    }
  };

  try {
    await downloadFileWithProgress(downloadUrl, filePath, emitProgress);

    if (process.platform === 'win32') {
      const openErr = await shell.openPath(filePath);
      if (openErr) {
        return { success: false, message: openErr };
      }
      return { success: true, message: 'Installer launched. Please follow setup instructions.' };
    }

    if (safeBaseName.endsWith('.deb')) {
      return new Promise((resolve) => {
        execFile('pkexec', ['apt', 'install', '-y', filePath], (error) => {
          if (!error) {
            try {
              fs.unlinkSync(filePath);
            } catch {
              // Ignore cleanup error
            }
            resolve({ success: true, message: 'Updated successfully. Restart NovaTerm to apply.' });
          } else {
            void shell.openPath(filePath);
            resolve({
              success: true,
              message: 'Opened package installer. Please complete installation.',
            });
          }
        });
      });
    }

    if (safeBaseName.endsWith('.AppImage')) {
      fs.chmodSync(filePath, 0o755);
    }
    shell.showItemInFolder(filePath);
    return {
      success: true,
      message: `Downloaded to ${filePath}`,
    };
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    return { success: false, message: errorMsg };
  }
}
