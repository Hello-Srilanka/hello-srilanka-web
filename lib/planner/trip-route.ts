import { airport, destinations } from '../experience-map/destinations';
import { coastlineRings, geoToMapPosition, type Point } from '../experience-map/geography';
import { readCitations } from './citations';
import type { Day, Itinerary } from './model';

type Location = { name: string; lat: number; lng: number };
type Visit = { name: string; days: Day[] };
type Chapter = { days: Day[]; stay: { overnight: string; hotel: string; place: string } | null };

function locationKey(name: string) {
  return name.trim().toLowerCase().replace(/,\s*sri lanka$/, '').replace(/\s+/g, ' ');
}

const locations = new Map<string, Location>();
for (const destination of destinations) {
  locations.set(locationKey(destination.name), destination);
  locations.set(destination.id.replaceAll('-', ' '), destination);
}
for (const name of [airport.name, `${airport.name} (CMB)`, 'Colombo Airport', 'Colombo International Airport', 'CMB', 'BIA']) {
  locations.set(locationKey(name), airport);
}

function hotelArea({ name, days }: Visit) {
  const hotel = locationKey(name);
  const areas = days.map(day => {
    if (!day.stay || locationKey(readCitations(day.stay.name).text) !== hotel) return undefined;
    const place = locations.get(locationKey(readCitations(day.destination).text));
    return place === airport ? undefined : place;
  });
  const words = (value: string) => ` ${value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;
  // A city named in the hotel can disambiguate days spent on an outing elsewhere.
  const namedAreas = new Set(areas.filter(place => place && words(name).includes(words(place.name))));
  if (namedAreas.size === 1) return namedAreas.values().next().value;
  // Without a match in the name, require agreement across the entire multi-night stay.
  const firstArea = areas[0];
  if (days.length > 1 && firstArea && areas.every(place => place === firstArea)) return firstArea;
}

export function itineraryChapters(days: Day[]) {
  const chapters: Chapter[] = [];
  for (const day of days) {
    const overnight = day.overnight ? readCitations(day.overnight).text.trim() : '';
    const hotel = day.stay ? readCitations(day.stay.name).text.trim() : '';
    const previous = chapters.at(-1);
    if (overnight && previous?.stay && locationKey(previous.stay.overnight) === locationKey(overnight) &&
      locationKey(previous.stay.hotel) === locationKey(hotel)) {
      previous.days.push(day);
    } else {
      chapters.push({ days: [day], stay: overnight ? { overnight, hotel, place: overnight } : null });
    }
  }
  for (const { stay, days: nights } of chapters) {
    if (!stay) continue;
    const place = locations.get(locationKey(stay.overnight)) ?? hotelArea({ name: stay.overnight, days: nights });
    if (place) stay.place = place.name;
    if (locationKey(stay.hotel) === locationKey(stay.place)) stay.hotel = '';
  }
  return chapters;
}

export function directChapterTransfer(day: Day) {
  const from = locationKey(readCitations(day.startLocation).text);
  const to = day.overnight && locationKey(readCitations(day.overnight).text);
  if (!to || from === to) return undefined;
  return day.items.find(item => item.kind === 'transport' && locationKey(readCitations(item.from).text) === from && locationKey(readCitations(item.to).text) === to);
}

export function tripMapPoint(lat: number, lng: number) {
  const { x, y } = geoToMapPosition(lat, lng);
  return { x: Math.round((160 + x * 0.38) * 10) / 10, y: Math.round((124 - y * 0.38) * 10) / 10 };
}

const coastPoints = coastlineRings.flatMap(ring => ring.map(([lng, lat]) => tripMapPoint(lat, lng)));

export function tripMapFrame(points: Point[]) {
  const anchors = [...coastPoints, ...points];
  const minX = Math.min(...anchors.map(point => point.x));
  const maxX = Math.max(...anchors.map(point => point.x));
  const minY = Math.min(...anchors.map(point => point.y));
  const maxY = Math.max(...anchors.map(point => point.y));
  const ratio = 1.05;
  const width = Math.max(maxX - minX + 48, (maxY - minY + 36) * ratio);
  const height = width / ratio;
  return { x: (minX + maxX - width) / 2, y: (minY + maxY - height) / 2, width, height };
}

export function tripMapLegs(stops: { marker: string; point: Point | null }[]) {
  return stops.slice(1).flatMap((stop, index) => {
    const previous = stops[index];
    const from = previous.point;
    const to = stop.point;
    if (!from || !to) return [];
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const distance = Math.hypot(dx, dy);
    if (distance === 0) return [];

    const direction = { x: dx / distance, y: dy / distance };
    const bend = Math.min(27, Math.max(Math.min(12, distance * 0.7), distance * 0.23));
    // The perpendicular flips on a return leg, so it remains visible alongside the outbound leg.
    const offset = { x: -direction.y * bend, y: direction.x * bend };
    const firstControl = { x: from.x + dx * 0.3 + offset.x, y: from.y + dy * 0.3 + offset.y };
    const lastControl = { x: to.x - dx * 0.3 + offset.x, y: to.y - dy * 0.3 + offset.y };
    const midpoint = { x: (from.x + to.x) / 2 + offset.x * 0.75, y: (from.y + to.y) / 2 + offset.y * 0.75 };
    return [{
      from: previous.marker,
      to: stop.marker,
      path: `M${from.x},${from.y}C${firstControl.x},${firstControl.y} ${lastControl.x},${lastControl.y} ${to.x},${to.y}`,
      midpoint,
      direction,
    }];
  });
}

export function itineraryRoute({ days }: Pick<Itinerary, 'days'>) {
  const first = days[0];
  const last = days.at(-1);
  if (!first || !last) return [];

  const arrival = readCitations(first.startLocation).text.trim();
  const departure = readCitations(last.endLocation).text.trim();
  const visits: Visit[] = [];
  for (const day of days) {
    const place = day.overnight && readCitations(day.overnight).text.trim();
    if (!place) continue;
    const previous = visits.at(-1);
    if (previous && locationKey(previous.name) === locationKey(place)) previous.days.push(day);
    else visits.push({ name: place, days: [day] });
  }
  if (visits.length === 0) {
    const place = readCitations(first.destination).text.trim();
    if (place && ![arrival, departure].some(endpoint => locationKey(endpoint) === locationKey(place))) {
      visits.push({ name: place, days: [] });
    }
  }

  return [
    { name: arrival, marker: 'A', detail: 'Arrival' },
    ...visits.map((visit, index) => {
      const nights = visit.days.length;
      return {
        name: visit.name,
        marker: String(index + 1),
        detail: nights === 0 ? 'Day visit' : `${nights} ${nights === 1 ? 'night' : 'nights'}`,
        area: locations.has(locationKey(visit.name)) ? undefined : hotelArea(visit),
      };
    }),
    { name: departure, marker: 'D', detail: 'Departure' },
  ].map(stop => {
    const area = 'area' in stop ? stop.area : undefined;
    const place = locations.get(locationKey(stop.name)) ?? area;
    return { name: stop.name, marker: stop.marker, detail: stop.detail,
      mapArea: area?.name, point: place ? tripMapPoint(place.lat, place.lng) : null };
  });
}
