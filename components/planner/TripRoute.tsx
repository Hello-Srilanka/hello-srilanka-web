import { FlagIcon } from '@phosphor-icons/react/dist/csr/Flag';
import { useState } from 'react';
import type { Point } from '@/lib/experience-map/geography';
import { tripMapFrame, tripMapLegs, type itineraryRoute } from '@/lib/planner/trip-route';
import SriLankaMap from './SriLankaMap';

const offsets = [{ x: 0, y: 0 }, ...[0.65, 1, 1.6, 2.2, 2.8].flatMap(distance =>
  Array.from({ length: 8 }, (_, index) => ({
    x: distance * Math.cos(index * Math.PI / 4),
    y: distance * Math.sin(index * Math.PI / 4),
  })),
)];

type Stops = ReturnType<typeof itineraryRoute>;
type Frame = ReturnType<typeof tripMapFrame>;

function positionMarkers(stops: Stops, frame: Frame, roundTrip: boolean) {
  const markers: { id: string; anchor: Point; position: Point }[] = [];
  const plotted = stops.flatMap(stop => stop.point && !(roundTrip && stop.marker === 'D') ? [{ id: stop.marker, anchor: stop.point }] : []);
  const gap = frame.width * 0.17;
  const edge = gap / 2;
  const clearance = gap * 0.52;
  for (const { id, anchor } of plotted) {
    const crowded = plotted.some(stop => stop.id !== id && Math.hypot(stop.anchor.x - anchor.x, stop.anchor.y - anchor.y) < clearance);
    const position = offsets.map(offset => ({ x: anchor.x + offset.x * gap, y: anchor.y + offset.y * gap }))
      .find(({ x, y }) => x >= frame.x + edge && x <= frame.x + frame.width - edge &&
        y >= frame.y + edge && y <= frame.y + frame.height - edge &&
        (!crowded || plotted.every(stop => Math.hypot(stop.anchor.x - x, stop.anchor.y - y) >= clearance)) &&
        markers.every(marker => Math.abs(x - marker.position.x) >= gap || Math.abs(y - marker.position.y) >= gap));
    markers.push({ anchor, position: position ?? anchor, id });
  }
  return markers;
}

function arrowPath({ midpoint, direction }: ReturnType<typeof tripMapLegs>[number], width: number) {
  const length = width * 0.016;
  const tip = { x: midpoint.x + direction.x * length * 0.45, y: midpoint.y + direction.y * length * 0.45 };
  const tail = { x: tip.x - direction.x * length, y: tip.y - direction.y * length };
  const wing = length * 0.58;
  return `M${tail.x - direction.y * wing},${tail.y + direction.x * wing}L${tip.x},${tip.y}L${tail.x + direction.y * wing},${tail.y - direction.x * wing}`;
}

export default function TripRoute({ stops, compact = false }: { stops: Stops; compact?: boolean }) {
  const [selected, setSelected] = useState<string | null>(null);
  const points = stops.flatMap(stop => stop.point ?? []);
  if (!points.length) return null;

  const start = stops[0].point;
  const end = stops.at(-1)?.point;
  const roundTrip = Boolean(start && end && start.x === end.x && start.y === end.y);
  const frame = tripMapFrame(points);
  const markers = positionMarkers(stops, frame, roundTrip);
  const legs = tripMapLegs(stops);
  const badgeRadius = frame.width * 0.04;
  const flagSize = badgeRadius * 1.32;

  function isSelectedLeg({ from, to }: (typeof legs)[number]) {
    return [from, to].some(marker => marker === selected || (roundTrip && selected === 'A' && marker === 'D'));
  }

  const map = <SriLankaMap frame={frame} label="Whole island map showing the approximate route and direction of travel.">
    {legs.map(leg => <g className="journal-route-leg-group" key={`${leg.from}-${leg.to}`} data-muted={selected !== null && !isSelectedLeg(leg)}>
      <path className="journal-route-leg-halo" d={leg.path} />
      <path className="journal-route-leg" d={leg.path} />
      <path className="journal-route-arrow" d={arrowPath(leg, frame.width)} />
    </g>)}
    {markers.map(({ id, anchor, position }) => <g key={id}>
      <line className="journal-route-leader" x1={anchor.x} y1={anchor.y} x2={position.x} y2={position.y} />
      <circle className="journal-route-anchor" cx={anchor.x} cy={anchor.y} r={frame.width * 0.004} />
      {compact && <g className="journal-cover-flag" transform={`translate(${position.x} ${position.y})`}>
        <circle r={badgeRadius} data-endpoint={id === 'A' || id === 'D'} />
        <FlagIcon x={-flagSize / 2} y={-flagSize / 2} size={flagSize} />
      </g>}
    </g>)}
  </SriLankaMap>;

  if (compact) return <figure className="journal-cover-map">{map}</figure>;

  return <section className="journal-route-preview" aria-labelledby="journal-route-heading">
    <h2 id="journal-route-heading">Trip route</h2>
    <figure className="journal-route-map">
      <div className="journal-route-canvas" style={{ aspectRatio: frame.width / frame.height }}>
        {map}
        {markers.map(({ id, position }) => {
          const label = id === 'A' ? roundTrip ? 'Arrival and departure' : 'Arrival' : id === 'D' ? 'Departure' : `Stop ${id}`;
          return <button type="button" key={id} className="journal-route-pin" data-endpoint={id === 'A' || id === 'D'} aria-label={label} aria-pressed={selected === id}
            style={{ left: `${(position.x - frame.x) / frame.width * 100}%`, top: `${(position.y - frame.y) / frame.height * 100}%` }}
            onClick={() => setSelected(current => current === id ? null : id)}>
            <span aria-hidden="true"><FlagIcon size={15} /></span>
          </button>;
        })}
      </div>
      <figcaption>
        <span>Approximate route</span>
        <span className="journal-route-credits">
          <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noreferrer" aria-label="Terrain tiles using elevation data courtesy of the U.S. Geological Survey">USGS terrain</a>
          <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">GeoNames</a>
        </span>
      </figcaption>
    </figure>
  </section>;
}
