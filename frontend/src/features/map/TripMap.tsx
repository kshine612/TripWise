import { useEffect } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import type { Leg, Point, Stop } from '../../types';
import { clean, fmtTime } from '../../utils/format';

const pin = (text: string, cls = '') => L.divIcon({ className: '', html: `<div class="pin ${cls}">${text}</div>`, iconSize: [26, 26], iconAnchor: [13, 13] });
const COLORS: Record<string, string> = { walk: '#64748b', cab: '#e2861b', bus: '#2563eb', train: '#7c3aed', flight: '#db2777', car: '#0f6d70', bike: '#0f6d70' };

function Fit({ points }: { points: [number, number][] }) {
  const map = useMap();
  useEffect(() => { if (points.length) map.fitBounds(L.latLngBounds(points), { padding: [30, 30], maxZoom: 15, animate: false }); }, [map, JSON.stringify(points)]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
function Pick({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onPick(+e.latlng.lat.toFixed(5), +e.latlng.lng.toFixed(5)) });
  return null;
}
const Tiles = () => <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />;

export function TripMap({ origin, stops, legs }: { origin: Point; stops: Stop[]; legs: Leg[] }) {
  const points: [number, number][] = [[origin.lat, origin.lng], ...stops.map((s) => [s.lat, s.lng] as [number, number])];
  let n = 0;
  return (
    <MapContainer center={[origin.lat, origin.lng]} zoom={12} className="h-[26rem] w-full rounded-xl">
      <Tiles />
      <Fit points={points} />
      <Marker position={[origin.lat, origin.lng]} icon={pin('⌂', 'home')}><Popup>{origin.name}</Popup></Marker>
      {stops.filter((s) => s.type !== 'rest').map((s) => <Marker key={s.key} position={[s.lat, s.lng]} icon={pin(String(++n))}><Popup>{clean(s.name)}<br />{fmtTime(s.start)}</Popup></Marker>)}
      {legs.map((l, i) => <Polyline key={i} positions={l.path} pathOptions={{ color: COLORS[l.mode], weight: 4, opacity: 0.75, dashArray: l.mode === 'walk' || l.mode === 'flight' ? '6 8' : undefined }} />)}
    </MapContainer>
  );
}

export function PickerMap({ value, onPick }: { value: Point; onPick: (lat: number, lng: number) => void }) {
  return (
    <MapContainer center={[value.lat, value.lng]} zoom={11} className="h-52 w-full rounded-xl">
      <Tiles />
      <Pick onPick={onPick} />
      <Fit points={[[value.lat, value.lng]]} />
      <Marker position={[value.lat, value.lng]} icon={pin('⌂', 'home')} />
    </MapContainer>
  );
}
