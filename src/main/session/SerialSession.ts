import fs from 'fs';
import path from 'path';
import { SerialPort } from 'serialport';
import { SerialPortInfo, SerialProfile } from '../../shared/types';
import { TerminalSessionBackend } from './LocalPtySession';

export interface SerialSessionOptions {
  profile: SerialProfile;
  onData: (data: string) => void;
  onConnected: () => void;
  onError: (message: string) => void;
  onClose: () => void;
}

export async function listAvailableSerialPorts(): Promise<SerialPortInfo[]> {
  const results: SerialPortInfo[] = [];
  const seenPaths = new Set<string>();

  try {
    const ports = await SerialPort.list();
    for (const p of ports) {
      const record = p as unknown as Record<string, unknown>;
      seenPaths.add(p.path);
      results.push({
        path: p.path,
        manufacturer: p.manufacturer,
        friendlyName: typeof record.friendlyName === 'string' ? record.friendlyName : undefined,
        serialNumber: p.serialNumber,
        vendorId: p.vendorId,
        productId: p.productId,
      });
    }
  } catch (err) {
    console.error('[NovaTerm] Failed to list serial ports:', err);
  }

  // On Linux, also include accessible /dev/pts/* pseudo-terminals (e.g. servod/dut-control UART PTYs)
  if (process.platform === 'linux' && fs.existsSync('/dev/pts')) {
    try {
      const entries = fs
        .readdirSync('/dev/pts')
        .filter((name) => /^\d+$/.test(name))
        .sort((a, b) => Number(a) - Number(b));

      for (const name of entries) {
        const ptsPath = path.posix.join('/dev/pts', name);
        if (seenPaths.has(ptsPath)) continue;
        try {
          fs.accessSync(ptsPath, fs.constants.R_OK | fs.constants.W_OK);
          seenPaths.add(ptsPath);
          results.push({
            path: ptsPath,
          });
        } catch {
          // Skip PTYs without read/write permission
        }
      }
    } catch (err) {
      console.error('[NovaTerm] Failed to scan /dev/pts:', err);
    }
  }

  return results;
}

export class SerialSession implements TerminalSessionBackend {
  private port: SerialPort | null = null;
  private closed = false;
  private readonly localEcho: boolean;
  private readonly onDataCallback: (data: string) => void;

  constructor(options: SerialSessionOptions) {
    const { profile } = options;
    this.localEcho = Boolean(profile.localEcho);
    this.onDataCallback = options.onData;

    const port = new SerialPort({
      path: profile.path,
      baudRate: profile.baudRate || 115200,
      dataBits: profile.dataBits || 8,
      stopBits: profile.stopBits || 1,
      parity: profile.parity || 'none',
      rtscts: profile.flowControl === 'rtscts',
      xon: profile.flowControl === 'xonxoff',
      xoff: profile.flowControl === 'xonxoff',
      autoOpen: false,
    });

    this.port = port;

    port.on('data', (chunk: Buffer) => {
      if (!this.closed) {
        options.onData(chunk.toString('utf8'));
      }
    });

    port.on('error', (err: Error) => {
      if (!this.closed) {
        options.onError(`Serial port error: ${err.message}`);
      }
    });

    port.on('close', () => {
      if (!this.closed) {
        this.closed = true;
        options.onClose();
      }
    });

    port.open((err) => {
      if (this.closed) {
        if (!err && port.isOpen) {
          port.close();
        }
        return;
      }
      if (err) {
        this.closed = true;
        options.onError(`Failed to open ${profile.path}: ${err.message}`);
        return;
      }
      options.onConnected();
    });
  }

  public write(data: string): void {
    if (this.closed || !this.port || !this.port.isOpen) return;
    this.port.write(data, (err) => {
      if (err && !this.closed) {
        console.error('[NovaTerm] Serial write error:', err.message);
      }
    });
    if (this.localEcho) {
      this.onDataCallback(data);
    }
  }

  public resize(_cols: number, _rows: number): void {
    // Serial ports do not have terminal row/col dimensions
  }

  public getCwd(): string | undefined {
    return undefined;
  }

  public close(): void {
    if (this.closed) return;
    this.closed = true;
    const port = this.port;
    this.port = null;
    if (port && port.isOpen) {
      port.close((err) => {
        if (err) {
          console.error('[NovaTerm] Serial close error:', err.message);
        }
      });
    }
  }
}
