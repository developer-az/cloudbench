import { Component, lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { OpticalModelProps } from './OpticalModel';

const OpticalModel = lazy(() => import('./OpticalModel'));

class ModelFallback extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

export function ModelCell({ model, notes, eager = false }: { model: OpticalModelProps; notes: ReactNode; eager?: boolean }) {
  const [visible, setVisible] = useState(eager);
  const host = useRef<HTMLElement>(null);
  useEffect(() => {
    if (visible || !host.current) return;
    if (!('IntersectionObserver' in window)) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) setVisible(true);
    }, { rootMargin: '240px' });
    observer.observe(host.current);
    return () => observer.disconnect();
  }, [visible]);
  return (
    <figure className="notebook-output model3d" ref={host}>
      <figcaption>{notes}</figcaption>
      <ModelFallback fallback={<p>The interactive view could not load. The model notes and other views on this page still work.</p>}>
        {visible && <Suspense fallback={<p role="status" className="model3d-viewport model3d-placeholder">Loading interactive geometry…</p>}><OpticalModel {...model} /></Suspense>}
      </ModelFallback>
    </figure>
  );
}
