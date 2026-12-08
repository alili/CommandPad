import React, { useId } from "react";

interface SparklineProps {
  data: number[];
  color?: string;
  height?: number;
  width?: number;
}

export const Sparkline: React.FC<SparklineProps> = ({
  data,
  color = "#6366f1",
  height = 24,
  width = 76,
}) => {
  const gradId = useId().replace(/:/g, "");
  const points = data.length >= 2 ? data : [0, ...(data.length === 1 ? data : [0])];
  const max = Math.max(...points, 1);
  const min = Math.min(...points, 0);
  const range = max - min || 1;

  const coords = points.map((v, i) => {
    const x = (i / (points.length - 1)) * width;
    const y = height - ((v - min) / range) * (height - 5) - 2.5;
    return { x, y };
  });

  const pointStr = coords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" L ");
  const linePath = `M ${pointStr}`;
  const areaPath = `${linePath} L ${width},${height} L 0,${height} Z`;
  const last = coords[coords.length - 1];

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="overflow-visible shrink-0"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`spark-grad-${gradId}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.28} />
          <stop offset="100%" stopColor={color} stopOpacity={0.01} />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#spark-grad-${gradId})`} />
      <path
        d={linePath}
        fill="none"
        stroke={color}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {data.length > 0 && last && (
        <circle cx={last.x} cy={last.y} r={2} fill={color} />
      )}
    </svg>
  );
};
