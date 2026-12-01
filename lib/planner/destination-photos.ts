import { readCitations } from './citations';
import type { Day } from './model';

const districts = [
  ['Ampara', 'ampara', 'Arugam Bay', 'Pottuvil', 'Muhudu Maha Viharaya', 'Lahugala', 'Kumana', 'Gal Oya'],
  ['Anuradhapura', 'anuradhapura', 'Ruwanwelisaya', 'Mihintale', 'Isurumuniya', 'Jaya Sri Maha Bodhi', 'Jetavanaramaya', 'Tissa Wewa'],
  ['Badulla', 'badulla', 'Ella', 'Haputale', 'Nine Arch Bridge', 'Little Adam’s Peak', 'Ravana Falls', 'Dunhinda Falls', 'Lipton’s Seat', 'Muthiyangana Temple'],
  ['Batticaloa', 'batticaloa', 'Pasikuda', 'Pasikudah', 'Passikudah', 'Kalkudah', 'Kallady'],
  ['Colombo', 'colombo', 'Lotus Tower', 'Galle Face Green', 'Galle Face', 'Pettah', 'Jami Ul Alfar Mosque', 'Gangaramaya', 'Independence Square', 'Independence Hall', 'Mount Lavinia'],
  ['Galle', 'galle', 'Galle Fort', 'Unawatuna', 'Hikkaduwa', 'Koggala', 'Madu Ganga', 'Balapitiya', 'Bentota', 'Ahungalla'],
  ['Gampaha', 'gampaha', 'Negombo', 'Kelaniya', 'Muthurajawela', 'Henarathgoda', 'Katunayake', 'Bandaranaike International Airport', 'Bandaranaike Airport', 'Colombo International Airport', 'Colombo Airport', 'CMB', 'BIA'],
  ['Hambantota', 'hambantota', 'Bundala', 'Yala', 'Tissamaharama', 'Kirinda', 'Tangalle', 'Rekawa'],
  ['Jaffna', 'jaffna', 'Nallur', 'Delft', 'Neduntheevu', 'Nainativu', 'Casuarina Beach'],
  ['Kalutara', 'kalutara', 'Richmond Castle', 'Barberyn', 'Beruwala', 'Pahiyangala', 'Wadduwa', 'Aluthgama'],
  ['Kandy', 'kandy', 'Temple of the Tooth', 'Peradeniya', 'Hanthana', 'Embekka', 'Gadaladeniya'],
  ['Kegalle', 'kegalle', 'Kitulgala', 'Pinnawala', 'Dedigama'],
  ['Kilinochchi', 'kilinochchi', 'Pooneryn', 'Poonakary'],
  ['Kurunegala', 'kurunegala', 'Yapahuwa', 'Ethugala', 'Panduwasnuwara', 'Ridi Viharaya'],
  ['Mannar', 'mannar', 'Pallimunai', 'Talaimannar', 'Thiruketheeswaram', 'Madhu Shrine'],
  ['Matale', 'matale', 'Sigiriya', 'Dambulla', 'Pidurangala', 'Riverston', 'Aluvihare', 'Knuckles Mountain Range', 'Knuckles'],
  ['Matara', 'matara', 'Mirissa', 'Coconut Tree Hill', 'Weligama', 'Dondra', 'Hiriketiya', 'Hirikatiya', 'Polhena', 'Dickwella'],
  ['Monaragala', 'monaragala', 'Moneragala', 'Buduruwagala', 'Maligawila', 'Yudaganawa', 'Kataragama', 'Wellawaya'],
  ['Mullaitivu', 'mullaitivu', 'Kokkilai', 'Semmalai'],
  ['Nuwara Eliya', 'nuwara-eliya', 'Nuwaraeliya', 'Horton Plains', 'Lake Gregory', 'Hakgala', 'St. Clair’s Falls', 'Nanu Oya', 'Hatton'],
  ['Polonnaruwa', 'polonnaruwa', 'Minneriya', 'Gal Vihara', 'Vatadage', 'Rankoth Vehera', 'Parakrama Samudra', 'Kaduruwela'],
  ['Puttalam', 'puttalam', 'Wilpattu', 'Kalpitiya', 'Anawilundawa', 'Munneswaram', 'Chilaw'],
  ['Ratnapura', 'ratnapura', 'Rathnapura', 'Bopath Ella', 'Kudawa', 'Sinharaja', 'Sri Pada', 'Adam’s Peak', 'Balangoda', 'Udawalawe', 'Uda Walawe'],
  ['Trincomalee', 'trincomalee', 'Trinco', 'Koneswaram', 'Fort Frederick', 'Nilaveli', 'Pigeon Island', 'Kanniya', 'Uppuveli'],
  ['Vavuniya', 'vavuniya', 'Madukanda'],
] as const;

function placeKey(name: string) {
  return name.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

const places = districts.flatMap(([district, id, ...aliases]) =>
  [district, ...aliases].map(name => ({
    key: placeKey(name),
    district,
    src: `/images/district-scrapbooks/${id}.webp`,
  }))
).sort((a, b) => b.key.length - a.key.length);

export function destinationPhotos(destination: string) {
  const selected = new Map<string, { district: string; src: string }>();
  const stops = readCitations(destination).text.split(/[,/+&→;–—]|\s+(?:and|to|via|-)\s+/i);
  for (const stop of stops) {
    const phrase = ` ${placeKey(stop)} `;
    const match = places.find(({ key }) => phrase.includes(` ${key} `));
    if (match && !selected.has(match.src)) selected.set(match.src, { district: match.district, src: match.src });
  }
  return [...selected.values()];
}

export function arrivalPhotosByDay(days: readonly Pick<Day, 'number' | 'destination' | 'overnight' | 'items'>[]) {
  const seenDistricts = new Set<string>();
  const arrivals = new Map<number, ReturnType<typeof destinationPhotos>>();
  for (const [index, day] of days.entries()) {
    const departureOnly = index > 0 && index === days.length - 1 && !day.overnight &&
      day.items.every(item => item.kind === 'transport');
    if (departureOnly) continue;

    const photos = destinationPhotos(day.destination).filter(({ district }) => {
      if (seenDistricts.has(district)) return false;
      seenDistricts.add(district);
      return true;
    });
    if (photos.length) arrivals.set(day.number, photos);
  }
  return arrivals;
}
