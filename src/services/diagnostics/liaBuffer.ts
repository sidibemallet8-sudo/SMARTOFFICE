export interface TechnicalLogEntry {
  id: string;
  timestamp: string;
  level: 'info' | 'warning' | 'error';
  source: string;
  message: string;
}

const MAX_LOG_ENTRIES = 50;
let buffer: TechnicalLogEntry[] = [];
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((cb) => cb());
}

export function recordTechnicalEvent(
  level: TechnicalLogEntry['level'],
  source: string,
  message: string
): void {
  const entry: TechnicalLogEntry = {
    id: `lia-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    level,
    source,
    message,
  };
  buffer = [entry, ...buffer].slice(0, MAX_LOG_ENTRIES);
  notify();
}

export function getTechnicalLogs(): TechnicalLogEntry[] {
  return buffer;
}

export function clearTechnicalLogs(): void {
  buffer = [];
  notify();
}

export function subscribeTechnicalLogs(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
