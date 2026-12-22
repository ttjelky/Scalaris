import { useState } from 'react';
import ConfirmDialog from '../components/ConfirmDialog/ConfirmDialog';

/**
 * Підтвердження небезпечної дії.
 * ask({ title, text, confirmLabel, loadingLabel, action }) показує діалог;
 * dialog — елемент, який треба намалювати.
 */
export default function useConfirm() {
  const [request, setRequest] = useState(null);
  const [running, setRunning] = useState(false);

  const run = async () => {
    setRunning(true);
    try {
      await request.action();
    } finally {
      setRunning(false);
      setRequest(null);
    }
  };

  const dialog = request && (
    <ConfirmDialog
      title={request.title}
      text={request.text}
      confirmLabel={request.confirmLabel}
      loadingLabel={request.loadingLabel}
      loading={running}
      onConfirm={run}
      onCancel={() => setRequest(null)}
    />
  );

  return { ask: setRequest, dialog };
}
