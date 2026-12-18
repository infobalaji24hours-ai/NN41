import React from 'react';
import { UPVCFrame } from '../types/upvc';
import { resolveSSSlideMeshBounds } from '../utils/upvcCalculations';

interface SSSlideMeshOverlayProps {
  frame: UPVCFrame;
  frameHexColor?: string;
  scale?: number;
  lang?: 'hi' | 'en';
  isExport?: boolean;
  onSelectFrame?: (frameId: string) => void;
}

const MESH_FRAME_COLORS: Record<string, { fill: string; stroke: string; corner: string; bar: string }> = {
  charcoal: { fill: '#475569', stroke: '#1e293b', corner: '#0f172a', bar: '#334155' },
  black: { fill: '#1e293b', stroke: '#020617', corner: '#020617', bar: '#0f172a' },
  white: { fill: '#f1f5f9', stroke: '#334155', corner: '#64748b', bar: '#e2e8f0' },
  brown: { fill: '#5c3a21', stroke: '#2c1810', corner: '#2c1810', bar: '#4a2e1b' },
};

/**
 * Renders a separate Add-On SS Slide / Pleated Mosquito Mesh frame mounted slightly
 * offset from the main window frame ("frame par thodi door laga dikhe").
 * Supports spanning either the full frame OR between any user-selected vertical
 * mullions (M1, M2...) and horizontal transoms (T1, T2...).
 */
export const SSSlideMeshOverlay: React.FC<SSSlideMeshOverlayProps> = ({
  frame,
  frameHexColor = '#ffffff',
  scale = 1,
  lang = 'hi',
  isExport = false,
  onSelectFrame,
}) => {
  const cfg = frame.ssSlideMesh;
  if (!cfg || !cfg.enabled) return null;

  const bounds = resolveSSSlideMeshBounds(frame);
  const side = cfg.side || 'right';
  const offsetMm = Math.max(14, Math.min(70, cfg.offsetMm ?? 30));
  const openPercent = Math.max(25, Math.min(85, cfg.openPercent ?? 60));

  // Anchor points on the main frame (full frame OR selected mullion/transom span)
  const baseX = frame.x + bounds.relX;
  const baseY = frame.y + bounds.relY;
  const mw = bounds.width;
  const mh = bounds.height;

  // Offset slightly outward (left & up for Left-side mesh, right & up for Right/Double mesh)
  const dx = side === 'left' ? -offsetMm : offsetMm;
  const dy = -Math.round(offsetMm * 0.65);

  const mx = baseX + dx;
  const my = baseY + dy;

  // Slim perimeter track profile (~20-32mm proportional to span size)
  const trackT = Math.max(18, Math.min(32, Math.round(Math.min(mw, mh) * 0.035)));
  const cornerLen = Math.round(trackT * 1.15);

  const innerX = mx + trackT;
  const innerY = my + trackT;
  const innerW = Math.max(36, mw - trackT * 2);
  const innerH = Math.max(36, mh - trackT * 2);

  const pullBarW = Math.max(20, Math.min(38, Math.round(trackT * 1.2)));

  const palette =
    cfg.color === 'match_frame'
      ? {
          fill: frameHexColor || '#e2e8f0',
          stroke: '#1e293b',
          corner: '#334155',
          bar: frameHexColor || '#cbd5e1',
        }
      : MESH_FRAME_COLORS[cfg.color || 'charcoal'] || MESH_FRAME_COLORS.charcoal;

  const strokeW = Math.max(1.2, 1.8 * scale);

  // Helper to render a vertical pleated SS mesh curtain + pull-bar inside [startX, width]
  const renderPleatedCurtain = (
    curtainX: number,
    curtainW: number,
    barX: number,
    arrowDir: 'left' | 'right',
    keyPrefix: string
  ) => {
    const pleatPitch = Math.max(16, Math.min(32, Math.round(innerW / 20)));
    const pleatCount = Math.max(3, Math.floor(curtainW / pleatPitch));
    const step = curtainW / pleatCount;

    const arrowLen = Math.max(28, Math.min(72, curtainW * 0.42));
    const arrowY = innerY + innerH * 0.5;
    const arrowCenterX = curtainX + curtainW / 2;

    return (
      <g key={keyPrefix}>
        {/* Translucent metallic SS mesh backing so underlying window stays softly visible */}
        <rect
          x={curtainX}
          y={innerY}
          width={curtainW}
          height={innerH}
          fill="#1e293b"
          fillOpacity="0.14"
        />

        {/* Alternating vertical accordion pleat shading bands */}
        {Array.from({ length: pleatCount }).map((_, idx) => {
          const px = curtainX + idx * step;
          return (
            <g key={`${keyPrefix}-p-${idx}`}>
              <rect
                x={px}
                y={innerY}
                width={step * 0.5}
                height={innerH}
                fill="#0f172a"
                fillOpacity="0.11"
              />
              <rect
                x={px + step * 0.5}
                y={innerY}
                width={step * 0.5}
                height={innerH}
                fill="#ffffff"
                fillOpacity="0.06"
              />
              {/* Crisp vertical SS pleat crease rib */}
              <line
                x1={px}
                y1={innerY}
                x2={px}
                y2={innerY + innerH}
                stroke="#334155"
                strokeWidth={Math.max(0.9, 1.3 * scale)}
                strokeOpacity="0.72"
              />
              {/* Subtle highlight crease */}
              <line
                x1={px + step * 0.5}
                y1={innerY}
                x2={px + step * 0.5}
                y2={innerY + innerH}
                stroke="#94a3b8"
                strokeWidth={Math.max(0.6, 0.9 * scale)}
                strokeOpacity="0.55"
              />
            </g>
          );
        })}

        {/* Horizontal tension guide cords (typical of pleated SS sliding mesh) */}
        {[0.2, 0.4, 0.6, 0.8].map((ratio, cIdx) => (
          <line
            key={`${keyPrefix}-cord-${cIdx}`}
            x1={curtainX}
            y1={innerY + innerH * ratio}
            x2={curtainX + curtainW}
            y2={innerY + innerH * ratio}
            stroke="#475569"
            strokeWidth={Math.max(0.6, 0.85 * scale)}
            strokeDasharray="3 2"
            strokeOpacity="0.55"
          />
        ))}

        {/* Vertical Sliding Pull-Bar / Handle Rail (matches photo) */}
        <g>
          <rect
            x={barX}
            y={innerY}
            width={pullBarW}
            height={innerH}
            fill={palette.bar}
            stroke={palette.stroke}
            strokeWidth={strokeW}
          />
          {/* Bevel highlight line on pull-bar */}
          <line
            x1={barX + 3}
            y1={innerY + 4}
            x2={barX + 3}
            y2={innerY + innerH - 4}
            stroke="#ffffff"
            strokeOpacity="0.35"
            strokeWidth={Math.max(1, 1.4 * scale)}
          />
          {/* Top & bottom guide glider shoes */}
          <rect
            x={barX + 2}
            y={innerY + 2}
            width={pullBarW - 4}
            height={Math.min(24, innerH * 0.06)}
            fill={palette.corner}
            rx="1"
          />
          <rect
            x={barX + 2}
            y={innerY + innerH - Math.min(24, innerH * 0.06) - 2}
            width={pullBarW - 4}
            height={Math.min(24, innerH * 0.06)}
            fill={palette.corner}
            rx="1"
          />
          {/* Recessed vertical grip handle in middle of pull-bar */}
          <rect
            x={barX + pullBarW * 0.28}
            y={innerY + innerH * 0.5 - Math.min(50, innerH * 0.1)}
            width={pullBarW * 0.44}
            height={Math.min(100, innerH * 0.2)}
            rx="3"
            fill="#0f172a"
            fillOpacity="0.65"
            stroke="#94a3b8"
            strokeWidth={Math.max(0.8, 1 * scale)}
          />
        </g>

        {/* Directional SS Slide Arrow */}
        {curtainW > 55 && (
          <g transform={`translate(${arrowCenterX}, ${arrowY})`}>
            <rect
              x={-arrowLen / 2 - 6}
              y={-12 * scale}
              width={arrowLen + 12}
              height={24 * scale}
              rx={4 * scale}
              fill="#ffffff"
              fillOpacity="0.88"
              stroke="#0f766e"
              strokeWidth={Math.max(1, 1.2 * scale)}
            />
            {arrowDir === 'left' ? (
              <>
                <line
                  x1={arrowLen / 2 - 4}
                  y1="0"
                  x2={-arrowLen / 2 + 10}
                  y2="0"
                  stroke="#0f766e"
                  strokeWidth={Math.max(2.2, 2.8 * scale)}
                  strokeLinecap="round"
                />
                <polygon
                  points={`${-arrowLen / 2 + 12},${-6 * scale} ${-arrowLen / 2 + 2},0 ${-arrowLen / 2 + 12},${6 * scale}`}
                  fill="#0f766e"
                />
              </>
            ) : (
              <>
                <line
                  x1={-arrowLen / 2 + 4}
                  y1="0"
                  x2={arrowLen / 2 - 10}
                  y2="0"
                  stroke="#0f766e"
                  strokeWidth={Math.max(2.2, 2.8 * scale)}
                  strokeLinecap="round"
                />
                <polygon
                  points={`${arrowLen / 2 - 12},${-6 * scale} ${arrowLen / 2 - 2},0 ${arrowLen / 2 - 12},${6 * scale}`}
                  fill="#0f766e"
                />
              </>
            )}
          </g>
        )}
      </g>
    );
  };

  // Compute curtain & pull-bar geometry based on slide side
  const coverW = Math.max(24, Math.round(((innerW - pullBarW) * openPercent) / 100));
  const doubleHalfCoverW = Math.max(18, Math.round(((innerW - pullBarW * 2) * Math.min(openPercent, 85)) / 200));

  const badgeText = bounds.isFullFrame
    ? lang === 'hi'
      ? `SS स्लाइड जाली (${mw}×${mh} • +${offsetMm}mm)`
      : `SS SLIDE MESH (${mw}×${mh} • +${offsetMm}mm)`
    : lang === 'hi'
    ? `SS जाली [${bounds.spanLabel}] ${mw}×${mh}`
    : `SS MESH [${bounds.spanLabel}] ${mw}×${mh}`;
  const badgeW = Math.max(142, badgeText.length * 6.3 + 20);
  const badgeH = Math.max(20, Math.round(22 * scale));

  return (
    <g id={`ss-slide-mesh-addon-${frame.id}`} className="select-none">
      {/* 1. 3D Standoff / Mounting Gap Connectors anchored to exact Frame / Mullion Span */}
      <g pointerEvents="none">
        {[
          [baseX, baseY, mx, my],
          [baseX + mw, baseY, mx + mw, my],
          [baseX, baseY + mh, mx, my + mh],
          [baseX + mw, baseY + mh, mx + mw, my + mh],
        ].map(([x1, y1, x2, y2], idx) => (
          <g key={`standoff-${idx}`}>
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke="#0f766e"
              strokeWidth={Math.max(1.2, 1.6 * scale)}
              strokeDasharray="5 3"
              strokeOpacity="0.88"
            />
            <circle cx={x1} cy={y1} r={Math.max(3, 3.6 * scale)} fill="#0f766e" />
            <circle cx={x2} cy={y2} r={Math.max(2.8, 3.4 * scale)} fill="#14b8a6" stroke="#0f172a" strokeWidth="0.8" />
          </g>
        ))}

        {/* Soft depth shadow behind the offset SS mesh outer frame */}
        <path
          d={
            side === 'left'
              ? `M ${mx + 4} ${my + 6} H ${mx + mw + 4} V ${my + mh + 6} H ${mx + 4} Z M ${innerX + 4} ${innerY + 6} V ${innerY + innerH + 6} H ${innerX + innerW + 4} V ${innerY + 6} Z`
              : `M ${mx - 4} ${my + 6} H ${mx + mw - 4} V ${my + mh + 6} H ${mx - 4} Z M ${innerX - 4} ${innerY + 6} V ${innerY + innerH + 6} H ${innerX + innerW - 4} V ${innerY + 6} Z`
          }
          fill="#0f172a"
          fillOpacity="0.18"
          fillRule="evenodd"
        />

        {/* 2. Pleated SS Mesh Curtain(s) & Vertical Pull-Bar(s) */}
        {side === 'right' &&
          renderPleatedCurtain(
            innerX + innerW - coverW,
            coverW,
            innerX + innerW - coverW - pullBarW,
            'left',
            `ss-mesh-right-${frame.id}`
          )}

        {side === 'left' &&
          renderPleatedCurtain(
            innerX,
            coverW,
            innerX + coverW,
            'right',
            `ss-mesh-left-${frame.id}`
          )}

        {side === 'double' && (
          <>
            {renderPleatedCurtain(
              innerX,
              doubleHalfCoverW,
              innerX + doubleHalfCoverW,
              'right',
              `ss-mesh-dbl-l-${frame.id}`
            )}
            {renderPleatedCurtain(
              innerX + innerW - doubleHalfCoverW,
              doubleHalfCoverW,
              innerX + innerW - doubleHalfCoverW - pullBarW,
              'left',
              `ss-mesh-dbl-r-${frame.id}`
            )}
          </>
        )}

        {/* 3. Slim Separate Outer Track Frame (Hollow perimeter so open window area is 100% clear) */}
        <path
          d={`M ${mx} ${my} H ${mx + mw} V ${my + mh} H ${mx} Z M ${innerX} ${innerY} V ${innerY + innerH} H ${innerX + innerW} V ${innerY} Z`}
          fill={palette.fill}
          fillRule="evenodd"
          stroke={palette.stroke}
          strokeWidth={strokeW}
        />

        {/* Subtle inner track groove line */}
        <rect
          x={innerX}
          y={innerY}
          width={innerW}
          height={innerH}
          fill="none"
          stroke={palette.stroke}
          strokeWidth={Math.max(1, 1.3 * scale)}
        />

        {/* 4. Dark Corner Joint Caps (Exact match to pleated SS mesh frame photo!) */}
        {[
          { x: mx, y: my },
          { x: mx + mw - cornerLen, y: my },
          { x: mx, y: my + mh - cornerLen },
          { x: mx + mw - cornerLen, y: my + mh - cornerLen },
        ].map((c, idx) => (
          <rect
            key={`corner-cap-${idx}`}
            x={c.x}
            y={c.y}
            width={cornerLen}
            height={cornerLen}
            fill={palette.corner}
            stroke="#020617"
            strokeWidth={Math.max(0.8, 1 * scale)}
            rx="1.5"
          />
        ))}
      </g>

      {/* 5. Top Interactive Badge (Clickable in CAD to select/configure mesh & mullion span) */}
      <g
        transform={`translate(${mx + mw / 2}, ${my - badgeH / 2 - 4})`}
        onClick={
          !isExport && onSelectFrame
            ? (e) => {
                e.stopPropagation();
                onSelectFrame(frame.id);
              }
            : undefined
        }
        className={!isExport && onSelectFrame ? 'cursor-pointer' : ''}
      >
        <rect
          x={-badgeW / 2}
          y={-badgeH / 2}
          width={badgeW}
          height={badgeH}
          rx={4 * scale}
          fill="#0f766e"
          stroke="#ffffff"
          strokeWidth={Math.max(1.2, 1.5 * scale)}
        />
        <text
          x="0"
          y={Math.max(3.5, 4 * scale)}
          fill="#ffffff"
          fontSize={Math.max(9.5, Math.min(13, 10.5 * scale))}
          fontWeight="900"
          fontFamily="sans-serif"
          textAnchor="middle"
        >
          {badgeText}
        </text>
      </g>
    </g>
  );
};
