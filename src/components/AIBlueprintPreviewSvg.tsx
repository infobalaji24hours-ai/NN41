import React, { useMemo } from 'react';
import { AISketchBlueprint } from '../types/aiSketch';
import { buildProjectFromAIBlueprint } from '../utils/aiSketchTraining';
import { DEFAULT_COLORS } from '../utils/upvcCalculations';

interface AIBlueprintPreviewSvgProps {
  blueprint: AISketchBlueprint;
  selectedFrameIdx: number;
  selectedPocketCoord: { frameIdx: number; row: number; col: number } | null;
  onSelectFrame: (frameIdx: number) => void;
  onSelectPocket: (frameIdx: number, row: number, col: number) => void;
}

const SASH_SHORT_LABELS: Record<string, string> = {
  fixed: 'FIX',
  casement_left: 'OPEN L',
  casement_right: 'OPEN R',
  casement: 'CASE',
  casement_door_4side: 'DOOR 4S',
  casement_door_3side: 'DOOR 3S',
  top_hung: 'TOP H',
  bottom_hung: 'BOT H',
  french_open: 'FRENCH',
  tilt_turn: 'T&T',
  slider_2s: '2T SLIDE',
  slider_2s_xo: '2T XO',
  slider_2s_ox: '2T OX',
  slider_3t_2p_mesh: '3T+MESH',
  slider_3s: '3S SLIDE',
  slider_3s_mesh: '3S+MESH',
  slider_4s: '4S SLIDE',
  slider_4s_oxxo: '4S OXXO',
  slider_6s_meeting: '6S MEET',
  slider_3t_6p_2mesh: '3T 6P+2M',
  louver: 'LOUVER',
  upvc_panel: 'PANEL',
  mesh_sash: 'MESH',
  mesh_slider_right: 'SS MESH →',
  mesh_slider_left: '← SS MESH',
  exhaust_fan: 'EX FAN',
  ac_provision: 'AC BOX',
};

export const AIBlueprintPreviewSvg: React.FC<AIBlueprintPreviewSvgProps> = ({
  blueprint,
  selectedFrameIdx,
  selectedPocketCoord,
  onSelectFrame,
  onSelectPocket,
}) => {
  const project = useMemo(() => buildProjectFromAIBlueprint(blueprint), [blueprint]);

  const bounds = useMemo(() => {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    project.frames.forEach((f) => {
      if (f.x < minX) minX = f.x;
      if (f.y < minY) minY = f.y;
      if (f.x + f.width > maxX) maxX = f.x + f.width;
      if (f.y + f.height > maxY) maxY = f.y + f.height;
    });

    if (!Number.isFinite(minX)) {
      return { minX: 0, minY: 0, width: 1500, height: 1200 };
    }
    return {
      minX,
      minY,
      width: Math.max(300, maxX - minX),
      height: Math.max(300, maxY - minY),
    };
  }, [project]);

  const pad = Math.max(180, Math.round(Math.max(bounds.width, bounds.height) * 0.14));
  const vbX = bounds.minX - pad;
  const vbY = bounds.minY - pad;
  const vbW = bounds.width + pad * 2;
  const vbH = bounds.height + pad * 2;
  const fontScale = Math.max(26, Math.round(Math.max(bounds.width, bounds.height) * 0.03));

  return (
    <div className="w-full h-full min-h-[250px] bg-slate-950 rounded-xl border border-slate-700 overflow-hidden flex items-center justify-center p-2">
      <svg
        viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
        className="w-full h-full max-h-[340px] select-none"
        preserveAspectRatio="xMidYMid meet"
      >
        <defs>
          <pattern id="ai-mesh-hatch" width="18" height="18" patternUnits="userSpaceOnUse">
            <path d="M 18 0 L 0 0 0 18" fill="none" stroke="#10b981" strokeWidth="2.5" strokeOpacity="0.65" />
          </pattern>
        </defs>

        {/* Total Assembly Outer Dimension Header */}
        {project.frames.length > 1 && (
          <g>
            <line
              x1={bounds.minX}
              y1={bounds.minY - pad * 0.62}
              x2={bounds.minX + bounds.width}
              y2={bounds.minY - pad * 0.62}
              stroke="#fbbf24"
              strokeWidth={Math.max(4, fontScale * 0.1)}
            />
            <text
              x={bounds.minX + bounds.width / 2}
              y={bounds.minY - pad * 0.72}
              fill="#fbbf24"
              fontSize={fontScale * 1.05}
              fontWeight="bold"
              textAnchor="middle"
            >
              TOTAL ASSEMBLY: {bounds.width} × {bounds.height} mm ({project.frames.length} Frames)
            </text>
          </g>
        )}

        {project.frames.map((frame, fIdx) => {
          const colorMeta = DEFAULT_COLORS.find((c) => c.id === frame.color) || DEFAULT_COLORS[0];
          const isSelected = fIdx === selectedFrameIdx;
          const cols = (blueprint.frames[fIdx]?.verticalMullionsMm.length || 0) + 1;

          return (
            <g
              key={frame.id}
              onClick={() => onSelectFrame(fIdx)}
              className="cursor-pointer"
            >
              {/* Outer Frame */}
              <rect
                x={frame.x}
                y={frame.y}
                width={frame.width}
                height={frame.height}
                fill={colorMeta.hex}
                stroke={isSelected ? '#38bdf8' : colorMeta.borderHex}
                strokeWidth={isSelected ? Math.max(10, fontScale * 0.28) : Math.max(6, fontScale * 0.16)}
                rx={4}
              />

              {/* Inner Glass Background */}
              <rect
                x={frame.x + 42}
                y={frame.y + 42}
                width={Math.max(40, frame.width - 84)}
                height={Math.max(40, frame.height - (frame.isThreeSidedFrame ? 42 : 84))}
                fill="#0f172a"
                stroke="#475569"
                strokeWidth={Math.max(3, fontScale * 0.08)}
              />

              {/* Pockets */}
              {frame.pockets.map((pocket, pIdx) => {
                const row = Math.floor(pIdx / cols);
                const col = pIdx % cols;
                const px = frame.x + pocket.x;
                const py = frame.y + pocket.y;
                const pw = pocket.width;
                const ph = pocket.height;
                const cx = px + pw / 2;
                const cy = py + ph / 2;
                const isPocketSelected =
                  selectedPocketCoord?.frameIdx === fIdx &&
                  selectedPocketCoord?.row === row &&
                  selectedPocketCoord?.col === col;

                const isSlider = pocket.sashType.startsWith('slider_');
                const isCasementLeft = pocket.sashType === 'casement_left' || pocket.sashType === 'casement' || pocket.sashType === 'casement_door_4side' || pocket.sashType === 'casement_door_3side';
                const isCasementRight = pocket.sashType === 'casement_right';
                const isFrench = pocket.sashType === 'french_open';
                const isTopHung = pocket.sashType === 'top_hung';
                const isFan = pocket.hasFanCutout || pocket.sashType === 'exhaust_fan';
                const isMesh = pocket.hasMesh || pocket.sashType.includes('mesh');
                const label = SASH_SHORT_LABELS[pocket.sashType] || pocket.sashType.toUpperCase();

                return (
                  <g
                    key={pocket.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectFrame(fIdx);
                      onSelectPocket(fIdx, row, col);
                    }}
                    className="cursor-pointer"
                  >
                    <rect
                      x={px}
                      y={py}
                      width={pw}
                      height={ph}
                      fill={pocket.glassType === 'frosted' ? '#334155' : '#1e3a5f'}
                      fillOpacity={0.65}
                      stroke={isPocketSelected ? '#fbbf24' : '#38bdf8'}
                      strokeWidth={isPocketSelected ? Math.max(8, fontScale * 0.24) : Math.max(3, fontScale * 0.08)}
                    />

                    {/* Mesh Overlay */}
                    {isMesh && (
                      <rect
                        x={px}
                        y={py}
                        width={pw}
                        height={ph}
                        fill="url(#ai-mesh-hatch)"
                      />
                    )}

                    {/* Casement Hinge Symbol */}
                    {isCasementLeft && (
                      <polyline
                        points={`${px},${py} ${px + pw},${cy} ${px},${py + ph}`}
                        fill="none"
                        stroke="#38bdf8"
                        strokeWidth={Math.max(4, fontScale * 0.12)}
                        strokeDasharray="16,10"
                      />
                    )}
                    {isCasementRight && (
                      <polyline
                        points={`${px + pw},${py} ${px},${cy} ${px + pw},${py + ph}`}
                        fill="none"
                        stroke="#38bdf8"
                        strokeWidth={Math.max(4, fontScale * 0.12)}
                        strokeDasharray="16,10"
                      />
                    )}
                    {isTopHung && (
                      <polyline
                        points={`${px},${py} ${cx},${py + ph} ${px + pw},${py}`}
                        fill="none"
                        stroke="#38bdf8"
                        strokeWidth={Math.max(4, fontScale * 0.12)}
                        strokeDasharray="16,10"
                      />
                    )}
                    {isFrench && (
                      <>
                        <line
                          x1={cx}
                          y1={py}
                          x2={cx}
                          y2={py + ph}
                          stroke={colorMeta.hex}
                          strokeWidth={Math.max(10, fontScale * 0.28)}
                        />
                        <polyline
                          points={`${px},${py} ${cx},${cy} ${px},${py + ph}`}
                          fill="none"
                          stroke="#38bdf8"
                          strokeWidth={Math.max(4, fontScale * 0.1)}
                          strokeDasharray="14,10"
                        />
                        <polyline
                          points={`${px + pw},${py} ${cx},${cy} ${px + pw},${py + ph}`}
                          fill="none"
                          stroke="#38bdf8"
                          strokeWidth={Math.max(4, fontScale * 0.1)}
                          strokeDasharray="14,10"
                        />
                      </>
                    )}

                    {/* Slider Panels Indication */}
                    {isSlider && (
                      <>
                        <line
                          x1={cx}
                          y1={py}
                          x2={cx}
                          y2={py + ph}
                          stroke="#94a3b8"
                          strokeWidth={Math.max(4, fontScale * 0.12)}
                        />
                        <line
                          x1={px + pw * 0.18}
                          y1={cy - fontScale * 0.6}
                          x2={px + pw * 0.42}
                          y2={cy - fontScale * 0.6}
                          stroke="#f8fafc"
                          strokeWidth={Math.max(4, fontScale * 0.12)}
                        />
                        <line
                          x1={px + pw * 0.58}
                          y1={cy - fontScale * 0.6}
                          x2={px + pw * 0.82}
                          y2={cy - fontScale * 0.6}
                          stroke="#f8fafc"
                          strokeWidth={Math.max(4, fontScale * 0.12)}
                        />
                      </>
                    )}

                    {/* Exhaust Fan Circle */}
                    {isFan && (
                      <circle
                        cx={cx}
                        cy={cy}
                        r={Math.min(pw, ph) * 0.28}
                        fill="#0f172a"
                        fillOpacity={0.75}
                        stroke="#22d3ee"
                        strokeWidth={Math.max(5, fontScale * 0.14)}
                      />
                    )}

                    {/* Pocket Label */}
                    <rect
                      x={cx - fontScale * 2.1}
                      y={cy - fontScale * 0.72}
                      width={fontScale * 4.2}
                      height={fontScale * 1.44}
                      rx={8}
                      fill="#020617"
                      fillOpacity={0.82}
                      stroke={isPocketSelected ? '#fbbf24' : '#334155'}
                      strokeWidth={Math.max(2, fontScale * 0.06)}
                    />
                    <text
                      x={cx}
                      y={cy + fontScale * 0.34}
                      fill={isPocketSelected ? '#fbbf24' : '#e2e8f0'}
                      fontSize={fontScale * 0.78}
                      fontWeight="bold"
                      textAnchor="middle"
                    >
                      {label}
                    </text>
                  </g>
                );
              })}

              {/* Mullions & Transoms */}
              {frame.mullions.map((m) =>
                m.orientation === 'vertical' ? (
                  <rect
                    key={m.id}
                    x={frame.x + m.position - 28}
                    y={frame.y + 42}
                    width={56}
                    height={Math.max(40, frame.height - 84)}
                    fill={colorMeta.hex}
                    stroke={colorMeta.borderHex}
                    strokeWidth={Math.max(3, fontScale * 0.08)}
                  />
                ) : (
                  <rect
                    key={m.id}
                    x={frame.x + 42}
                    y={frame.y + m.position - 28}
                    width={Math.max(40, frame.width - 84)}
                    height={56}
                    fill={colorMeta.hex}
                    stroke={colorMeta.borderHex}
                    strokeWidth={Math.max(3, fontScale * 0.08)}
                  />
                )
              )}

              {/* SS Slide Mesh Badge */}
              {frame.ssSlideMesh?.enabled && (
                <text
                  x={frame.x + frame.width / 2}
                  y={frame.y + 30}
                  fill="#34d399"
                  fontSize={fontScale * 0.72}
                  fontWeight="bold"
                  textAnchor="middle"
                >
                  + SS SLIDE MESH ({frame.ssSlideMesh.side.toUpperCase()})
                </text>
              )}

              {/* Frame Width & Height Dimension Labels */}
              <text
                x={frame.x + frame.width / 2}
                y={frame.y + frame.height + fontScale * 1.35}
                fill="#93c5fd"
                fontSize={fontScale * 0.92}
                fontWeight="bold"
                textAnchor="middle"
              >
                F{fIdx + 1}: {frame.width} mm
              </text>
              {fIdx === 0 && (
                <text
                  x={frame.x - fontScale * 1.35}
                  y={frame.y + frame.height / 2}
                  fill="#93c5fd"
                  fontSize={fontScale * 0.92}
                  fontWeight="bold"
                  textAnchor="middle"
                  transform={`rotate(-90 ${frame.x - fontScale * 1.35} ${frame.y + frame.height / 2})`}
                >
                  {frame.height} mm
                </text>
              )}
            </g>
          );
        })}

        {/* 2mm Coupling Callout Badges */}
        {project.couplings.map((c) => {
          const src = project.frames.find((f) => f.id === c.sourceFrameId);
          const tgt = project.frames.find((f) => f.id === c.targetFrameId);
          if (!src || !tgt) return null;
          const badgeX = c.direction === 'horizontal' ? src.x + src.width : src.x + src.width / 2;
          const badgeY = c.direction === 'horizontal' ? src.y + src.height / 2 : src.y + src.height;
          return (
            <g key={c.id}>
              <rect
                x={badgeX - fontScale * 1.4}
                y={badgeY - fontScale * 0.65}
                width={fontScale * 2.8}
                height={fontScale * 1.3}
                rx={6}
                fill="#f59e0b"
              />
              <text
                x={badgeX}
                y={badgeY + fontScale * 0.35}
                fill="#020617"
                fontSize={fontScale * 0.72}
                fontWeight="bold"
                textAnchor="middle"
              >
                {c.gap}mm
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
