import React, { useEffect, useRef, useState } from 'react';
import { ResponsiveContainer } from 'recharts';

interface SafeResponsiveChartProps {
  className?: string;
  minHeight?: number;
  children: React.ReactElement;
}

/**
 * Guards Recharts ResponsiveContainer against hidden-tab / zero-dimension mounts
 * (display: none -> width=0, height=0) so charts only render once the container
 * has real positive dimensions, and re-measures immediately when a hidden tab opens.
 */
export const SafeResponsiveChart: React.FC<SafeResponsiveChartProps> = ({
  className = 'w-full h-full',
  minHeight = 64,
  children,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 });

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      const w = Math.floor(rect.width);
      const h = Math.floor(rect.height);
      setSize((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
    };

    measure();
    const cleanups: Array<() => void> = [];

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => measure());
      ro.observe(el);
      cleanups.push(() => ro.disconnect());
    }

    if (typeof IntersectionObserver !== 'undefined') {
      const io = new IntersectionObserver(() => measure());
      io.observe(el);
      cleanups.push(() => io.disconnect());
    }

    const onVisibilityTrigger = () => {
      requestAnimationFrame(measure);
    };
    window.addEventListener('resize', measure);
    document.addEventListener('click', onVisibilityTrigger, true);
    cleanups.push(() => {
      window.removeEventListener('resize', measure);
      document.removeEventListener('click', onVisibilityTrigger, true);
    });

    return () => {
      for (const fn of cleanups) fn();
    };
  }, []);

  const ready = isChartContainerMeasurable(size.width, size.height);

  return (
    <div ref={hostRef} className={className} style={{ minHeight }}>
      {ready ? (
        <ResponsiveContainer width={size.width} height={size.height}>
          {children}
        </ResponsiveContainer>
      ) : null}
    </div>
  );
};

/** Pure helper exported for unit testing container visibility & positive sizing guard */
export function isChartContainerMeasurable(width: number, height: number): boolean {
  return Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0;
}
