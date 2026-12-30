import { Injectable } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { environment } from 'src/environments/environment';
import {
  Activity,
  BringItem,
  Car,
  CommentItem,
  DEFAULT_PERSONAL_PACKING,
  Expense,
  Meal,
  PersonalPackingItem,
  Poll,
  Profile,
  Question,
  ShoppingItem,
  Trip,
  TripMember,
  TripPhoto
} from '../models/planner.models';

export const DEMO_STORAGE_KEY = 'urlaubsplaner_demo_v2';

export interface DemoStorageState {
  profiles: Profile[];
  passwords: Record<string, string>;
  currentUserId: string | null;
  activeTripId: string;
  trips: Trip[];
  tripMembers: TripMember[];
  meals: Meal[];
  bringItems: BringItem[];
  shoppingItems: ShoppingItem[];
  personalPackingItems: PersonalPackingItem[];
  activities: Activity[];
  cars: Car[];
  questions: Question[];
  expenses: Expense[];
  comments: CommentItem[];
  polls: Poll[];
  tripPhotos: TripPhoto[];
}

@Injectable({
  providedIn: 'root'
})
export class SupabaseClientService {
  readonly client: SupabaseClient | null = null;
  readonly isDemoMode: boolean;

  constructor() {
    const isConfigured = Boolean(
      environment.supabaseUrl &&
      typeof environment.supabaseUrl === 'string' &&
      environment.supabaseUrl.startsWith('http') &&
      environment.supabaseKey
    );

    this.isDemoMode = !isConfigured;

    if (isConfigured) {
      this.client = createClient(environment.supabaseUrl, environment.supabaseKey, {
        auth: {
          flowType: 'pkce',
          detectSessionInUrl: true,
          persistSession: true,
          autoRefreshToken: true
        }
      });
    } else {
      this.ensureDemoSeed();
    }
  }

  getAppBaseUrl(): string {
    if (typeof window !== 'undefined' && window.location) {
      return `${window.location.origin}${window.location.pathname}`;
    }
    return 'https://dein-urlaubsplaner.de/';
  }

  getDemoState(): DemoStorageState {
    const raw =
      typeof localStorage !== 'undefined' ? localStorage.getItem(DEMO_STORAGE_KEY) : null;
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as Partial<DemoStorageState>;
        if (Array.isArray(parsed.trips) && parsed.trips.length > 0 && Array.isArray(parsed.profiles)) {
          return parsed as DemoStorageState;
        }
      } catch (err) {
        console.warn('Demo-Status konnte nicht gelesen werden, setze zurück:', err);
      }
    }
    return this.ensureDemoSeed();
  }

  saveDemoState(state: DemoStorageState): void {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
    }
  }

  ensureDemoSeed(): DemoStorageState {
    const now = new Date().toISOString();
    const tripId = 'trip-silvester-2026';

    const profiles: Profile[] = [
      {
        id: 'demo-jonathan',
        email: 'jonathan@urlaub.de',
        username: 'Jonathan',
        role: 'admin',
        avatar_color: '#234236',
        updated_at: now
      },
      {
        id: 'demo-paul',
        email: 'paul@urlaub.de',
        username: 'Paul',
        role: 'member',
        avatar_color: '#2B465E',
        updated_at: now
      },
      {
        id: 'demo-pawel',
        email: 'pawel@urlaub.de',
        username: 'Pawel',
        role: 'member',
        avatar_color: '#6B4F3B',
        updated_at: now
      },
      {
        id: 'demo-oli',
        email: 'oli@urlaub.de',
        username: 'Oli',
        role: 'member',
        avatar_color: '#5A4D6B',
        updated_at: now
      }
    ];

    const passwords: Record<string, string> = {
      'demo-jonathan': 'silvester26',
      'demo-paul': 'silvester26',
      'demo-pawel': 'silvester26',
      'demo-oli': 'silvester26'
    };

    const trips: Trip[] = [
      {
        id: tripId,
        title: 'Silvester 2026/27',
        subtitle: 'Chalupa Sudkáč · Sudkův Důl (Bezirk Pelhřimov)',
        start_date: '2026-12-30',
        end_date: '2027-01-03',
        location: 'Sudkův Důl (Obrataň), Bezirk Pelhřimov, Tschechien',
        accommodation_url: 'https://www.e-chalupy.cz/ubytovani-sudkuv-dul-chalupa-sudkac-pronajem-o6011',
        accommodation_info:
          'Historisches Bauernhaus (bis 13 Personen, 4 Schlafzimmer: EG Doppelzimmer + Ofenbett-Zimmer, DG 3er- & 5er-Zimmer). Küche voll ausgestattet: Cerankochfeld, Backofen, Mikrowelle, Spülmaschine, Kühl-/Gefrierkombi, Kaffeemaschine, Wasserkocher. Wohnzimmer mit Kachelofen, WLAN, TV, Waschmaschine. Parken: bis 3 Autos in abschließbarer Scheune. Bettwäsche & Handtücher: selbst mitbringen oder 100 CZK/Person vor Ort. Hinweis: keine Sauna direkt im Haus.',
        cover_image_url: 'assets/cabin/cover.jpg',
        pinned_notes: 'Dresscode: Schick für Silvester und Cider-Abend',
        invite_code: 'silvester26',
        czk_rate: 25.0,
        created_by: 'demo-jonathan',
        created_at: now
      }
    ];

    const tripMembers: TripMember[] = profiles.map((p) => ({
      id: `tm-${p.id}`,
      trip_id: tripId,
      user_id: p.id,
      role: p.role,
      joined_at: now
    }));

    const meals: Meal[] = [
      {
        id: 'meal-raclette',
        trip_id: tripId,
        title: 'Raclette',
        planned_day: '2026-12-31',
        cook_ids: ['demo-jonathan'],
        notes: 'Silvesterabend',
        created_by: 'demo-jonathan',
        created_at: now
      },
      {
        id: 'meal-chili',
        trip_id: tripId,
        title: 'Chili con Carne',
        planned_day: null,
        cook_ids: [],
        notes: '',
        created_by: 'demo-jonathan',
        created_at: now
      },
      {
        id: 'meal-burger',
        trip_id: tripId,
        title: 'Burger',
        planned_day: null,
        cook_ids: [],
        notes: '',
        created_by: 'demo-jonathan',
        created_at: now
      },
      {
        id: 'meal-nudeln',
        trip_id: tripId,
        title: 'Nudeln',
        planned_day: null,
        cook_ids: [],
        notes: '',
        created_by: 'demo-jonathan',
        created_at: now
      },
      {
        id: 'meal-ramen',
        trip_id: tripId,
        title: 'Ramen',
        planned_day: null,
        cook_ids: [],
        notes: '',
        created_by: 'demo-jonathan',
        created_at: now
      }
    ];

    const bringItems: BringItem[] = [
      {
        id: 'bring-pfannen',
        trip_id: tripId,
        category: 'cooking',
        title: 'Pfannen',
        quantity: '',
        notes: '',
        assigned_to: null,
        assigned_label: '',
        assigned_to_ids: [],
        assigned_labels: [],
        status: 'open',
        meal_id: null,
        game_type: null,
        game_players: '',
        created_by: 'demo-jonathan',
        created_at: now
      },
      {
        id: 'bring-messer',
        trip_id: tripId,
        category: 'cooking',
        title: 'Messer',
        quantity: '',
        notes: 'Gute Kochmesser',
        assigned_to: null,
        assigned_label: '',
        assigned_to_ids: [],
        assigned_labels: [],
        status: 'open',
        meal_id: null,
        game_type: null,
        game_players: '',
        created_by: 'demo-jonathan',
        created_at: now
      },
      {
        id: 'bring-grilltisch',
        trip_id: tripId,
        category: 'cooking',
        title: 'Grilltisch',
        quantity: '1',
        notes: '',
        assigned_to: null,
        assigned_label: '',
        assigned_to_ids: [],
        assigned_labels: [],
        status: 'open',
        meal_id: null,
        game_type: null,
        game_players: '',
        created_by: 'demo-jonathan',
        created_at: now
      },
      {
        id: 'bring-kabel',
        trip_id: tripId,
        category: 'cooking',
        title: 'Verlängerungskabel & Mehrfachstecker',
        quantity: '',
        notes: 'Auch für Raclette & Beamer',
        assigned_to: null,
        assigned_label: '',
        assigned_to_ids: [],
        assigned_labels: [],
        status: 'open',
        meal_id: null,
        game_type: null,
        game_players: '',
        created_by: 'demo-jonathan',
        created_at: now
      },
      {
        id: 'bring-muell',
        trip_id: tripId,
        category: 'cooking',
        title: 'Müllbeutel & Geschirrtücher',
        quantity: '',
        notes: '',
        assigned_to: null,
        assigned_label: '',
        assigned_to_ids: [],
        assigned_labels: [],
        status: 'open',
        meal_id: null,
        game_type: null,
        game_players: '',
        created_by: 'demo-jonathan',
        created_at: now
      },
      {
        id: 'bring-schwaemme',
        trip_id: tripId,
        category: 'cooking',
        title: 'Schwämme & Spüli',
        quantity: '',
        notes: '',
        assigned_to: null,
        assigned_label: '',
        assigned_to_ids: [],
        assigned_labels: [],
        status: 'open',
        meal_id: null,
        game_type: null,
        game_players: '',
        created_by: 'demo-jonathan',
        created_at: now
      },
      {
        id: 'bring-box',
        trip_id: tripId,
        category: 'tech',
        title: 'Musikbox',
        quantity: '1',
        notes: '',
        assigned_to: 'demo-paul',
        assigned_label: 'Paul',
        assigned_to_ids: ['demo-paul'],
        assigned_labels: [],
        status: 'claimed',
        meal_id: null,
        game_type: null,
        game_players: '',
        created_by: 'demo-jonathan',
        created_at: now
      },
      {
        id: 'bring-beamer',
        trip_id: tripId,
        category: 'tech',
        title: 'Beamer',
        quantity: '1',
        notes: 'Mit Oli abklären',
        assigned_to: 'demo-oli',
        assigned_label: 'Oli',
        assigned_to_ids: ['demo-oli'],
        assigned_labels: [],
        status: 'open',
        meal_id: null,
        game_type: null,
        game_players: '',
        created_by: 'demo-jonathan',
        created_at: now
      },
      {
        id: 'bring-cider',
        trip_id: tripId,
        category: 'food',
        title: 'Cider für schicken Cider-Abend',
        quantity: '',
        notes: '',
        assigned_to: null,
        assigned_label: '',
        assigned_to_ids: [],
        assigned_labels: [],
        status: 'open',
        meal_id: null,
        game_type: null,
        game_players: '',
        created_by: 'demo-jonathan',
        created_at: now
      },
      {
        id: 'bring-switch',
        trip_id: tripId,
        category: 'games',
        title: 'Nintendo Switch + Controller & Spiele',
        quantity: '1',
        notes: 'Mario Kart, Party-Spiele etc.',
        assigned_to: null,
        assigned_label: '',
        assigned_to_ids: [],
        assigned_labels: [],
        status: 'open',
        meal_id: null,
        game_type: 'switch',
        game_players: '2–8',
        created_by: 'demo-jonathan',
        created_at: now
      },
      {
        id: 'bring-krimi',
        trip_id: tripId,
        category: 'games',
        title: 'Krimidinner-Set',
        quantity: '1',
        notes: '',
        assigned_to: null,
        assigned_label: '',
        assigned_to_ids: [],
        assigned_labels: [],
        status: 'open',
        meal_id: null,
        game_type: 'board',
        game_players: '6–10',
        created_by: 'demo-jonathan',
        created_at: now
      }
    ];

    const personalPackingItems: PersonalPackingItem[] = DEFAULT_PERSONAL_PACKING.map((item, idx) => ({
      id: `pack-demo-${idx + 1}`,
      trip_id: tripId,
      user_id: 'demo-jonathan',
      title: item.title,
      category: item.category,
      checked: idx === 0,
      created_at: now
    }));

    const activities: Activity[] = [
      {
        id: 'act-cider',
        trip_id: tripId,
        title: 'Schickes Cider',
        category: 'party',
        planned_day: null,
        status: 'idea',
        notes: 'Dresscode: schick',
        votes: { 'demo-jonathan': 'yes', 'demo-paul': 'yes' },
        created_by: 'demo-jonathan',
        created_at: now
      },
      {
        id: 'act-silvester',
        trip_id: tripId,
        title: 'Schickes Silvester + Saufen',
        category: 'party',
        planned_day: '2026-12-31',
        status: 'planned',
        notes: 'Dresscode: schick',
        votes: { 'demo-jonathan': 'yes', 'demo-paul': 'yes', 'demo-pawel': 'yes' },
        created_by: 'demo-jonathan',
        created_at: now
      },
      {
        id: 'act-prag',
        trip_id: tripId,
        title: 'Prag Daytrip',
        category: 'daytrip',
        planned_day: null,
        status: 'idea',
        notes: '',
        votes: { 'demo-jonathan': 'yes', 'demo-oli': 'maybe' },
        created_by: 'demo-jonathan',
        created_at: now
      },
      {
        id: 'act-ski',
        trip_id: tripId,
        title: 'Skifahren',
        category: 'outdoor',
        planned_day: null,
        status: 'idea',
        notes: '',
        votes: {},
        created_by: 'demo-jonathan',
        created_at: now
      },
      {
        id: 'act-spiele',
        trip_id: tripId,
        title: 'Spieleabend',
        category: 'games',
        planned_day: null,
        status: 'idea',
        notes: '',
        votes: { 'demo-jonathan': 'yes' },
        created_by: 'demo-jonathan',
        created_at: now
      },
      {
        id: 'act-switch',
        trip_id: tripId,
        title: 'Switchspiele',
        category: 'games',
        planned_day: null,
        status: 'idea',
        notes: '',
        votes: {},
        created_by: 'demo-jonathan',
        created_at: now
      },
      {
        id: 'act-burg',
        trip_id: tripId,
        title: 'Burg 1 oder 2 besuchen',
        category: 'daytrip',
        planned_day: null,
        status: 'idea',
        notes: 'Entscheidung über Abstimmung / Kommentare',
        votes: {},
        created_by: 'demo-jonathan',
        created_at: now
      },
      {
        id: 'act-tabor',
        trip_id: tripId,
        title: 'Stadt Tábor oder Pelhřimov besuchen',
        category: 'daytrip',
        planned_day: null,
        status: 'idea',
        notes: 'Entscheidung über Abstimmung / Kommentare',
        votes: {},
        created_by: 'demo-jonathan',
        created_at: now
      },
      {
        id: 'act-sauna',
        trip_id: tripId,
        title: 'Sauna',
        category: 'wellness',
        planned_day: null,
        status: 'idea',
        notes: '',
        votes: { 'demo-pawel': 'yes' },
        created_by: 'demo-jonathan',
        created_at: now
      },
      {
        id: 'act-krimi',
        trip_id: tripId,
        title: 'Krimidinner',
        category: 'games',
        planned_day: null,
        status: 'idea',
        notes: '',
        votes: {},
        created_by: 'demo-jonathan',
        created_at: now
      }
    ];

    const cars: Car[] = [
      {
        id: 'car-pawel',
        trip_id: tripId,
        driver_id: 'demo-pawel',
        driver_label: 'Pawel',
        seats_total: 5,
        departure_info: '30.12. vormittags',
        trunk_notes: '',
        passenger_ids: [],
        passenger_labels: [],
        created_by: 'demo-jonathan',
        created_at: now
      },
      {
        id: 'car-paul',
        trip_id: tripId,
        driver_id: 'demo-paul',
        driver_label: 'Paul',
        seats_total: 5,
        departure_info: '30.12. vormittags',
        trunk_notes: 'Platz für Musikbox / Gepäck',
        passenger_ids: ['demo-jonathan'],
        passenger_labels: [],
        created_by: 'demo-jonathan',
        created_at: now
      }
    ];

    const questions: Question[] = [
      {
        id: 'q-kueche',
        trip_id: tripId,
        title: 'Küchenequipment',
        details: 'Was ist vor Ort vorhanden (Töpfe, Pfannen, Backofen, Geschirr)?',
        answer: '',
        status: 'open',
        assigned_to: null,
        assigned_label: '',
        created_by: 'demo-jonathan',
        updated_at: now,
        created_at: now
      },
      {
        id: 'q-bett',
        trip_id: tripId,
        title: 'Bettsachen',
        details: 'Sind Bettwäsche & Decken vorhanden oder selbst mitbringen?',
        answer: '',
        status: 'open',
        assigned_to: null,
        assigned_label: '',
        created_by: 'demo-jonathan',
        updated_at: now,
        created_at: now
      },
      {
        id: 'q-wasch',
        trip_id: tripId,
        title: 'Waschsachen, Handtücher etc.',
        details: 'Werden Handtücher gestellt?',
        answer: '',
        status: 'open',
        assigned_to: null,
        assigned_label: '',
        created_by: 'demo-jonathan',
        updated_at: now,
        created_at: now
      },
      {
        id: 'q-reinigung',
        trip_id: tripId,
        title: 'Reinigungssachen',
        details: 'Was müssen wir mitbringen bzw. wie läuft die Endreinigung?',
        answer: '',
        status: 'open',
        assigned_to: null,
        assigned_label: '',
        created_by: 'demo-jonathan',
        updated_at: now,
        created_at: now
      },
      {
        id: 'q-beamer',
        trip_id: tripId,
        title: 'Oli Beamer',
        details: 'Kann Oli den Beamer mitbringen?',
        answer: '',
        status: 'open',
        assigned_to: 'demo-oli',
        assigned_label: 'Oli',
        created_by: 'demo-jonathan',
        updated_at: now,
        created_at: now
      },
      {
        id: 'q-geld',
        trip_id: tripId,
        title: 'Geld abheben ???',
        details: 'Wie viel Bargeld (EUR / CZK) brauchen wir vor Ort?',
        answer: '',
        status: 'open',
        assigned_to: null,
        assigned_label: '',
        created_by: 'demo-jonathan',
        updated_at: now,
        created_at: now
      }
    ];

    const polls: Poll[] = [
      {
        id: 'poll-burg',
        trip_id: tripId,
        question: 'Welche Burg wollen wir besuchen?',
        options: [
          { id: 'burg1', label: 'Burg 1' },
          { id: 'burg2', label: 'Burg 2' },
          { id: 'egal', label: 'Mir egal' }
        ],
        multiple_choice: false,
        votes: { 'demo-jonathan': ['burg1'] },
        closed: false,
        created_by: 'demo-jonathan',
        created_at: now
      },
      {
        id: 'poll-stadt',
        trip_id: tripId,
        question: 'Welche Stadt für den Ausflug?',
        options: [
          { id: 'tabor', label: 'Tábor' },
          { id: 'pelhrimov', label: 'Pelhřimov' },
          { id: 'beide', label: 'Beide / spontan' }
        ],
        multiple_choice: false,
        votes: { 'demo-paul': ['tabor'] },
        closed: false,
        created_by: 'demo-jonathan',
        created_at: now
      }
    ];

    const tripPhotos: TripPhoto[] = [
      { id: 'ph-cover', trip_id: tripId, image_url: 'assets/cabin/cover.jpg', caption: 'Chalupa Sudkáč – Außenansicht', category: 'cabin', uploaded_by: null, uploaded_by_name: 'Unterkunft', created_at: now },
      { id: 'ph-1', trip_id: tripId, image_url: 'assets/cabin/cabin-1.jpg', caption: 'Chalupa Sudkáč – Ansicht 1', category: 'cabin', uploaded_by: null, uploaded_by_name: 'Unterkunft', created_at: now },
      { id: 'ph-2', trip_id: tripId, image_url: 'assets/cabin/cabin-2.jpg', caption: 'Chalupa Sudkáč – Ansicht 2', category: 'cabin', uploaded_by: null, uploaded_by_name: 'Unterkunft', created_at: now },
      { id: 'ph-3', trip_id: tripId, image_url: 'assets/cabin/cabin-3.jpg', caption: 'Chalupa Sudkáč – Ansicht 3', category: 'cabin', uploaded_by: null, uploaded_by_name: 'Unterkunft', created_at: now },
      { id: 'ph-4', trip_id: tripId, image_url: 'assets/cabin/cabin-4.jpg', caption: 'Chalupa Sudkáč – Ansicht 4', category: 'cabin', uploaded_by: null, uploaded_by_name: 'Unterkunft', created_at: now },
      { id: 'ph-5', trip_id: tripId, image_url: 'assets/cabin/cabin-5.jpg', caption: 'Chalupa Sudkáč – Ansicht 5', category: 'cabin', uploaded_by: null, uploaded_by_name: 'Unterkunft', created_at: now }
    ];

    const state: DemoStorageState = {
      profiles,
      passwords,
      currentUserId: 'demo-jonathan',
      activeTripId: tripId,
      trips,
      tripMembers,
      meals,
      bringItems,
      shoppingItems: [
        {
          id: 'shop-kartoffeln',
          trip_id: tripId,
          title: 'Kartoffeln (festkochend)',
          quantity: '2,5 kg',
          category: 'produce_veg',
          notes: 'Für Raclette',
          checked: false,
          checked_by: null,
          checked_at: null,
          created_by: 'demo-jonathan',
          created_at: now
        },
        {
          id: 'shop-baguette',
          trip_id: tripId,
          title: 'Baguette',
          quantity: '4x',
          category: 'bakery',
          notes: '',
          checked: false,
          checked_by: null,
          checked_at: null,
          created_by: 'demo-jonathan',
          created_at: now
        },
        {
          id: 'shop-raclettekaese',
          trip_id: tripId,
          title: 'Raclettekäse',
          quantity: '1 kg',
          category: 'cheese_dairy',
          notes: '',
          checked: false,
          checked_by: null,
          checked_at: null,
          created_by: 'demo-jonathan',
          created_at: now
        },
        {
          id: 'shop-chips',
          trip_id: tripId,
          title: 'Chips & Nachos',
          quantity: '4 Tüten',
          category: 'snacks',
          notes: '',
          checked: false,
          checked_by: null,
          checked_at: null,
          created_by: 'demo-paul',
          created_at: now
        },
        {
          id: 'shop-sekt',
          trip_id: tripId,
          title: 'Sekt für Mitternacht',
          quantity: '4 Flaschen',
          category: 'drinks',
          notes: '',
          checked: true,
          checked_by: 'demo-jonathan',
          checked_at: now,
          created_by: 'demo-jonathan',
          created_at: now
        }
      ],
      personalPackingItems,
      activities,
      cars,
      questions,
      expenses: [],
      comments: [],
      polls,
      tripPhotos
    };

    this.saveDemoState(state);
    return state;
  }
}
