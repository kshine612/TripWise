/** Deterministic mock-data generator. Writes the seed JSON files. ALL RECORDS ARE DEMO DATA. */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const dir = path.dirname(fileURLToPath(import.meta.url));
let seed = 7;
const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
const hm = (h: number, m = 0) => h * 60 + m;

const CITIES: Record<string, [number, number]> = {
  Ahmedabad: [23.0300, 72.5600], Gandhinagar: [23.2156, 72.6369], Vadodara: [22.3072, 73.1812], Surat: [21.1702, 72.8311],
  Mumbai: [19.0760, 72.8777], Udaipur: [24.5854, 73.7125], Rajkot: [22.3039, 70.8022], Anand: [22.5645, 72.9289],
  'Mount Abu': [24.5926, 72.7156], Jaipur: [26.9124, 75.7873], Pune: [18.5204, 73.8567], Bhavnagar: [21.7645, 72.1519], Jamnagar: [22.4707, 70.0577],
};
const AREAS = ['Navrangpura','Satellite','Bodakdev','Maninagar','Vastrapur','Paldi','Thaltej','Gota','Naroda','Chandkheda','Prahlad Nagar','Ellisbridge','Ambawadi','Sola','Bopal','Memnagar','Naranpura','Ghatlodia','Vejalpur','Shahibaug'];

type Loc = { id: number; name: string; kind: string; city: string; address: string; lat: number; lng: number; opens: number; closes: number; reliability: number; popularity: number; wheelchair: boolean; isDemo: boolean };
const locations: Loc[] = [], hotels: object[] = [], activities: object[] = [], theatres: object[] = [], restaurants: object[] = [], attractions: object[] = [];

function addLoc(name: string, kind: string, city: string, opens: number, closes: number, extra: Partial<Loc> = {}): number {
  const [lat, lng] = CITIES[city];
  const spread = city === 'Ahmedabad' ? 0.045 : 0.025;
  const id = locations.length + 1;
  locations.push({
    id, name: `${name} (Demo)`, kind, city, address: city === 'Ahmedabad' ? `${AREAS[id % AREAS.length]} area, Ahmedabad (demo address)` : `${city} (demo address)`,
    lat: +(lat + (rnd() - 0.5) * 2 * spread).toFixed(5), lng: +(lng + (rnd() - 0.5) * 2 * spread).toFixed(5),
    opens, closes, reliability: +(0.82 + rnd() * 0.16).toFixed(2), popularity: int(15, 95), wheelchair: rnd() > 0.3, isDemo: true, ...extra,
  });
  return id;
}

// name, category, price/person, premium price/person, minutes, quality, intensity, uniqueness, group suitability, indoor
type A = [string, string, number, number | null, number, number, number, number, number, boolean];
const AHD_ACTIVITIES: A[] = [
  ['Skyjump Trampoline Park','adventure',325,750,120,82,3,80,90,true], ['Summit Climbing Gym','adventure',400,800,90,84,3,78,75,true],
  ['Ridge Rope Course','adventure',450,900,120,85,3,86,85,false], ['Apex Go-Karting','adventure',500,950,60,83,2,75,88,false],
  ['Splash Zone Water Park','adventure',600,1100,210,81,3,70,92,false], ['Laser Strike Arena','gaming',300,550,75,79,2,68,93,true],
  ['Pixel Arcade Hub','gaming',250,500,90,74,1,55,85,true], ['Vortex VR Lab','gaming',350,700,60,80,1,82,70,true],
  ['Strike Lane Bowling','gaming',280,480,75,76,1,58,90,true], ['Lock and Key Escape Room','gaming',450,750,60,86,1,88,92,true],
  ['Clay Circle Pottery Studio','culture',400,850,120,83,1,85,72,true], ['Rangoli Art Workshop','culture',300,600,120,78,1,80,70,true],
  ['Heritage Food Walk','food',350,700,150,87,2,84,80,false], ['Bean Theory Coffee Tasting','food',300,550,75,79,1,72,65,true],
  ['Calm Waves Spa','wellness',700,1400,90,85,1,62,40,true], ['Sunrise Yoga Deck','wellness',200,400,75,76,2,60,60,false],
  ['Riverfront Cycling Trail','nature',150,350,90,77,2,66,78,false], ['Greenfield Bird Camp','nature',200,450,120,81,2,83,72,false],
  ['Lens Walk Photo Tour','photography',300,650,120,82,2,84,68,false], ['Frame Story Studio','photography',350,700,60,75,1,70,66,true],
];
const DEST_ACTIVITIES: A[] = [
  ['Adventure Yard','adventure',450,900,120,83,3,80,88,false], ['Game Dome','gaming',300,550,75,77,1,66,88,true], ['Craft Courtyard','culture',350,700,120,81,1,82,72,true],
];
const HOTEL_NAMES = ['Saffron Stay','Banyan Residency','Lotus Inn','Marigold Suites','Peacock Palace','Neem Tree Lodge','Kite Hostel','Amber Court','Tulsi Guest House','Indigo Nest','Teak Grand','Jasmine Retreat','Monsoon Manor','Copper Door Hotel','Sunbird Premier','Terracotta Haveli','Blue Lantern Inn','Cotton Mill Boutique'];
const REST_NAMES = ['Thali Junction','Dosa Lane','Kathiyawadi Rasoi','Tandoor Tales','Chaat Chowk','Green Leaf Kitchen','Spice Verandah','Khichdi House','Pasta Piazza','Wok Street','Jain Bhojanalay','Rooftop Ember','Filter Kaapi Cafe','Biryani Darbar','Coastal Catch','Millet Bowl','Frankie Corner','Royal Dining Hall'];
const MOVIES = ['The Last Monsoon','Orbit 9','Chai and Chaos','Desert Signal','Paper Kites','The Ninth Over'];
const SHOPPING = ['Law Garden Night Market','Manek Chowk Bazaar','Sindhi Market Lanes','Riverside Sunday Market','Rani no Hajiro Textile Lane','Dhalgarwad Cloth Market','Gujari Flea Market','CG Road Shopping Street','Ashram Road Craft Emporium','Lal Darwaja Market','SG Highway Galleria','Vastrapur Haat','Handloom Heritage Bazaar','Kite Makers Lane','Jewellery Lane Old City','Satellite High Street','Organic Farmers Market','Antique Alley'];
const SIGHTS: [string, string, number, number, boolean][] = [
  ['Sabarmati Ashram','sightseeing',0,90,false], ['Adalaj Stepwell','photography',25,75,false], ['Sidi Saiyyed Mosque','culture',0,30,false], ['Kankaria Lakefront','nature',25,120,false],
  ['Calico Museum of Textiles','culture',0,120,true], ['Hutheesing Jain Temple','culture',0,45,false], ['Bhadra Fort','sightseeing',0,60,false], ['Sarkhej Roza','photography',0,75,false],
  ['Auto World Vintage Car Museum','sightseeing',100,90,true], ['Science City','sightseeing',200,180,true], ['Kite Museum','culture',20,45,true], ['Jhulta Minar','sightseeing',0,30,false],
  ['Vechaar Utensils Museum','culture',60,60,true], ['Thol Bird Sanctuary','nature',60,150,false], ['Indroda Nature Park','nature',40,120,false], ['Riverfront Flower Park','nature',20,75,false],
  ['Old City Pol Walk','photography',0,120,false], ['Amdavad ni Gufa','culture',0,45,true],
];
const DEST_SIGHTS: Record<string, string[]> = {
  Gandhinagar: ['Akshardham Complex','Sarita Udyan'], Vadodara: ['Laxmi Vilas Palace','Sayaji Baug'], Surat: ['Dumas Beach','Surat Castle'],
  Mumbai: ['Gateway of India','Marine Drive'], Udaipur: ['City Palace Udaipur','Fateh Sagar Lake'], Rajkot: ['Watson Museum','Aji Dam Garden'],
  Anand: ['Amul Dairy Visit','Vidyanagar Gardens'], 'Mount Abu': ['Nakki Lake','Sunset Point'], Jaipur: ['Amber Fort','Hawa Mahal'],
  Pune: ['Shaniwar Wada','Sinhagad Viewpoint'], Bhavnagar: ['Victoria Park','Gaurishankar Lake'], Jamnagar: ['Lakhota Lake','Pratap Vilas Grounds'],
};

function addActivity(name: string, a: A, city: string) {
  const [, category, price, premiumPrice, duration, quality, intensity, uniqueness, groupSuitability, indoor] = a;
  const opens = category === 'wellness' ? hm(6) : category === 'food' ? hm(8) : hm(10);
  const locationId = addLoc(name, 'activity', city, opens, indoor ? hm(22) : hm(19, 30));
  activities.push({ id: activities.length + 1, locationId, category, price, premiumPrice, duration, quality, intensity, uniqueness, groupSuitability, indoor, tags: [category, indoor ? 'indoor' : 'outdoor'] });
}
function addHotel(city: string, i: number, price: number) {
  const locationId = addLoc(`${HOTEL_NAMES[i % HOTEL_NAMES.length]}${city === 'Ahmedabad' ? '' : ` ${city}`}`, 'hotel', city, 0, 1440);
  const comfort = price < 1200 ? 2 : price < 2500 ? 3 : price < 4500 ? 4 : 5;
  hotels.push({ id: hotels.length + 1, locationId, roomPrice: price, capacity: price > 3000 ? 3 : 2, mealInclusions: comfort >= 3 ? ['breakfast'] : [], comfort, quality: 52 + comfort * 8 });
}
function addRestaurant(city: string, i: number, cost: number) {
  const name = REST_NAMES[i % REST_NAMES.length];
  const locationId = addLoc(city === 'Ahmedabad' ? name : `${name} ${city}`, 'restaurant', city, hm(7, 30), hm(23));
  const nonveg = ['Tandoor Tales','Biryani Darbar','Coastal Catch','Rooftop Ember','Royal Dining Hall'].includes(name);
  const foodTypes = nonveg ? ['nonveg', 'veg'] : i % 3 === 1 || name.startsWith('Jain') ? ['veg', 'jain'] : ['veg'];
  restaurants.push({ id: restaurants.length + 1, locationId, cuisine: ['Gujarati','South Indian','Kathiyawadi','North Indian','Street food','Multi-cuisine'][i % 6], averageCost: cost, foodTypes, quality: Math.min(95, 62 + Math.round(cost / 20) + int(0, 8)) });
}
function addTheatre(city: string, i: number) {
  const locationId = addLoc(`${['Galaxy','Regal','Silverline','Metro','Starlight'][i % 5]} Cinema ${city} ${i + 1}`, 'theatre', city, hm(9), hm(24));
  const base = [hm(9, 30), hm(12, 45), hm(16), hm(19, 15)];
  for (let s = 0; s < 3; s++) {
    theatres.push({ id: theatres.length + 1, locationId, movie: `${MOVIES[(i + s) % MOVIES.length]} (demo film)`, showtime: base[(i + s) % 4] + (i % 3) * 15, ticketPrice: 150 + 20 * ((i + s) % 8), duration: 135, quality: 66 + ((i * 7 + s * 5) % 22) });
  }
}
function addSight(name: string, city: string, category: string, entryFee: number, duration: number, indoor: boolean) {
  const shop = category === 'shopping';
  const locationId = addLoc(name, 'attraction', city, shop ? hm(11) : indoor ? hm(10) : hm(7), shop ? hm(22, 30) : indoor ? hm(18) : hm(19));
  attractions.push({ id: attractions.length + 1, locationId, category, entryFee, duration, quality: int(68, 92), uniqueness: int(55, 92), indoor });
}

AHD_ACTIVITIES.forEach((a) => addActivity(a[0], a, 'Ahmedabad'));
[600,850,950,1100,1400,1600,1850,2100,2400,2700,3100,3500,3900,4400,4800,5600,6500,1250].forEach((p, i) => addHotel('Ahmedabad', i, p));
[90,110,130,150,160,180,200,220,250,280,300,450,170,320,380,210,100,650].forEach((c, i) => addRestaurant('Ahmedabad', i, c));
for (let i = 0; i < 16; i++) addTheatre('Ahmedabad', i);
SHOPPING.forEach((n, i) => addSight(n, 'Ahmedabad', 'shopping', 0, 60 + (i % 3) * 30, i % 5 === 0));
SIGHTS.forEach(([n, c, f, d, ind]) => addSight(n, 'Ahmedabad', c, f, d, ind));

const OTHER = Object.keys(CITIES).filter((c) => c !== 'Ahmedabad');
OTHER.forEach((city, ci) => {
  DEST_ACTIVITIES.forEach((a) => addActivity(`${city} ${a[0]}`, a, city));
  [900, 1900, 3600].forEach((p, i) => addHotel(city, ci + i * 5, p + int(-100, 200)));
  [130, 240, 420].forEach((c, i) => addRestaurant(city, ci + i * 4 + i, c));
  addTheatre(city, ci);
  DEST_SIGHTS[city].forEach((n, i) => addSight(n, city, i === 0 ? 'sightseeing' : 'nature', i === 0 ? 100 : 0, 100, false));
  addSight(`${city} Central Bazaar`, city, 'shopping', 0, 75, false);
});

const km = (a: [number, number], b: [number, number]) => {
  const r = Math.PI / 180, x = Math.sin(((b[0] - a[0]) * r) / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(((b[1] - a[1]) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
};

const AIRPORTS = ['Ahmedabad','Vadodara','Surat','Mumbai','Udaipur','Rajkot','Jaipur','Pune','Jamnagar','Bhavnagar'];
const stationOf: Record<string, number> = {};
for (const city of Object.keys(CITIES)) {
  const kinds: [string, string][] = [['bus', 'Central Bus Stand']];
  if (city !== 'Mount Abu') kinds.push(['train', 'Junction Railway Station']);
  if (AIRPORTS.includes(city)) kinds.push(['flight', 'Airport']);
  for (const [mode, label] of kinds) stationOf[`${city}:${mode}`] = addLoc(`${city} ${label}`, 'station', city, 0, 1440, { popularity: 90, wheelchair: true });
}

const transportOptions = ([
  ['bike','Own motorbike','fuel',0.95,{ speed: 40, localSpeed: 26, mileage: 45, fuelPrice: 96, parking: 15, tollPerKm: 0, capacity: 2, emission: 0.045, maxKm: 200 }],
  ['car','Own petrol car','fuel',0.95,{ speed: 58, localSpeed: 24, mileage: 15, fuelPrice: 96, parking: 50, tollPerKm: 1.4, capacity: 5, emission: 0.17 }],
  ['car','Own diesel car','fuel',0.94,{ speed: 58, localSpeed: 24, mileage: 18, fuelPrice: 90, parking: 50, tollPerKm: 1.4, capacity: 5, emission: 0.16 }],
  ['cab','Auto rickshaw','metered',0.9,{ speed: 35, localSpeed: 22, baseFare: 30, perKm: 15, waitingPerMin: 1, waitMin: 5, capacity: 3, emission: 0.08, maxKm: 25 }],
  ['cab','Mini cab','metered',0.89,{ speed: 55, localSpeed: 24, baseFare: 60, perKm: 13, waitingPerMin: 2, waitMin: 7, tollPerKm: 1.4, capacity: 4, emission: 0.14 }],
  ['cab','Sedan cab','metered',0.91,{ speed: 58, localSpeed: 24, baseFare: 90, perKm: 17, waitingPerMin: 2, waitMin: 8, tollPerKm: 1.4, capacity: 4, emission: 0.16 }],
  ['cab','SUV cab','metered',0.9,{ speed: 55, localSpeed: 23, baseFare: 130, perKm: 22, waitingPerMin: 3, waitMin: 10, tollPerKm: 1.6, capacity: 6, emission: 0.22 }],
  ['bus','City bus','frequency',0.8,{ localSpeed: 16, fare: 25, waitMin: 10, emission: 0.03 }],
  ['bus','Rapid transit bus','frequency',0.86,{ localSpeed: 20, fare: 30, waitMin: 8, emission: 0.028 }],
  ['train','Metro rail','frequency',0.94,{ localSpeed: 30, fare: 35, waitMin: 8, emission: 0.02 }],
  ['bus','Intercity AC seater','schedule',0.85,{ speed: 48, farePerKm: 1.7, emission: 0.03 }],
  ['bus','Intercity sleeper','schedule',0.83,{ speed: 45, farePerKm: 2.3, emission: 0.032 }],
  ['train','Express sleeper class','schedule',0.82,{ speed: 55, farePerKm: 0.8, emission: 0.015 }],
  ['train','Superfast 3A class','schedule',0.88,{ speed: 68, farePerKm: 1.9, emission: 0.018 }],
  ['train','Intercity chair car','schedule',0.9,{ speed: 75, farePerKm: 1.5, emission: 0.017 }],
  ['flight','Economy flight','schedule',0.84,{ speed: 500, baseFare: 2200, farePerKm: 3.2, emission: 0.13 }],
  ['flight','Flexi flight with baggage','schedule',0.88,{ speed: 500, baseFare: 3000, farePerKm: 4, emission: 0.13, luggage: 250 }],
] as const).map(([mode, name, pricingModel, reliability, params], i) => ({ id: i + 1, mode, name, pricingModel, reliability, params: params as Record<string, number> }));

const schedules: object[] = [];
function service(from: string, to: string, optionName: string, departs: number[]) {
  const o = transportOptions.find((t) => t.name === optionName)!; const p = o.params, mode = o.mode;
  const a = stationOf[`${from}:${mode}`], b = stationOf[`${to}:${mode}`]; if (!a || !b) return;
  const d = km(CITIES[from], CITIES[to]) * (mode === 'flight' ? 1 : 1.2);
  if (mode === 'flight' && d < 250) return;
  const duration = Math.round((d / p.speed) * 60) + (mode === 'flight' ? 40 : 10);
  const fare = Math.round((p.baseFare ?? 0) + d * p.farePerKm);
  for (const [x, y] of [[a, b], [b, a]]) for (const dep of departs) schedules.push({ id: schedules.length + 1, optionId: o.id, originId: x, destinationId: y, departure: dep, arrival: dep + duration, fare });
}
const pairs: [string, string][] = [...OTHER.map((c) => ['Ahmedabad', c] as [string, string]), ['Vadodara','Surat'], ['Surat','Mumbai'], ['Mumbai','Pune'], ['Udaipur','Jaipur'], ['Vadodara','Anand']];
for (const [a, b] of pairs) {
  service(a, b, 'Intercity AC seater', [hm(5, 30), hm(7), hm(9), hm(12), hm(15), hm(17), hm(19), hm(21)]);
  service(a, b, 'Intercity sleeper', [hm(22), hm(23, 15)]);
  service(a, b, 'Express sleeper class', [hm(6), hm(13, 30), hm(20, 30)]);
  service(a, b, 'Superfast 3A class', [hm(8, 15), hm(18)]);
  service(a, b, 'Intercity chair car', [hm(6, 30), hm(16, 45)]);
  service(a, b, 'Economy flight', [hm(7), hm(18, 30)]);
  service(a, b, 'Flexi flight with baggage', [hm(11, 15), hm(21, 15)]);
}

const routes: object[] = [];
for (const [a, b] of pairs) {
  const x = stationOf[`${a}:bus`], y = stationOf[`${b}:bus`];
  const distance = +(km(CITIES[a], CITIES[b]) * 1.2).toFixed(1);
  for (const [o, d] of [[x, y], [y, x]]) routes.push({ originId: o, destinationId: d, distance, duration: Math.round((distance / 55) * 60) });
}

const crowd = locations.filter((l) => ['activity', 'attraction', 'theatre'].includes(l.kind)).flatMap((l) => [
  { locationId: l.id, fromMin: hm(6), toMin: hm(12), level: int(1, 2) },
  { locationId: l.id, fromMin: hm(12), toMin: hm(17), level: int(1, 3) },
  { locationId: l.id, fromMin: hm(17), toMin: hm(24), level: l.popularity > 60 ? 3 : 2 },
]);
// Demo weather repeats daily: hot Ahmedabad afternoons, rainy Mumbai and Mount Abu evenings.
const weather = [{ city: 'Ahmedabad', fromMin: hm(12), toMin: hm(16), condition: 'heat' }, ...['Mumbai', 'Mount Abu'].map((city) => ({ city, fromMin: hm(16), toMin: hm(21), condition: 'rain' }))];
const disruptions = [
  { id: 1, name: 'Activity overruns by 45 minutes', type: 'activity_delay', params: { delayMinutes: 45 } },
  { id: 2, name: 'Heavy traffic adds 40 minutes', type: 'transport_delay', params: { delayMinutes: 40 } },
  { id: 3, name: 'Movie show cancelled', type: 'cancelled_show', params: {} },
  { id: 4, name: 'Restaurant unavailable', type: 'restaurant_unavailable', params: {} },
  { id: 5, name: 'Unexpected expense of ₹400', type: 'unexpected_expense', params: { amount: 400 } },
  { id: 6, name: 'Sudden rain', type: 'weather_change', params: { condition: 'rain' } },
  { id: 7, name: 'Skip an activity', type: 'skip_activity', params: {} },
  { id: 8, name: 'Change the return deadline', type: 'deadline_change', params: {} },
];
const groupExamples = [
  { name: 'Member A', budget: 2000, interests: { adventure: 100, gaming: 60 }, constraints: { food: 'veg', dislikes: ['culture'], flexibility: 0.1 } },
  { name: 'Member B', budget: 1500, interests: { movies: 100, food: 90 }, constraints: { food: 'veg', dislikes: ['wellness'], flexibility: 0 } },
  { name: 'Member C', budget: 2500, interests: { sightseeing: 100, photography: 70 }, constraints: { food: 'any', dislikes: [], flexibility: 0.2 } },
];

const files: Record<string, unknown> = { locations, hotels, activities, theatres, restaurants, attractions, transport: { options: transportOptions, schedules }, routes, crowd, weather, disruptions, group_examples: groupExamples };
for (const [name, data] of Object.entries(files)) writeFileSync(path.join(dir, `${name}.json`), JSON.stringify(data));
console.log({ locations: locations.length, hotels: hotels.length, activities: activities.length, shows: theatres.length, restaurants: restaurants.length, attractions: attractions.length, transport: transportOptions.length, schedules: schedules.length });
