import Svg, { G, Path } from 'react-native-svg';
import { colors } from '@/theme/tokens';
import { L_PATH, MARK_VIEWBOX, PLANE_PATH, planeAt, TRAIL } from './brandGeometry';

/**
 * Monogramma LC: L navy a tratto pieno, C oro come rotta tratteggiata con l'aereo in testa.
 * `progress` (0–1) serve all'animazione: L disegnata fino a lProgress, rotta e aereo fino a cProgress.
 */
export function LCMark({
  height = 34,
  stroke = 9,
  lProgress = 1,
  cProgress = 1,
  lLen,
}: {
  height?: number;
  stroke?: number;
  lProgress?: number;
  cProgress?: number;
  lLen?: number;
}) {
  const v = MARK_VIEWBOX;
  const width = (height * v.w) / v.h;
  const plane = planeAt(cProgress);
  const len = lLen ?? 175;
  return (
    <Svg width={width} height={height} viewBox={`${v.x} ${v.y} ${v.w} ${v.h}`} accessibilityLabel="LoungeCompy">
      <Path
        d={L_PATH}
        fill="none"
        stroke={colors.navy}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={lProgress < 1 ? `${len} ${len}` : undefined}
        strokeDashoffset={lProgress < 1 ? len * (1 - lProgress) : undefined}
      />
      {TRAIL.filter((d) => d.end <= cProgress + 1e-6).map((d) => (
        <Path key={d.start} d={d.d} fill="none" stroke={colors.gold} strokeWidth={stroke * 0.85} strokeLinecap="round" />
      ))}
      {cProgress > 0 && (
        <G transform={`translate(${plane.x} ${plane.y}) rotate(${plane.angle}) scale(1.55)`}>
          <Path d={PLANE_PATH} fill={colors.gold} />
        </G>
      )}
    </Svg>
  );
}
