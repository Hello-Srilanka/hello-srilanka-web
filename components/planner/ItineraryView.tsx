'use client';

import { Fragment, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowUpRight, Download, ChevronDown, BedDouble, Clock3, Car, Map as RouteMapIcon, MapPin, Sun, Moon, Sunset, Compass, Wallet, Pencil } from 'lucide-react';
import { dateLabel, dayDate, defaults, travellers, tripDates, money, groupBudget, type Itinerary, type Day, type Item, type Cost } from '@/lib/planner/model';
import { readCitations } from '@/lib/planner/citations';
import { arrivalPhotosByDay } from '@/lib/planner/destination-photos';
import { directChapterTransfer, itineraryChapters, itineraryRoute } from '@/lib/planner/trip-route';
import type { ExportSelection } from '@/lib/planner/export';
import ExportPreview from './ExportPreview';
import RevisionDialog from './RevisionDialog';
import TripRoute from './TripRoute';

function formatDuration(minutes: number) {
  const rounded = Math.max(1, Math.round(minutes));
  const hours = Math.floor(rounded / 60);
  const remaining = rounded % 60;
  const hourLabel = hours ? `${hours} ${hours === 1 ? 'hour' : 'hours'}` : '';
  return [hourLabel, remaining ? `${remaining} min` : ''].filter(Boolean).join(' ');
}

function durationLabel({ kind, durationMinutes, bufferMinutes }: Item) {
  const transport = kind === 'transport';
  if (durationMinutes === null) return transport ? 'Travel time to confirm' : 'Visit duration to confirm';

  const label = transport ? 'Estimated travel time' : 'Suggested visit';
  const buffer = bufferMinutes > 0 ? ` + ${formatDuration(bufferMinutes)} buffer` : '';
  return `${label} · ${formatDuration(durationMinutes)}${buffer}`;
}

function CostLabel({ cost, currency, basis }: { cost: Cost; currency: string; basis: string }) {
  return <div className={`journal-cost ${cost.amount === null ? 'unconfirmed' : ''}`}>
    <span>{cost.amount === null ? 'Price to confirm' : `${money(cost.amount, currency)} · group estimate`}</span>
    {cost.amount !== null && basis && <small>{basis}</small>}
  </div>;
}

export default function ItineraryView({ itinerary, newTrip }: { itinerary: Itinerary; newTrip: () => void }) {
  const router = useRouter();
  const [version, setVersion] = useState<Itinerary | null>(null);
  const [tabVersions, setTabVersions] = useState<Itinerary[]>([]);
  const [revising, setRevising] = useState<{ day: number | null; trigger: string } | null>(null);
  const t = version ?? itinerary;
  const firstDay = t.days[0]?.number;
  const [expanded, setExpanded] = useState<number[]>(firstDay === undefined ? [] : [firstDay]);
  const [activeDay, setActiveDay] = useState(firstDay);
  const [exporting, setExporting] = useState<ExportSelection | null>(null);
  const [routeOpen, setRouteOpen] = useState(false);
  const returnFocus = useRef('download-itinerary');

  function openExport(selection: ExportSelection, trigger = 'download-itinerary') {
    returnFocus.current = trigger;
    setExporting(selection);
  }

  function showVersion(next: Itinerary) {
    setVersion(next);
    setRouteOpen(false);
    const day = next.revision?.dayNumber ?? next.days[0]?.number;
    setExpanded(day === undefined ? [] : [day]);
    setActiveDay(day);
    requestAnimationFrame(() => document.getElementById('result-heading')?.focus());
  }

  function acceptRevision(next: Itinerary, saved: boolean) {
    setRevising(null);
    if (saved) { router.push(`/account/itineraries/${next.id}`); return; }
    setTabVersions(old => [...old, ...[t, next].filter(entry => !old.some(known => known.id === entry.id))]);
    showVersion(next);
  }

  if (exporting !== null) return <ExportPreview itinerary={t} initialSelection={exporting} close={() => {
    setExporting(null);
    requestAnimationFrame(() => document.getElementById(returnFocus.current)?.focus());
  }} />;

  const p = t.preferences;
  const allOpen = expanded.length === t.days.length;
  const stops = t.days.map(day => readCitations(day.destination).text);
  const photosByDay = arrivalPhotosByDay(t.days);
  const destinations = stops.filter((destination, index) => index === 0 || destination !== stops[index - 1]);
  const chapters = itineraryChapters(t.days);
  const nights = t.days.filter(day => day.overnight).length;
  const dates = p.undecided ? (p.month === 'Any month' ? 'Flexible dates' : `${p.month} preferred`) : tripDates(p);
  const title = readCitations(t.title);
  const titleBreak = title.text.indexOf(': ');
  const splitTitle = titleBreak >= 8 && titleBreak <= 55;
  const routeStops = itineraryRoute(t);
  const hasRoute = routeStops.some(stop => stop.point);
  const summary = readCitations(t.summary);
  const budget = groupBudget(p);
  const previous = t.revision && tabVersions.find(entry => entry.id === t.revision?.originalId);
  const newer = tabVersions.findLast(entry => entry.revision?.originalId === t.id);

  function openDay(number: number) {
    setActiveDay(number);
    setExpanded(old => old.includes(number) ? old : [...old, number]);
  }

  function renderDay(day: Day) {
    const open = expanded.includes(day.number);
    const date = dayDate(p, day.number - 1);
    const destination = readCitations(day.destination).text;
    const arrivalPhoto = photosByDay.get(day.number)?.[0];
    const end = readCitations(day.endLocation).text;
    const start = readCitations(day.startLocation).text;
    const highlights = readCitations(day.highlights);
    const departure = !day.overnight && (t.days.length > 1 || destination === end);
    const metadata = [date ? dateLabel(date) : '', departure && destination === end && !arrivalPhoto ? '' : destination].filter(Boolean).join(' · ');
    const stay = day.stay;
    const stayDescription = readCitations(stay?.description ?? '');
    const stayBasis = readCitations(stay?.cost.basis ?? '');

    return <section className={`journal-day${open ? ' expanded' : ''}${departure ? ' journal-day-ticket' : ''}`} id={`journal-day-${day.number}`} tabIndex={-1} key={day.number}>
      <h3 className="journal-day-heading">
        <button type="button" className="journal-day-toggle" aria-expanded={open} aria-controls={`day-${day.number}`} onClick={() => {
          setActiveDay(day.number);
          setExpanded(old => open ? old.filter(number => number !== day.number) : [...old, day.number]);
        }}>
          <span className="journal-day-number">Day {day.number}</span>
          <span className="journal-day-title">
            <strong className="journal-day-highlight">{departure ? 'Departure' : highlights.text || destination}</strong>
            {metadata && <span>{metadata}</span>}
            {departure && <span className="journal-day-highlight">{highlights.text}</span>}
          </span>
          <ChevronDown size={20} aria-hidden="true" />
          {!open && arrivalPhoto && <Image className="journal-arrival-art" src={arrivalPhoto.src} alt="" width={630} height={1120} unoptimized />}
        </button>
      </h3>
      <div id={`day-${day.number}`} className="journal-day-body" hidden={!open}>
        <div className="journal-day-tools">
          {(!day.overnight || start !== end) && <span><MapPin size={15} aria-hidden="true" />{start === end ? start : `${start} → ${end}`}</span>}
          <div className="journal-day-actions">
            <button id={`revise-day-${day.number}`} type="button" onClick={() => setRevising({ day: day.number, trigger: `revise-day-${day.number}` })}><Pencil size={15} aria-hidden="true" /> Revise this day</button>
            <button id={`download-day-${day.number}`} type="button" onClick={() => openExport(day.number, `download-day-${day.number}`)}><Download size={15} aria-hidden="true" /> Save this day</button>
          </div>
        </div>
        <div className="journal-day-spread">
          {open && arrivalPhoto && <figure className="journal-district-spread">
            <Image src={arrivalPhoto.src} alt="" width={630} height={1120} unoptimized />
            <figcaption>{arrivalPhoto.district} District scrapbook</figcaption>
          </figure>}
          <div className="journal-day-schedule">
            <ol className="journal-timeline">{day.items.map((item, itemIndex) => {
              const Icon = item.kind === 'transport' ? Car : item.period === 'Evening' ? Moon : item.period === 'Afternoon' ? Sunset : Sun;
              const itemTitle = readCitations(item.title);
              const description = readCitations(item.description);
              const basis = readCitations(item.cost.basis);
              return <li className={`journal-stop ${item.kind}`} key={itemIndex}>
                <span className="journal-stop-icon" aria-hidden="true"><Icon size={17} /></span>
                <div className="journal-stop-card">
                  <p className="journal-stop-kind">{item.period} · {item.kind === 'transport' ? 'Transport' : 'Activity'}</p>
                  <h4 className="journal-stop-title">{itemTitle.text}</h4>
                  {item.kind === 'transport' && <p className="journal-transfer">{readCitations(item.from).text} → {readCitations(item.to).text}</p>}
                  <p>{description.text}</p>
                  <div className="journal-item-meta">
                    <span><Clock3 size={15} aria-hidden="true" />{durationLabel(item)}</span>
                    <CostLabel cost={item.cost} currency={p.currency} basis={basis.text} />
                  </div>
                </div>
              </li>;
            })}</ol>
            {stay ? <details className="journal-stay">
              <summary><BedDouble size={17} aria-hidden="true" /> Overnight details <ChevronDown size={16} aria-hidden="true" /></summary>
              <div>
                <p><strong>{readCitations(stay.name).text}</strong></p>
                <p>{stayDescription.text}</p>
                <CostLabel cost={stay.cost} currency={p.currency} basis={stayBasis.text} />
                <small className="journal-stay-note">Confirm rooms and availability with the provider.</small>
              </div>
            </details> : !day.overnight && <div className="journal-departure">
              <Compass size={20} aria-hidden="true" />
              <span><strong>Depart from {end}</strong><small>Confirm your transfer and departure details.</small></span>
            </div>}
          </div>
        </div>
      </div>
    </section>;
  }

  return <article className="journal-page">
    <header className="journal-cover">
      <div className="journal-cover-main">
        <div className="journal-cover-copy">
          <p className="eyebrow">Island Journal{t.mode === 'sample' && <span className="journal-sample-label"> · Sample itinerary</span>}</p>
          <h1 id="result-heading" tabIndex={-1}>{splitTitle ? title.text.slice(0, titleBreak) : title.text}</h1>
          {splitTitle && <p className="journal-cover-deck">{title.text.slice(titleBreak + 2)}</p>}
          <ul className="journal-facts" aria-label="Trip at a glance">
            <li>{t.days.length} {t.days.length === 1 ? 'day' : 'days'}{nights > 0 && ` · ${nights} ${nights === 1 ? 'night' : 'nights'}`}</li>
            <li>{dates}</li>
            <li>{travellers(p)}{p.children > 0 && ` (ages ${p.ages.join(', ')})`}</li>
            <li>{p.pace} pace</li>
          </ul>
          {t.revision && <p className="journal-revision-version">{t.revision.dayNumber === null ? 'Whole-trip revision' : `Day ${t.revision.dayNumber} revision`} · {previous
            ? <button type="button" onClick={() => showVersion(previous)}>View previous version</button>
            : <Link href={`/account/itineraries/${t.revision.originalId}`}>View previous version</Link>}</p>}
          {newer && <p className="journal-revision-version"><button type="button" onClick={() => showVersion(newer)}>View newer revision</button></p>}
        </div>
        <div className="journal-cover-photo">
          <Image src="/images/hero-train.webp" alt="" fill sizes="(max-width: 700px) 90vw, 505px" />
        </div>
      </div>
      <div className="journal-cover-actions">
        {hasRoute && <button type="button" className="journal-download" aria-controls="journal-route-panel" aria-expanded={routeOpen} onClick={() => setRouteOpen(open => !open)}><RouteMapIcon size={16} aria-hidden="true" /> {routeOpen ? 'Hide route' : 'View route'}</button>}
        <button type="button" id="revise-itinerary" className="journal-download" aria-label="Revise itinerary" onClick={() => setRevising({ day: null, trigger: 'revise-itinerary' })}>
          <Pencil size={16} aria-hidden="true" /><span className="journal-action-wide">Revise itinerary</span><span className="journal-action-short">Revise</span>
        </button>
        <button type="button" id="download-itinerary" className="journal-download journal-download-primary" onClick={() => openExport('full')}><Download size={17} aria-hidden="true" /> Download PDF</button>
      </div>
    </header>

    {hasRoute && <div id="journal-route-panel" hidden={!routeOpen}>{routeOpen && <TripRoute stops={routeStops} />}</div>}

    <section className="journal-itinerary" aria-labelledby="journal-itinerary-heading">
      <div className="journal-days-heading">
        <h2 id="journal-itinerary-heading">Day-by-day itinerary</h2>
        <a className="plan-text" href="#journal-details">Costs &amp; trip details</a>
      </div>
      <div className="journal-itinerary-layout">
        <nav className="journal-day-nav" aria-label="Jump to an itinerary day">
          {t.days.map((day, index) => <a key={day.number} href={`#journal-day-${day.number}`} aria-current={activeDay === day.number ? 'location' : undefined} onClick={() => openDay(day.number)}>
            <span>Day {day.number}</span>{destinations.length > 1 && <strong>{!day.overnight && stops[index] === readCitations(day.endLocation).text ? 'Departure' : stops[index]}</strong>}
          </a>)}
        </nav>
        <div className="journal-agenda">
          <div className="journal-days">
            {chapters.map(({ days, stay }, index) => {
              const first = days[0];
              if (!stay) return renderDay(first);
              const previousStay = chapters[index - 1]?.stay;
              const transfer = previousStay ? directChapterTransfer(first) : undefined;

              return <Fragment key={first.number}>
                {previousStay && <div className="journal-chapter-transfer">
                  <span className="journal-chapter-transfer-icon"><ArrowDown size={18} aria-hidden="true" /></span>
                  <div>
                    <strong>{previousStay.place === stay.place ? `Change of stay in ${stay.place}` : `${previousStay.place} → ${stay.place}`}</strong>
                    {transfer && <small>{readCitations(transfer.title).text} · {transfer.sourceIds.length ? durationLabel(transfer) : 'Travel time to confirm'}</small>}
                  </div>
                  <a href={`#journal-day-${first.number}`} onClick={() => openDay(first.number)}>See Day {first.number}</a>
                </div>}
                <div className="journal-chapter">{days.map(renderDay)}</div>
              </Fragment>;
            })}
          </div>
          {photosByDay.size > 0 && <a className="journal-photo-credits" href="/images/district-collages/credits.html" target="_blank" rel="noreferrer">Destination photo credits</a>}
          {t.days.length > 1 && <button type="button" className="plan-text journal-expand" onClick={() => setExpanded(allOpen ? [] : t.days.map(day => day.number))}>{allOpen ? 'Collapse all days' : 'Expand all days'}<ChevronDown size={16} aria-hidden="true" /></button>}
        </div>
      </div>
    </section>

    <section className="journal-details" id="journal-details" aria-labelledby="journal-details-heading" tabIndex={-1}>
      <h2 id="journal-details-heading">Costs &amp; trip details</h2>
      <details className="journal-budget" open>
        <summary><Wallet size={19} aria-hidden="true" /><span><strong>{t.knownCost === null ? 'Prices still to confirm' : `${money(t.knownCost, p.currency)} in known group costs`}</strong><small>{t.knownCost === null ? 'Budget target and estimated costs' : 'Partial estimate for the group'}</small></span><ChevronDown size={18} aria-hidden="true" /></summary>
        <div>
          <p>{budget === null ? 'No group budget was set.' : `Group budget target: ${money(budget, p.currency)}.`} International flights are excluded.</p>
          {t.unknownCosts.length > 0 && <p><strong>Still to confirm:</strong> {t.unknownCosts.map(cost => readCitations(cost).text).join(', ')}.</p>}
          <p>Confirm prices and availability before booking.</p>
        </div>
      </details>
      <section className="journal-overview">
        <h3>Trip overview</h3>
        <p>{summary.text}</p>
        {p.transport !== defaults.transport && <p><strong>Preferred transport:</strong> {p.transport}</p>}
      </section>
      <div className="journal-notes">
        {[{ label: 'Planning assumptions', notes: t.assumptions }, { label: 'Before you go', notes: t.caveats }].map(({ label, notes }) => <section key={label}>
          <h3>{label}</h3>
          <ul>{notes.map((note, index) => <li key={index}>{readCitations(note).text}</li>)}</ul>
        </section>)}
      </div>
    </section>
    <footer className="journal-finish"><button type="button" className="plan-text" onClick={newTrip}>Plan another trip <ArrowUpRight size={16} aria-hidden="true" /></button></footer>
    {revising && <RevisionDialog itinerary={t} initialDay={revising.day} accept={acceptRevision} close={() => {
      const trigger = revising.trigger;
      setRevising(null);
      requestAnimationFrame(() => document.getElementById(trigger)?.focus());
    }} />}
  </article>;
}
