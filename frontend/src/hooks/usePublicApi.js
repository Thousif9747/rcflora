import { useEffect, useState } from 'react';
import preview from '../catalogPreview.js';

export function usePublicApi(path) {
  const [state, setState] = useState({ path: '', data: null, error: false });

  useEffect(() => {
    if (!path) return undefined;
    const controller = new AbortController();
    const request = preview
      ? import('./previewResponse.js').then(module => module.previewResponse(path))
      : fetch(`/api/${path}`, { signal: controller.signal }).then(response => {
        if (!response.ok) throw new Error('Catalog request failed');
        return response.json();
      });
    request
      .then(data => { if (!controller.signal.aborted) setState({ path, data, error: false }); })
      .catch(error => {
        if (!controller.signal.aborted && error.name !== 'AbortError') setState({ path, data: null, error: true });
      });
    return () => controller.abort();
  }, [path]);

  return state.path === path ? state : { data: null, error: false };
}
