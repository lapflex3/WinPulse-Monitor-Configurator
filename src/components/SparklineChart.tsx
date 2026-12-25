interface SparklineChartProps {
  primary: number[];
  secondary?: number[];
  max?: number;
  height?: number;
  primaryColor?: string;
  secondaryColor?: string;
  ariaLabel: string;
}

export function SparklineChart({
  primary,
  secondary,
  max,
  height = 96,
  primaryColor = 'var(--wp-accent)',
  secondaryColor = '#d97706',
  ariaLabel,
}: SparklineChartProps) {
  const width = 320;
  const padY = 6;
  const usableH = height - padY * 2;

  const allVals = secondary ? [...primary, ...secondary] : primary;
  const computedMax = max ?? Math.max(10, ...allVals, 1) * 1.28;
  const safeMax = computedMax <= 0 ? 1 : computedMax;

  const buildPolyline = (data: number[]): string => {
    if (data.length === 0) return '';
    if (data.length === 1) {
      const y = height - padY - (Math.min(data[0], safeMax) / safeMax) * usableH;
      return `0,${y.toFixed(1)} ${width},${y.toFixed(1)}`;
    }
    const step = width / (data.length - 1);
    return data
      .map((val, idx) => {
        const clamped = Math.max(0, Math.min(safeMax, val));
        const x = idx * step;
        const y = height - padY - (clamped / safeMax) * usableH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  const primaryPoints = buildPolyline(primary);
  const secondaryPoints = secondary ? buildPolyline(secondary) : '';
  const areaPath = primaryPoints
    ? `M 0,${height} L ${primaryPoints} L ${width},${height} Z`
    : '';

  return (
    <svg
      role="img"
      aria-label={ariaLabel}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className="w-full overflow-visible block"
      style={{ height }}
    >
      {/* Subtle horizontal Fluent telemetry grid lines */}
      <line x1="0" y1={padY} x2={width} y2={padY} stroke="var(--wp-grid-line)" strokeWidth="1" />
      <line x1="0" y1={height / 2} x2={width} y2={height / 2} stroke="var(--wp-grid-line)" strokeWidth="1" />
      <line x1="0" y1={height - padY} x2={width} y2={height - padY} stroke="var(--wp-grid-line)" strokeWidth="1" />

      {areaPath && (
        <path
          d={areaPath}
          fill={primaryColor}
          fillOpacity="0.12"
        />
      )}

      {secondaryPoints && (
        <polyline
          fill="none"
          stroke={secondaryColor}
          strokeWidth="1.6"
          strokeDasharray="4 2"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={secondaryPoints}
        />
      )}

      {primaryPoints && (
        <polyline
          fill="none"
          stroke={primaryColor}
          strokeWidth="1.9"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={primaryPoints}
        />
      )}
    </svg>
  );
}
