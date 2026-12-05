import { useEffect, useState } from 'react';
import {
  clearTechnicalLogs,
  getTechnicalLogs,
  subscribeTechnicalLogs,
  type TechnicalLogEntry,
} from '../services/diagnostics/liaBuffer';

export function useTechnicalLogs() {
  const [logs, setLogs] = useState<TechnicalLogEntry[]>(getTechnicalLogs);

  useEffect(() => {
    return subscribeTechnicalLogs(() => {
      setLogs(getTechnicalLogs());
    });
  }, []);

  return {
    logs,
    clearLogs: clearTechnicalLogs,
  };
}
