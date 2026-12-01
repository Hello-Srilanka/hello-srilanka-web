import { useId, type ReactNode } from 'react';
import { coastlineRings } from '@/lib/experience-map/geography';
import { tripMapPoint, type tripMapFrame } from '@/lib/planner/trip-route';

const coastline = coastlineRings.map(ring => ring.map(([lng, lat], index) => {
  const { x, y } = tripMapPoint(lat, lng);
  return `${index === 0 ? 'M' : 'L'}${x},${y}`;
}).join('') + 'Z').join('');

// These geographic bounds match the locally rendered relief in lib/experience-map/SOURCES.md.
const terrainNorthwest = tripMapPoint(9.88, 79.6);
const terrainSoutheast = tripMapPoint(5.87, 81.95);

export default function SriLankaMap({ frame, label, children }: {
  frame: ReturnType<typeof tripMapFrame>;
  label: string;
  children?: ReactNode;
}) {
  const mapId = useId();
  return <svg className="journal-map-drawing" viewBox={`${frame.x} ${frame.y} ${frame.width} ${frame.height}`}
    role="img" aria-label={label} aria-describedby={`${mapId}-credit`} focusable="false">
    <desc id={`${mapId}-credit`}>Elevation data courtesy of the U.S. Geological Survey.</desc>
    <defs>
      <path id={`${mapId}-coast`} d={coastline} />
      <clipPath id={`${mapId}-land`}><use href={`#${mapId}-coast`} /></clipPath>
    </defs>
    <use className="journal-map-shallows" href={`#${mapId}-coast`} />
    <use className="journal-map-island" href={`#${mapId}-coast`} />
    <image className="journal-map-terrain" href="/images/map/journal-terrain.webp"
      x={terrainNorthwest.x} y={terrainNorthwest.y} width={terrainSoutheast.x - terrainNorthwest.x} height={terrainSoutheast.y - terrainNorthwest.y}
      preserveAspectRatio="none" clipPath={`url(#${mapId}-land)`} />
    {children}
  </svg>;
}
