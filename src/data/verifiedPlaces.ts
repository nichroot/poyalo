import { ItineraryStop } from '../types/itinerary';

export interface VerifiedLandmark {
  name: string;
  aliases?: string[];
  category: ItineraryStop['category'];
  lat: number;
  lng: number;
  district: string;
  openTime: string;
  closeTime: string;
  closedDays: number[]; // 0=Sunday..6=Saturday
  durationMinutes: number;
  entryCost: number; // Local currency (0 = free)
  isOutdoor: boolean;
  idealForSunset?: boolean;
  notes: string;
}

export interface VerifiedCityData {
  key: string;
  name: string;
  country: string;
  currency: string;
  currencySymbol: string;
  usdRate: number; // Approximate 1 local unit -> USD multiplier for optional comparison
  lat: number;
  lng: number;
  dailyFoodEstimate: number;
  themes: string[];
  landmarks: VerifiedLandmark[];
}

export const VERIFIED_CITIES: Record<string, VerifiedCityData> = {
  tokyo: {
    key: 'tokyo',
    name: 'Tokyo',
    country: 'Japan',
    currency: 'JPY',
    currencySymbol: '¥',
    usdRate: 0.0067,
    lat: 35.6762,
    lng: 139.6503,
    dailyFoodEstimate: 4500,
    themes: [
      'Historic Asakusa & Edo Heritage',
      'Cyberpunk Shibuya & Harajuku',
      'Imperial Gardens & Waterfront Odaiba',
      'Ueno Museums & Akihabara',
      'Roppongi Skyline & Tsukiji Bites'
    ],
    landmarks: [
      { name: 'Senso-ji Temple & Nakamise-dori', aliases: ['sensoji', 'senso-ji', 'asakusa'], category: 'heritage', lat: 35.7148, lng: 139.7967, district: 'Asakusa', openTime: '06:00', closeTime: '17:00', closedDays: [], durationMinutes: 90, entryCost: 0, isOutdoor: true, notes: 'Tokyo’s oldest Buddhist temple founded in 645 AD' },
      { name: 'Tsukiji Outer Market Food Crawl', aliases: ['tsukiji'], category: 'food', lat: 35.6655, lng: 139.7707, district: 'Tsukiji', openTime: '06:00', closeTime: '14:00', closedDays: [0, 3], durationMinutes: 90, entryCost: 2200, isOutdoor: true, notes: 'Fresh tamagoyaki, wagyu skewers and sushi; most stalls close early afternoon' },
      { name: 'National Museum of Western Art', aliases: ['western art', 'ueno museum'], category: 'museum', lat: 35.7154, lng: 139.7758, district: 'Ueno', openTime: '09:30', closeTime: '17:30', closedDays: [1], durationMinutes: 90, entryCost: 500, isOutdoor: false, notes: 'Le Corbusier UNESCO-listed architecture in Ueno Park (closed Mondays)' },
      { name: 'Akihabara Electric Town', aliases: ['akihabara'], category: 'souk', lat: 35.6984, lng: 139.7731, district: 'Akihabara', openTime: '10:00', closeTime: '21:00', closedDays: [], durationMinutes: 90, entryCost: 0, isOutdoor: true, notes: 'Retro gaming arcades, anime collectibles, and electronics alleys' },
      { name: 'Meiji Jingu Shrine & Forest Walk', aliases: ['meiji jingu', 'meiji shrine'], category: 'heritage', lat: 35.6764, lng: 139.6993, district: 'Harajuku', openTime: '06:00', closeTime: '18:00', closedDays: [], durationMinutes: 75, entryCost: 0, isOutdoor: true, notes: 'Sacred evergreen forest in the heart of the metropolis' },
      { name: 'Harajuku Takeshita-dori & Cat Street', aliases: ['harajuku', 'takeshita'], category: 'souk', lat: 35.6716, lng: 139.7031, district: 'Harajuku', openTime: '10:30', closeTime: '20:00', closedDays: [], durationMinutes: 75, entryCost: 1200, isOutdoor: true, notes: 'Vibrant street fashion, artisan coffee and crepes' },
      { name: 'Shibuya Sky 360° Sunset Deck', aliases: ['shibuya sky'], category: 'viewpoint', lat: 35.6585, lng: 139.7022, district: 'Shibuya', openTime: '10:00', closeTime: '22:30', closedDays: [], durationMinutes: 75, entryCost: 2500, isOutdoor: true, idealForSunset: true, notes: 'Open-air rooftop deck above Shibuya Scramble; book sunset slot in advance' },
      { name: 'Roppongi Hills Mori Tower Sunset', aliases: ['roppongi hills', 'mori tower'], category: 'viewpoint', lat: 35.6605, lng: 139.7292, district: 'Roppongi', openTime: '10:00', closeTime: '22:00', closedDays: [], durationMinutes: 75, entryCost: 2000, isOutdoor: true, idealForSunset: true, notes: 'Panoramic view of illuminated Tokyo Tower' },
      { name: 'Imperial Palace East Gardens', aliases: ['imperial palace'], category: 'heritage', lat: 35.6869, lng: 139.7574, district: 'Chiyoda', openTime: '09:00', closeTime: '16:30', closedDays: [1, 5], durationMinutes: 75, entryCost: 0, isOutdoor: true, notes: 'Historic stone castle ruins and Edo moats (closed Mondays & Fridays)' },
      { name: 'TeamLab Planets Immersive Digital Art', aliases: ['teamlab', 'teamlab planets'], category: 'museum', lat: 35.6491, lng: 139.7898, district: 'Toyosu', openTime: '09:00', closeTime: '22:00', closedDays: [], durationMinutes: 105, entryCost: 3800, isOutdoor: false, notes: 'Barefoot walk-through digital light installations in Toyosu' },
      { name: 'Odaiba Seaside Park & Rainbow Bridge', aliases: ['odaiba'], category: 'viewpoint', lat: 35.6308, lng: 139.7764, district: 'Odaiba', openTime: '00:00', closeTime: '23:59', closedDays: [], durationMinutes: 75, entryCost: 0, isOutdoor: true, idealForSunset: true, notes: 'Tokyo Bay waterfront promenade and sunset views' }
    ]
  },
  paris: {
    key: 'paris',
    name: 'Paris',
    country: 'France',
    currency: 'EUR',
    currencySymbol: '€',
    usdRate: 1.08,
    lat: 48.8566,
    lng: 2.3522,
    dailyFoodEstimate: 45,
    themes: [
      'Classical Monuments & Historic Seine',
      'Bohemian Montmartre & Art Cafés',
      'Left Bank Museums & Luxembourg',
      'Marais Mansions & Covered Markets'
    ],
    landmarks: [
      { name: 'Sainte-Chapelle & Île de la Cité', aliases: ['sainte-chapelle', 'sainte chapelle'], category: 'heritage', lat: 48.8554, lng: 2.3450, district: 'Île de la Cité', openTime: '09:00', closeTime: '17:00', closedDays: [], durationMinutes: 75, entryCost: 13, isOutdoor: false, notes: '13th-century radiant Gothic stained glass windows' },
      { name: 'Louvre Courtyard & Tuileries Garden', aliases: ['louvre', 'tuileries'], category: 'heritage', lat: 48.8606, lng: 2.3376, district: '1st Arr.', openTime: '09:00', closeTime: '18:00', closedDays: [2], durationMinutes: 120, entryCost: 22, isOutdoor: true, notes: 'Pei glass pyramid and royal palace promenade (museum closed Tuesdays)' },
      { name: 'Marché des Enfants Rouges Food Market', aliases: ['enfants rouges'], category: 'food', lat: 48.8628, lng: 2.3622, district: 'Le Marais', openTime: '08:30', closeTime: '20:30', closedDays: [1], durationMinutes: 75, entryCost: 18, isOutdoor: true, notes: 'Paris’ oldest covered food market dating back to 1615 (closed Mondays)' },
      { name: 'Musée d’Orsay Impressionist Masterpieces', aliases: ['orsay', 'musee d\'orsay'], category: 'museum', lat: 48.8600, lng: 2.3266, district: '7th Arr.', openTime: '09:30', closeTime: '18:00', closedDays: [1], durationMinutes: 120, entryCost: 16, isOutdoor: false, notes: 'Monet, Van Gogh and Degas in a grand Beaux-Arts railway station (closed Mondays)' },
      { name: 'Saint-Germain-des-Prés Historic Cafés', aliases: ['saint-germain', 'cafe de flore'], category: 'food', lat: 48.8540, lng: 2.3328, district: 'Saint-Germain', openTime: '07:30', closeTime: '23:30', closedDays: [], durationMinutes: 60, entryCost: 15, isOutdoor: true, notes: 'Sartre and Simone de Beauvoir legendary writing haunts' },
      { name: 'Musée Rodin Sculpture Gardens', aliases: ['rodin'], category: 'museum', lat: 48.8553, lng: 2.3158, district: '7th Arr.', openTime: '10:00', closeTime: '18:30', closedDays: [1], durationMinutes: 90, entryCost: 14, isOutdoor: true, notes: 'The Thinker sculpture surrounded by rose gardens (closed Mondays)' },
      { name: 'Trocadéro Terrace Sunset over Eiffel Tower', aliases: ['trocadero', 'eiffel'], category: 'viewpoint', lat: 48.8616, lng: 2.2893, district: 'Trocadéro', openTime: '00:00', closeTime: '23:59', closedDays: [], durationMinutes: 75, entryCost: 0, isOutdoor: true, idealForSunset: true, notes: 'Golden hour vantage point with hourly Eiffel light sparkles' },
      { name: 'Montmartre Sacré-Cœur Sunset Steps', aliases: ['montmartre', 'sacre-coeur'], category: 'viewpoint', lat: 48.8867, lng: 2.3431, district: 'Montmartre', openTime: '06:30', closeTime: '22:30', closedDays: [], durationMinutes: 90, entryCost: 0, isOutdoor: true, idealForSunset: true, notes: 'Hilltop basilica overlooking the entire sea of Parisian zinc roofs' }
    ]
  },
  rome: {
    key: 'rome',
    name: 'Rome',
    country: 'Italy',
    currency: 'EUR',
    currencySymbol: '€',
    usdRate: 1.08,
    lat: 41.9028,
    lng: 12.4964,
    dailyFoodEstimate: 40,
    themes: [
      'Imperial Antiquities & Roman Forum',
      'Vatican Splendors & Trastevere',
      'Baroque Fountains & Historic Piazzas'
    ],
    landmarks: [
      { name: 'Colosseum & Roman Forum Sacred Way', aliases: ['colosseum', 'roman forum'], category: 'heritage', lat: 41.8902, lng: 12.4922, district: 'Centro Storico', openTime: '08:30', closeTime: '19:00', closedDays: [], durationMinutes: 135, entryCost: 18, isOutdoor: true, notes: 'Center of the Roman Empire and gladiatorial arena' },
      { name: 'Pantheon & Caravaggio in San Luigi', aliases: ['pantheon'], category: 'heritage', lat: 41.8986, lng: 12.4769, district: 'Pigna', openTime: '09:00', closeTime: '19:00', closedDays: [], durationMinutes: 60, entryCost: 5, isOutdoor: false, notes: '2,000-year-old unreinforced concrete dome' },
      { name: 'Campo de’ Fiori Artisan Market', aliases: ['campo de fiori'], category: 'food', lat: 41.8956, lng: 12.4722, district: 'Parione', openTime: '07:00', closeTime: '14:00', closedDays: [0], durationMinutes: 60, entryCost: 15, isOutdoor: true, notes: 'Morning Roman produce, cheeses and pizza al taglio (closed Sundays)' },
      { name: 'Pincio Terrace Sunset over Piazza del Popolo', aliases: ['pincio'], category: 'viewpoint', lat: 41.9112, lng: 12.4779, district: 'Villa Borghese', openTime: '06:00', closeTime: '23:00', closedDays: [], durationMinutes: 60, entryCost: 0, isOutdoor: true, idealForSunset: true, notes: 'Classic sunset vista looking towards St. Peter’s dome' },
      { name: 'Vatican Museums & Sistine Chapel', aliases: ['vatican', 'sistine chapel'], category: 'museum', lat: 41.9065, lng: 12.4536, district: 'Vatican', openTime: '08:00', closeTime: '19:00', closedDays: [0], durationMinutes: 150, entryCost: 20, isOutdoor: false, notes: 'Michelangelo ceiling frescoes and Raphael rooms (closed Sundays except last Sunday)' },
      { name: 'Castel Sant’Angelo Fortress & Bridge', aliases: ['castel sant angelo'], category: 'heritage', lat: 41.9031, lng: 12.4663, district: 'Borgo', openTime: '09:00', closeTime: '19:30', closedDays: [1], durationMinutes: 75, entryCost: 16, isOutdoor: true, notes: 'Hadrian mausoleum overlooking the Tiber River (closed Mondays)' },
      { name: 'Trastevere Cobblestone Walk & Osterias', aliases: ['trastevere'], category: 'food', lat: 41.8894, lng: 12.4706, district: 'Trastevere', openTime: '11:30', closeTime: '23:30', closedDays: [], durationMinutes: 90, entryCost: 22, isOutdoor: true, notes: 'Authentic cacio e pepe and carbonara in historic alleyways' },
      { name: 'Gianicolo Hill Sunset Panorama', aliases: ['gianicolo'], category: 'viewpoint', lat: 41.8914, lng: 12.4614, district: 'Trastevere', openTime: '00:00', closeTime: '23:59', closedDays: [], durationMinutes: 60, entryCost: 0, isOutdoor: true, idealForSunset: true, notes: 'Elevated viewpoint overlooking all seven hills of Rome' }
    ]
  },
  dubai: {
    key: 'dubai',
    name: 'Dubai',
    country: 'United Arab Emirates',
    currency: 'AED',
    currencySymbol: 'AED ',
    usdRate: 0.272,
    lat: 25.2048,
    lng: 55.2708,
    dailyFoodEstimate: 120,
    themes: [
      'Al Fahidi Heritage & Creek Lore',
      'Modern Skyline & Architectural Wonders',
      'Deira Gold & Spice Trade Route'
    ],
    landmarks: [
      { name: 'Al Fahidi Historic District & Wind Towers', aliases: ['al fahidi', 'bastakiya'], category: 'heritage', lat: 25.2636, lng: 55.2972, district: 'Bur Dubai', openTime: '08:00', closeTime: '20:00', closedDays: [], durationMinutes: 90, entryCost: 0, isOutdoor: true, notes: '19th-century Barajeel passive cooling architecture' },
      { name: 'Dubai Coffee Museum & Cultural Majlis', aliases: ['coffee museum'], category: 'museum', lat: 25.2643, lng: 55.2994, district: 'Al Fahidi', openTime: '09:00', closeTime: '17:00', closedDays: [5], durationMinutes: 60, entryCost: 10, isOutdoor: false, notes: 'Traditional Arabic Gahwa roasting and hospitality history (closed Fridays)' },
      { name: 'Dubai Creek Traditional Abra Sunset Cruise', aliases: ['abra', 'dubai creek'], category: 'viewpoint', lat: 25.2673, lng: 55.2981, district: 'Dubai Creek', openTime: '06:00', closeTime: '23:30', closedDays: [], durationMinutes: 45, entryCost: 2, isOutdoor: true, idealForSunset: true, notes: '1 AED wooden abra crossing between Bur Dubai and Deira at golden hour' },
      { name: 'Spice & Gold Souks Deira', aliases: ['gold souk', 'spice souk', 'deira'], category: 'souk', lat: 25.2712, lng: 55.2980, district: 'Deira', openTime: '10:00', closeTime: '22:00', closedDays: [], durationMinutes: 90, entryCost: 0, isOutdoor: true, notes: 'Saffron, frankincense, cardamom and traditional jewelry (Friday mornings quieter until 14:00)' },
      { name: 'Museum of the Future Interactive Galleries', aliases: ['museum of the future'], category: 'museum', lat: 25.2192, lng: 55.2819, district: 'Trade Centre', openTime: '09:30', closeTime: '21:00', closedDays: [], durationMinutes: 120, entryCost: 149, isOutdoor: false, notes: 'Torus architectural marvel with Arabic calligraphy; book tickets weeks ahead' },
      { name: 'Dubai Frame Sky Glass Walkway', aliases: ['dubai frame'], category: 'viewpoint', lat: 25.2355, lng: 55.3003, district: 'Zabeel', openTime: '09:00', closeTime: '21:00', closedDays: [], durationMinutes: 75, entryCost: 50, isOutdoor: false, notes: '150-meter bridge visually framing Old Dubai and Downtown' },
      { name: 'Dubai Mall & Downtown Boulevard', aliases: ['dubai mall', 'downtown'], category: 'souk', lat: 25.1985, lng: 55.2796, district: 'Downtown Dubai', openTime: '10:00', closeTime: '23:59', closedDays: [], durationMinutes: 90, entryCost: 0, isOutdoor: false, notes: 'Grand atrium, aquarium facade and Dubai Fountain boardwalk' },
      { name: 'Burj Khalifa At The Top Sunset Deck', aliases: ['burj khalifa'], category: 'viewpoint', lat: 25.1972, lng: 55.2744, district: 'Downtown Dubai', openTime: '08:00', closeTime: '23:00', closedDays: [], durationMinutes: 90, entryCost: 179, isOutdoor: true, idealForSunset: true, notes: 'Observation deck on Level 124/125 overlooking fountain show' }
    ]
  },
  kozhikode: {
    key: 'kozhikode',
    name: 'Kozhikode',
    country: 'India',
    currency: 'INR',
    currencySymbol: '₹',
    usdRate: 0.012,
    lat: 11.2588,
    lng: 75.7804,
    dailyFoodEstimate: 800,
    themes: [
      'Beypore Uru Maritime Shipyards',
      'Sweetmeat Street & Malabar Cuisine'
    ],
    landmarks: [
      { name: 'Beypore Uru Dhow Shipyards', aliases: ['beypore'], category: 'heritage', lat: 11.1636, lng: 75.8037, district: 'Beypore', openTime: '08:30', closeTime: '17:30', closedDays: [0], durationMinutes: 90, entryCost: 0, isOutdoor: true, notes: '1,500-year-old tradition of hand-crafting 400-ton teak dhows' },
      { name: 'Valiyangadi (Big Bazaar) Spice Warehouses', aliases: ['valiyangadi', 'big bazaar'], category: 'souk', lat: 11.2485, lng: 75.7770, district: 'Valiyangadi', openTime: '09:00', closeTime: '20:00', closedDays: [0], durationMinutes: 75, entryCost: 0, isOutdoor: true, notes: 'Historic maritime trading warehouses for Malabar black pepper' },
      { name: 'SM Street (Sweetmeat Street) Halwa Tasting', aliases: ['sm street', 'sweetmeat street'], category: 'food', lat: 11.2535, lng: 75.7824, district: 'Mithai Theruvu', openTime: '10:00', closeTime: '22:00', closedDays: [], durationMinutes: 75, entryCost: 350, isOutdoor: true, notes: 'Tasting authentic black wheat Kozhikode halwa and banana chips' },
      { name: 'Kozhikode Beach Sunset & Heritage Pier', aliases: ['kozhikode beach'], category: 'viewpoint', lat: 11.2626, lng: 75.7673, district: 'Beach Road', openTime: '00:00', closeTime: '23:59', closedDays: [], durationMinutes: 75, entryCost: 0, isOutdoor: true, idealForSunset: true, notes: 'Historic sea pier ruins and Malabar evening street snacks' }
    ]
  },
  amsterdam: {
    key: 'amsterdam',
    name: 'Amsterdam',
    country: 'Netherlands',
    currency: 'EUR',
    currencySymbol: '€',
    usdRate: 1.08,
    lat: 52.3676,
    lng: 4.9041,
    dailyFoodEstimate: 42,
    themes: ['Canal Ring Heritage & Jordaan', 'Museumplein Dutch Masters & Vondelpark'],
    landmarks: [
      { name: 'Anne Frank House & Prinsengracht', aliases: ['anne frank'], category: 'heritage', lat: 52.3752, lng: 4.8840, district: 'Jordaan', openTime: '09:00', closeTime: '22:00', closedDays: [], durationMinutes: 75, entryCost: 16, isOutdoor: false, notes: 'Preserved secret annex; online timed tickets required weeks ahead' },
      { name: 'Dam Square & Royal Palace Amsterdam', aliases: ['dam square', 'royal palace'], category: 'heritage', lat: 52.3731, lng: 4.8926, district: 'Centrum', openTime: '10:00', closeTime: '17:00', closedDays: [], durationMinutes: 60, entryCost: 12.5, isOutdoor: true, notes: 'Historic heart of the city and 17th-century town hall' },
      { name: 'Rijksmuseum Dutch Masters Gallery', aliases: ['rijksmuseum'], category: 'museum', lat: 52.3600, lng: 4.8852, district: 'Museumplein', openTime: '09:00', closeTime: '17:00', closedDays: [], durationMinutes: 120, entryCost: 22.5, isOutdoor: false, notes: 'Rembrandt Night Watch and Vermeer masterpieces' },
      { name: 'Van Gogh Museum Gallery', aliases: ['van gogh'], category: 'museum', lat: 52.3584, lng: 4.8811, district: 'Museumplein', openTime: '09:00', closeTime: '18:00', closedDays: [], durationMinutes: 90, entryCost: 22, isOutdoor: false, notes: 'World’s largest collection of Vincent van Gogh paintings' },
      { name: 'Albert Cuyp Market Street Food Crawl', aliases: ['albert cuyp'], category: 'food', lat: 52.3558, lng: 4.8944, district: 'De Pijp', openTime: '09:30', closeTime: '17:00', closedDays: [0], durationMinutes: 75, entryCost: 15, isOutdoor: true, notes: 'Fresh warm stroopwafels, Dutch cheeses and kibbeling (closed Sundays)' },
      { name: 'Vondelpark Rose Garden & Historic Pavilions', aliases: ['vondelpark'], category: 'heritage', lat: 52.3580, lng: 4.8686, district: 'Zuid', openTime: '00:00', closeTime: '23:59', closedDays: [], durationMinutes: 60, entryCost: 0, isOutdoor: true, notes: '19th-century public park with cycling avenues' },
      { name: "A'DAM Lookout 360° Sky Sunset Deck", aliases: ['adam lookout'], category: 'viewpoint', lat: 52.3840, lng: 4.9022, district: 'Noord', openTime: '10:00', closeTime: '22:00', closedDays: [], durationMinutes: 75, entryCost: 16.5, isOutdoor: true, idealForSunset: true, notes: 'Free ferry behind Centraal Station to rooftop panoramic deck' }
    ]
  },
  london: {
    key: 'london',
    name: 'London',
    country: 'United Kingdom',
    currency: 'GBP',
    currencySymbol: '£',
    usdRate: 1.27,
    lat: 51.5074,
    lng: -0.1278,
    dailyFoodEstimate: 45,
    themes: ['Royal Westminster & Thames', 'Tower Fortress & Borough Market'],
    landmarks: [
      { name: 'British Museum Parthenon Sculptures', aliases: ['british museum'], category: 'museum', lat: 51.5194, lng: -0.1270, district: 'Bloomsbury', openTime: '10:00', closeTime: '17:00', closedDays: [], durationMinutes: 120, entryCost: 0, isOutdoor: false, notes: 'Free world history museum with Norman Foster Great Court' },
      { name: 'Covent Garden Piazza & Street Theatre', aliases: ['covent garden'], category: 'souk', lat: 51.5117, lng: -0.1240, district: 'West End', openTime: '10:00', closeTime: '21:00', closedDays: [], durationMinutes: 75, entryCost: 0, isOutdoor: true, notes: 'Historic market hall with street performers and boutique crafts' },
      { name: 'Westminster Abbey & Big Ben Walk', aliases: ['westminster', 'big ben'], category: 'heritage', lat: 51.4993, lng: -0.1273, district: 'Westminster', openTime: '09:30', closeTime: '15:30', closedDays: [0], durationMinutes: 90, entryCost: 29, isOutdoor: true, notes: 'Coronation site of British monarchs since 1066 (closed for sightseeing Sundays)' },
      { name: 'Tower of London & White Tower Armoury', aliases: ['tower of london'], category: 'heritage', lat: 51.5081, lng: -0.0759, district: 'Tower Hill', openTime: '09:00', closeTime: '17:30', closedDays: [], durationMinutes: 120, entryCost: 34.8, isOutdoor: true, notes: 'Nearly 1,000-year-old royal fortress housing the Crown Jewels' },
      { name: 'Borough Market Artisan Food Halls', aliases: ['borough market'], category: 'food', lat: 51.5055, lng: -0.0910, district: 'Southwark', openTime: '10:00', closeTime: '17:00', closedDays: [1], durationMinutes: 75, entryCost: 18, isOutdoor: true, notes: 'Historic London food market (closed Mondays)' },
      { name: 'Sky Garden 360° Sunset Panorama', aliases: ['sky garden'], category: 'viewpoint', lat: 51.5111, lng: -0.0836, district: 'City of London', openTime: '10:00', closeTime: '22:00', closedDays: [], durationMinutes: 60, entryCost: 0, isOutdoor: false, idealForSunset: true, notes: 'Free 35th-floor indoor public gardens; reserve timed pass 3 weeks ahead' }
    ]
  },
  newyork: {
    key: 'newyork',
    name: 'New York',
    country: 'United States',
    currency: 'USD',
    currencySymbol: '$',
    usdRate: 1,
    lat: 40.7128,
    lng: -74.006,
    dailyFoodEstimate: 55,
    themes: ['Midtown Icons & Central Park', 'Chelsea High Line & Lower Manhattan'],
    landmarks: [
      { name: 'Metropolitan Museum of Art (The Met)', aliases: ['the met', 'metropolitan museum'], category: 'museum', lat: 40.7794, lng: -73.9632, district: 'Upper East Side', openTime: '10:00', closeTime: '17:00', closedDays: [3], durationMinutes: 135, entryCost: 30, isOutdoor: false, notes: '5,000 years of global art on Fifth Avenue (closed Wednesdays)' },
      { name: 'Central Park Bow Bridge & Bethesda Terrace', aliases: ['central park'], category: 'heritage', lat: 40.7738, lng: -73.9708, district: 'Midtown North', openTime: '06:00', closeTime: '01:00', closedDays: [], durationMinutes: 90, entryCost: 0, isOutdoor: true, notes: 'Olmsted and Vaux historic urban masterpiece' },
      { name: 'Top of the Rock Sunset Observation Deck', aliases: ['top of the rock', 'rockefeller'], category: 'viewpoint', lat: 40.7593, lng: -73.9794, district: 'Midtown', openTime: '09:00', closeTime: '23:59', closedDays: [], durationMinutes: 75, entryCost: 40, isOutdoor: true, idealForSunset: true, notes: 'Classic sunset vista with Empire State Building centered' },
      { name: 'High Line Elevated Rail Park', aliases: ['high line'], category: 'viewpoint', lat: 40.7480, lng: -74.0048, district: 'Chelsea', openTime: '07:00', closeTime: '22:00', closedDays: [], durationMinutes: 75, entryCost: 0, isOutdoor: true, notes: 'Repurposed freight rail line through Chelsea art district' },
      { name: 'Chelsea Market & Meatpacking Food Crawl', aliases: ['chelsea market'], category: 'food', lat: 40.7420, lng: -74.0048, district: 'Chelsea', openTime: '08:00', closeTime: '21:00', closedDays: [], durationMinutes: 75, entryCost: 24, isOutdoor: false, notes: 'Historic Nabisco factory converted into culinary market' }
    ]
  },
  barcelona: {
    key: 'barcelona',
    name: 'Barcelona',
    country: 'Spain',
    currency: 'EUR',
    currencySymbol: '€',
    usdRate: 1.08,
    lat: 41.3879,
    lng: 2.1699,
    dailyFoodEstimate: 38,
    themes: ['Gaudí Modernisme Masterpieces', 'El Born Palaces & Boqueria'],
    landmarks: [
      { name: 'Basílica de la Sagrada Família', aliases: ['sagrada familia'], category: 'heritage', lat: 41.4036, lng: 2.1744, district: 'Eixample', openTime: '09:00', closeTime: '18:00', closedDays: [], durationMinutes: 105, entryCost: 26, isOutdoor: false, notes: 'Gaudí’s unfinished basilica; timed entry mandatory' },
      { name: 'Park Güell Mosaic Serpentine Bench', aliases: ['park guell'], category: 'viewpoint', lat: 41.4145, lng: 2.1527, district: 'Gràcia', openTime: '09:30', closeTime: '19:30', closedDays: [], durationMinutes: 90, entryCost: 10, isOutdoor: true, notes: 'Panoramic overlook across Barcelona towards the Mediterranean' },
      { name: 'Bunkers del Carmel Sunset 360°', aliases: ['bunkers del carmel'], category: 'viewpoint', lat: 41.4193, lng: 2.1617, district: 'El Carmel', openTime: '09:00', closeTime: '19:30', closedDays: [], durationMinutes: 75, entryCost: 0, isOutdoor: true, idealForSunset: true, notes: 'Best 360° panorama in the city (closes at dusk/19:30)' },
      { name: 'Mercat de la Boqueria Tapas Crawl', aliases: ['boqueria'], category: 'food', lat: 41.3817, lng: 2.1715, district: 'Ciutat Vella', openTime: '08:00', closeTime: '20:30', closedDays: [0], durationMinutes: 75, entryCost: 18, isOutdoor: true, notes: 'Iconic market on La Rambla (closed Sundays)' },
      { name: 'Picasso Museum in El Born Palaces', aliases: ['picasso museum'], category: 'museum', lat: 41.3852, lng: 2.1809, district: 'El Born', openTime: '10:00', closeTime: '19:00', closedDays: [1], durationMinutes: 90, entryCost: 12, isOutdoor: false, notes: 'Formative works of Pablo Picasso (closed Mondays)' }
    ]
  },
  bangkok: {
    key: 'bangkok',
    name: 'Bangkok',
    country: 'Thailand',
    currency: 'THB',
    currencySymbol: '฿',
    usdRate: 0.029,
    lat: 13.7563,
    lng: 100.5018,
    dailyFoodEstimate: 600,
    themes: ['Royal Temples & Chao Phraya River', 'Chinatown Street Food & Markets'],
    landmarks: [
      { name: 'Grand Palace & Temple of the Emerald Buddha', aliases: ['grand palace'], category: 'heritage', lat: 13.7500, lng: 100.4913, district: 'Rattanakosin', openTime: '08:30', closeTime: '15:30', closedDays: [], durationMinutes: 120, entryCost: 500, isOutdoor: true, notes: 'Strict dress code; ticket office closes early at 15:30' },
      { name: 'Wat Pho Giant Reclining Buddha', aliases: ['wat pho'], category: 'heritage', lat: 13.7465, lng: 100.4930, district: 'Rattanakosin', openTime: '08:00', closeTime: '18:30', closedDays: [], durationMinutes: 75, entryCost: 300, isOutdoor: false, notes: '46-meter gilded Buddha and birthplace of traditional Thai massage' },
      { name: 'Wat Arun Temple of Dawn Sunset', aliases: ['wat arun'], category: 'viewpoint', lat: 13.7437, lng: 100.4889, district: 'Bangkok Yai', openTime: '08:00', closeTime: '18:00', closedDays: [], durationMinutes: 75, entryCost: 200, isOutdoor: true, idealForSunset: true, notes: 'Cross river ferry from Tha Tien pier for golden hour glow' },
      { name: 'Yaowarat Chinatown Street Food Crawl', aliases: ['yaowarat', 'chinatown'], category: 'food', lat: 13.7413, lng: 100.5082, district: 'Chinatown', openTime: '17:00', closeTime: '23:59', closedDays: [1], durationMinutes: 90, entryCost: 350, isOutdoor: true, notes: 'Evening street stalls peak after 18:00 (quieter Mondays)' },
      { name: 'Jim Thompson House & Silk Museum', aliases: ['jim thompson'], category: 'museum', lat: 13.7492, lng: 100.5284, district: 'Pathum Wan', openTime: '10:00', closeTime: '17:00', closedDays: [], durationMinutes: 75, entryCost: 200, isOutdoor: false, notes: 'Traditional teak compound housing Southeast Asian antiquities' },
      { name: 'Chatuchak Weekend Artisan Market', aliases: ['chatuchak'], category: 'souk', lat: 13.7999, lng: 100.5508, district: 'Chatuchak', openTime: '09:00', closeTime: '18:00', closedDays: [1, 2], durationMinutes: 120, entryCost: 0, isOutdoor: true, notes: 'Full market open Saturdays & Sundays; plant stalls Wed–Thu' }
    ]
  },
  singapore: {
    key: 'singapore',
    name: 'Singapore',
    country: 'Singapore',
    currency: 'SGD',
    currencySymbol: 'S$',
    usdRate: 0.74,
    lat: 1.3521,
    lng: 103.8198,
    dailyFoodEstimate: 35,
    themes: ['Marina Bay & Gardens by the Bay', 'Chinatown & Hawker Culture'],
    landmarks: [
      { name: 'National Gallery Singapore', aliases: ['national gallery'], category: 'museum', lat: 1.2902, lng: 103.8515, district: 'Civic District', openTime: '10:00', closeTime: '19:00', closedDays: [], durationMinutes: 90, entryCost: 20, isOutdoor: false, notes: 'Historic City Hall housing Southeast Asian modern art' },
      { name: 'Chinatown Heritage Centre & Buddha Tooth Relic', aliases: ['buddha tooth', 'chinatown'], category: 'heritage', lat: 1.2815, lng: 103.8442, district: 'Chinatown', openTime: '07:00', closeTime: '17:00', closedDays: [], durationMinutes: 75, entryCost: 0, isOutdoor: true, notes: 'Four-story Tang-style temple and Peranakan heritage shophouses' },
      { name: 'Lau Pa Sat Hawker Center & Satay Street', aliases: ['lau pa sat'], category: 'food', lat: 1.2805, lng: 103.8504, district: 'Downtown Core', openTime: '08:00', closeTime: '23:59', closedDays: [], durationMinutes: 75, entryCost: 15, isOutdoor: true, notes: 'Victorian cast-iron pavilion; outdoor Satay Street opens ~19:00' },
      { name: 'Gardens by the Bay & Flower Dome', aliases: ['gardens by the bay', 'flower dome'], category: 'heritage', lat: 1.2816, lng: 103.8636, district: 'Marina South', openTime: '09:00', closeTime: '21:00', closedDays: [], durationMinutes: 120, entryCost: 32, isOutdoor: false, notes: 'Cooled conservatories and Supertree Grove light show' },
      { name: 'Marina Bay Sands SkyPark Observation Deck', aliases: ['marina bay sands', 'skypark'], category: 'viewpoint', lat: 1.2834, lng: 103.8607, district: 'Marina Bay', openTime: '11:00', closeTime: '21:00', closedDays: [], durationMinutes: 60, entryCost: 32, isOutdoor: true, idealForSunset: true, notes: 'Panoramic sunset view over Marina Bay and Singapore Strait' }
    ]
  },
  istanbul: {
    key: 'istanbul',
    name: 'Istanbul',
    country: 'Türkiye',
    currency: 'TRY',
    currencySymbol: '₺',
    usdRate: 0.029,
    lat: 41.0082,
    lng: 28.9784,
    dailyFoodEstimate: 900,
    themes: ['Byzantine & Ottoman Imperial Wonders', 'Grand Bazaar & Galata Sunset'],
    landmarks: [
      { name: 'Hagia Sophia Grand Mosque', aliases: ['hagia sophia'], category: 'heritage', lat: 41.0086, lng: 28.9802, district: 'Sultanahmet', openTime: '09:00', closeTime: '19:30', closedDays: [], durationMinutes: 90, entryCost: 850, isOutdoor: false, notes: 'Sixth-century Byzantine cathedral; visitor gallery pauses Friday noon prayer' },
      { name: 'Topkapi Palace & Imperial Harem', aliases: ['topkapi'], category: 'museum', lat: 41.0115, lng: 28.9834, district: 'Sultanahmet', openTime: '09:00', closeTime: '18:00', closedDays: [2], durationMinutes: 120, entryCost: 1500, isOutdoor: true, notes: 'Ottoman sultans’ royal residence (closed Tuesdays)' },
      { name: 'Basilica Cistern Subterranean Sanctuary', aliases: ['basilica cistern'], category: 'heritage', lat: 41.0084, lng: 28.9779, district: 'Sultanahmet', openTime: '09:00', closeTime: '22:00', closedDays: [], durationMinutes: 60, entryCost: 800, isOutdoor: false, notes: 'Ancient underground Roman water reservoir with 336 marble columns' },
      { name: 'Grand Bazaar & Egyptian Spice Market', aliases: ['grand bazaar', 'spice bazaar'], category: 'souk', lat: 41.0107, lng: 28.9681, district: 'Fatih', openTime: '08:30', closeTime: '19:00', closedDays: [0], durationMinutes: 90, entryCost: 0, isOutdoor: false, notes: '4,000 historic vaulted shops (Grand Bazaar closed Sundays)' },
      { name: 'Galata Tower 360° Sunset Panorama', aliases: ['galata tower'], category: 'viewpoint', lat: 41.0256, lng: 28.9742, district: 'Galata', openTime: '08:30', closeTime: '22:00', closedDays: [], durationMinutes: 60, entryCost: 1000, isOutdoor: true, idealForSunset: true, notes: 'Medieval Genoese stone tower catching golden light over the Golden Horn' }
    ]
  },
  cairo: {
    key: 'cairo',
    name: 'Cairo',
    country: 'Egypt',
    currency: 'EGP',
    currencySymbol: 'EGP ',
    usdRate: 0.02,
    lat: 30.0444,
    lng: 31.2357,
    dailyFoodEstimate: 500,
    themes: ['Giza Necropolis & Grand Museum', 'Islamic Cairo & Khan el-Khalili'],
    landmarks: [
      { name: 'Great Pyramids of Giza & Sphinx', aliases: ['pyramids', 'giza'], category: 'heritage', lat: 29.9792, lng: 31.1342, district: 'Giza Plateau', openTime: '07:00', closeTime: '17:00', closedDays: [], durationMinutes: 150, entryCost: 700, isOutdoor: true, notes: 'Arrive at 08:00 to beat midday desert sun and tour buses' },
      { name: 'Grand Egyptian Museum (GEM)', aliases: ['grand egyptian museum', 'gem'], category: 'museum', lat: 29.9953, lng: 31.1194, district: 'Giza', openTime: '09:00', closeTime: '18:00', closedDays: [], durationMinutes: 135, entryCost: 1200, isOutdoor: false, notes: 'State-of-the-art museum beside Giza housing Tutankhamun artifacts' },
      { name: 'Khan el-Khalili Medieval Bazaar', aliases: ['khan el khalili', 'khan el-khalili'], category: 'souk', lat: 30.0477, lng: 31.2623, district: 'Islamic Cairo', openTime: '09:30', closeTime: '23:00', closedDays: [], durationMinutes: 90, entryCost: 0, isOutdoor: true, notes: '14th-century labyrinth of brass lanterns and spice merchants' },
      { name: 'Mokattam Mountain Sunset Over Cairo', aliases: ['mokattam', 'citadel'], category: 'viewpoint', lat: 30.0299, lng: 31.2611, district: 'Citadel / Mokattam', openTime: '08:00', closeTime: '22:00', closedDays: [], durationMinutes: 60, entryCost: 0, isOutdoor: true, idealForSunset: true, notes: 'Panoramic sunset with minarets and pyramids silhouetted in the distance' }
    ]
  },
  kyoto: {
    key: 'kyoto',
    name: 'Kyoto',
    country: 'Japan',
    currency: 'JPY',
    currencySymbol: '¥',
    usdRate: 0.0067,
    lat: 35.0116,
    lng: 135.7681,
    dailyFoodEstimate: 4000,
    themes: ['Zen Temples & Torii Trails', 'Arashiyama Bamboo & Nishiki Food'],
    landmarks: [
      { name: 'Fushimi Inari-taisha 10,000 Torii Gates', aliases: ['fushimi inari'], category: 'heritage', lat: 34.9671, lng: 135.7727, district: 'Fushimi', openTime: '00:00', closeTime: '23:59', closedDays: [], durationMinutes: 105, entryCost: 0, isOutdoor: true, notes: 'Open 24h; arrive early morning to walk vermilion gates before crowds' },
      { name: 'Nishiki Market 400-Year Food Street', aliases: ['nishiki market'], category: 'food', lat: 35.0050, lng: 135.7649, district: 'Nakagyo', openTime: '09:30', closeTime: '17:30', closedDays: [3], durationMinutes: 75, entryCost: 1800, isOutdoor: false, notes: 'Kyoto’s kitchen; some stalls close Wednesdays & around 17:30' },
      { name: 'Kiyomizu-dera Wooden Stage Sunset', aliases: ['kiyomizu', 'kiyomizu-dera'], category: 'viewpoint', lat: 34.9949, lng: 135.7850, district: 'Higashiyama', openTime: '06:00', closeTime: '18:00', closedDays: [], durationMinutes: 90, entryCost: 500, isOutdoor: true, idealForSunset: true, notes: 'Ancient wooden veranda overlooking Higashiyama and Kyoto valley' },
      { name: 'Kinkaku-ji (Golden Pavilion)', aliases: ['kinkakuji', 'golden pavilion'], category: 'heritage', lat: 35.0394, lng: 135.7292, district: 'Kita', openTime: '09:00', closeTime: '17:00', closedDays: [], durationMinutes: 75, entryCost: 500, isOutdoor: true, notes: 'Zen Buddhist temple covered in pure gold leaf over Mirror Pond' },
      { name: 'Arashiyama Bamboo Grove Walk', aliases: ['arashiyama'], category: 'heritage', lat: 35.0168, lng: 135.6713, district: 'Arashiyama', openTime: '00:00', closeTime: '23:59', closedDays: [], durationMinutes: 75, entryCost: 0, isOutdoor: true, notes: 'Soaring emerald bamboo stems best visited early morning' }
    ]
  },
  venice: {
    key: 'venice',
    name: 'Venice',
    country: 'Italy',
    currency: 'EUR',
    currencySymbol: '€',
    usdRate: 1.08,
    lat: 45.4408,
    lng: 12.3155,
    dailyFoodEstimate: 42,
    themes: ['St. Mark Square & Doge Palazzi', 'Rialto Cicchetti & Grand Canal'],
    landmarks: [
      { name: 'St. Mark’s Basilica & Campanile', aliases: ['st mark', 'san marco'], category: 'heritage', lat: 45.4345, lng: 12.3397, district: 'San Marco', openTime: '09:30', closeTime: '17:15', closedDays: [], durationMinutes: 90, entryCost: 10, isOutdoor: false, notes: 'Byzantine domes and gold mosaics (Sunday opens 14:00)' },
      { name: 'Doge’s Palace & Bridge of Sighs', aliases: ['doge palace'], category: 'museum', lat: 45.4337, lng: 12.3404, district: 'San Marco', openTime: '09:00', closeTime: '18:00', closedDays: [], durationMinutes: 105, entryCost: 30, isOutdoor: false, notes: 'Gothic seat of the Venetian Republic and historic prisons' },
      { name: 'Rialto Market & Traditional Cicchetti Crawl', aliases: ['rialto'], category: 'food', lat: 45.4391, lng: 12.3341, district: 'San Polo', openTime: '07:30', closeTime: '13:00', closedDays: [0, 1], durationMinutes: 75, entryCost: 20, isOutdoor: true, notes: 'Fish market closed Sun–Mon; bàcari cicchetti bars open all afternoon' },
      { name: 'Grand Canal Accademia Bridge Sunset', aliases: ['accademia bridge'], category: 'viewpoint', lat: 45.4317, lng: 12.3289, district: 'Dorsoduro', openTime: '00:00', closeTime: '23:59', closedDays: [], durationMinutes: 45, entryCost: 0, isOutdoor: true, idealForSunset: true, notes: 'Postcard golden-hour vista towards Santa Maria della Salute' }
    ]
  },
  berlin: {
    key: 'berlin',
    name: 'Berlin',
    country: 'Germany',
    currency: 'EUR',
    currencySymbol: '€',
    usdRate: 1.08,
    lat: 52.52,
    lng: 13.405,
    dailyFoodEstimate: 35,
    themes: ['Cold War Icons & Museum Island', 'Kreuzberg Food & Parliamentary Dome'],
    landmarks: [
      { name: 'Brandenburg Gate & Pariser Platz', aliases: ['brandenburg gate'], category: 'heritage', lat: 52.5163, lng: 13.3777, district: 'Mitte', openTime: '00:00', closeTime: '23:59', closedDays: [], durationMinutes: 60, entryCost: 0, isOutdoor: true, notes: '18th-century neoclassical monument and symbol of reunification' },
      { name: 'Museum Island & Pergamon Panorama', aliases: ['museum island', 'pergamon'], category: 'museum', lat: 52.5219, lng: 13.3969, district: 'Mitte', openTime: '10:00', closeTime: '18:00', closedDays: [1], durationMinutes: 120, entryCost: 14, isOutdoor: false, notes: 'UNESCO museum island complex (closed Mondays)' },
      { name: 'Markthalle Neun Street Food Hall', aliases: ['markthalle neun'], category: 'food', lat: 52.5021, lng: 13.4315, district: 'Kreuzberg', openTime: '12:00', closeTime: '18:00', closedDays: [0], durationMinutes: 75, entryCost: 16, isOutdoor: false, notes: 'Historic Kreuzberg market hall (Street Food Thursday runs 17:00–22:00)' },
      { name: 'Reichstag Glass Dome Sunset Vista', aliases: ['reichstag'], category: 'viewpoint', lat: 52.5186, lng: 13.3761, district: 'Tiergarten', openTime: '08:00', closeTime: '23:45', closedDays: [], durationMinutes: 75, entryCost: 0, isOutdoor: false, idealForSunset: true, notes: 'Free entry; advance online registration required with passport ID' }
    ]
  },
  sydney: {
    key: 'sydney',
    name: 'Sydney',
    country: 'Australia',
    currency: 'AUD',
    currencySymbol: 'A$',
    usdRate: 0.65,
    lat: -33.8688,
    lng: 151.2093,
    dailyFoodEstimate: 55,
    themes: ['Sydney Harbour & Opera House', 'The Rocks & Fish Market'],
    landmarks: [
      { name: 'Sydney Opera House & Forecourt Walk', aliases: ['opera house'], category: 'heritage', lat: -33.8568, lng: 151.2153, district: 'Circular Quay', openTime: '09:00', closeTime: '20:30', closedDays: [], durationMinutes: 90, entryCost: 43, isOutdoor: true, notes: 'Jørn Utzon UNESCO masterpiece; forecourt free 24/7, guided tours ticketed' },
      { name: 'The Rocks Historic Convict Market', aliases: ['the rocks'], category: 'souk', lat: -33.8599, lng: 151.2090, district: 'The Rocks', openTime: '10:00', closeTime: '17:00', closedDays: [], durationMinutes: 75, entryCost: 0, isOutdoor: true, notes: 'Cobblestone streets and weekend artisan markets (Sat–Sun)' },
      { name: 'Sydney Fish Market Oyster Tasting', aliases: ['fish market'], category: 'food', lat: -33.8732, lng: 151.1927, district: 'Pyrmont', openTime: '07:00', closeTime: '16:00', closedDays: [], durationMinutes: 75, entryCost: 30, isOutdoor: true, notes: 'Freshly shucked Sydney rock oysters and grilled barramundi; closes 16:00' },
      { name: 'Sydney Harbour Bridge Pylon Sunset Lookout', aliases: ['harbour bridge', 'pylon lookout'], category: 'viewpoint', lat: -33.8548, lng: 151.2108, district: 'The Rocks', openTime: '10:00', closeTime: '17:30', closedDays: [], durationMinutes: 60, entryCost: 25, isOutdoor: true, idealForSunset: true, notes: 'Panoramic harbour vista (last climb ~17:00; Cahill Walk nearby open 24h)' }
    ]
  }
};

export function findVerifiedCity(query: string): VerifiedCityData | null {
  const norm = (query || '').toLowerCase().replace(/[^a-z\s]/g, ' ');
  for (const [key, city] of Object.entries(VERIFIED_CITIES)) {
    if (norm.includes(key) || norm.includes(city.name.toLowerCase())) {
      return city;
    }
  }
  return null;
}

export function matchVerifiedLandmark(city: VerifiedCityData, stopName: string): VerifiedLandmark | null {
  const normStop = (stopName || '').toLowerCase();
  for (const lm of city.landmarks) {
    const lmNorm = lm.name.toLowerCase();
    if (normStop.includes(lmNorm) || lmNorm.includes(normStop)) return lm;
    if (lm.aliases?.some((a) => normStop.includes(a.toLowerCase()))) return lm;
  }
  return null;
}
