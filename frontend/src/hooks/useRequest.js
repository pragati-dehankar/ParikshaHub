import { useCallback, useState } from 'react';

export function useRequest() {
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState(null);

  const run = useCallback(async (fn, onSuccess) => {
    setPending(true);
    setNotice(null);
    try {
      const data = await fn();
      if (onSuccess) onSuccess(data, setNotice);
      return data;
    } catch (err) {
      setNotice({ type: 'error', text: err?.message || 'Request failed' });
      return null;
    } finally {
      setPending(false);
    }
  }, []);

  return { pending, notice, setNotice, run };
}
