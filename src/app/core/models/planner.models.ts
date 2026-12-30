export type UserRole = 'admin' | 'member';

export interface Profile {
  id: string;
  email: string;
  username: string;
  role: UserRole;
  avatar_color: string;
  avatar_url?: string;
  updated_at?: string;
}

export interface Trip {
  id: string;
  title: string;
  subtitle: string;
  start_date: string; // YYYY-MM-DD
  end_date: string;   // YYYY-MM-DD
  location: string;
  accommodation_url: string;
  accommodation_info?: string;
  cover_image_url?: string;
  pinned_notes: string;
  invite_code: string;
  czk_rate: number;
  created_by: string | null;
  created_at?: string;
}

export interface TripMember {
  id: string;
  trip_id: string;
  user_id: string;
  role: UserRole;
  joined_at?: string;
  profile?: Profile;
}

export interface Meal {
  id: string;
  trip_id: string;
  title: string;
  planned_day: string | null;
  cook_ids: string[];
  notes: string;
  created_by: string | null;
  created_at?: string;
}

export type BringCategory = 'cooking' | 'food' | 'tech' | 'games' | 'other';
export type BringStatus = 'open' | 'claimed' | 'packed';
export type GameType = 'board' | 'card' | 'switch' | 'other';

export interface BringItem {
  id: string;
  trip_id: string;
  category: BringCategory;
  title: string;
  quantity: string;
  notes: string;
  assigned_to: string | null;
  assigned_label: string;
  assigned_to_ids?: string[];
  assigned_labels?: string[];
  status: BringStatus;
  meal_id: string | null;
  game_type: GameType | null;
  game_players: string;
  created_by: string | null;
  created_at?: string;
}

export interface PersonalPackingItem {
  id: string;
  trip_id: string;
  user_id: string;
  title: string;
  category: string;
  checked: boolean;
  created_at?: string;
}

export type ShoppingCategory =
  | 'produce_veg'
  | 'produce_fruit'
  | 'bakery'
  | 'meat_fish'
  | 'cheese_dairy'
  | 'pantry'
  | 'frozen'
  | 'snacks'
  | 'drinks'
  | 'household'
  | 'other';

export interface ShoppingItem {
  id: string;
  trip_id: string;
  title: string;
  quantity: string;
  category: ShoppingCategory;
  notes: string;
  checked: boolean;
  checked_by: string | null;
  checked_at: string | null;
  created_by: string | null;
  created_at?: string;
}

export type ActivityCategory = 'party' | 'daytrip' | 'outdoor' | 'games' | 'wellness' | 'other';
export type ActivityStatus = 'idea' | 'planned' | 'done';
export type VoteValue = 'yes' | 'maybe' | 'no';

export interface Activity {
  id: string;
  trip_id: string;
  title: string;
  category: ActivityCategory;
  planned_day: string | null;
  status: ActivityStatus;
  notes: string;
  votes: Record<string, VoteValue>;
  created_by: string | null;
  created_at?: string;
}

export interface Car {
  id: string;
  trip_id: string;
  driver_id: string | null;
  driver_label: string;
  seats_total: number;
  departure_info: string;
  trunk_notes: string;
  passenger_ids: string[];
  passenger_labels: string[];
  created_by: string | null;
  created_at?: string;
}

export type QuestionStatus = 'open' | 'resolved';

export interface Question {
  id: string;
  trip_id: string;
  title: string;
  details: string;
  answer: string;
  status: QuestionStatus;
  assigned_to: string | null;
  assigned_label: string;
  created_by: string | null;
  updated_at?: string;
  created_at?: string;
}

export type Currency = 'EUR' | 'CZK';

export interface Expense {
  id: string;
  trip_id: string;
  title: string;
  original_amount: number;
  currency: Currency;
  amount_eur: number;
  paid_by: string | null;
  paid_by_label: string;
  split_between: string[];
  expense_date: string;
  settled: boolean;
  notes: string;
  created_by: string | null;
  created_at?: string;
}

export type CommentEntityType = 'activity' | 'question' | 'meal' | 'bring_item';

export interface CommentItem {
  id: string;
  trip_id: string;
  entity_type: CommentEntityType;
  entity_id: string;
  author_id: string | null;
  author_name: string;
  body: string;
  created_at: string;
}

export const BRING_CATEGORY_LABELS: Record<BringCategory, string> = {
  cooking: 'Kochen & Küche',
  food: 'Essen & Getränke',
  tech: 'Technik & Party',
  games: 'Spiele',
  other: 'Sonstiges'
};

export const BRING_STATUS_LABELS: Record<BringStatus, string> = {
  open: 'Offen',
  claimed: 'Zugewiesen',
  packed: 'Eingepackt'
};

export const GAME_TYPE_LABELS: Record<GameType, string> = {
  board: 'Brettspiel',
  card: 'Kartenspiel',
  switch: 'Switch',
  other: 'Sonstiges'
};

export const ACTIVITY_CATEGORY_LABELS: Record<ActivityCategory, string> = {
  party: 'Abend & Party',
  daytrip: 'Ausflug',
  outdoor: 'Outdoor & Ski',
  games: 'Spiele',
  wellness: 'Wellness',
  other: 'Sonstiges'
};

export const ACTIVITY_STATUS_LABELS: Record<ActivityStatus, string> = {
  idea: 'Idee',
  planned: 'Geplant',
  done: 'Erledigt'
};

export const AVATAR_COLORS: string[] = [
  '#234236', // Pine
  '#3B5249', // Sage dark
  '#2B465E', // Slate blue
  '#6B4F3B', // Warm walnut
  '#7A3E3E', // Muted terracotta
  '#5A4D6B', // Muted plum
  '#4A5568', // Cool slate
  '#7C6233'  // Brass ochre
];

export const DEFAULT_PERSONAL_PACKING: Array<{ title: string; category: string }> = [
  { title: 'Hausschuhe / Pantoffeln (Pflicht im Haus)', category: 'Kleidung' },
  { title: 'Schickes Outfit (Silvester & Cider-Abend)', category: 'Kleidung' },
  { title: 'Skiklamotten / warme Wintersachen', category: 'Kleidung' },
  { title: 'Handtücher & Waschsachen', category: 'Bad' },
  { title: 'Ausweis & Krankenkassenkarte', category: 'Dokumente' },
  { title: 'Bargeld / Tschechische Kronen (CZK)', category: 'Geld' }
];

export interface PollOption {
  id: string;
  label: string;
}

export interface Poll {
  id: string;
  trip_id: string;
  question: string;
  options: PollOption[];
  multiple_choice: boolean;
  votes: Record<string, string[]>;
  closed: boolean;
  created_by: string | null;
  created_at?: string;
}

export type PhotoCategory = 'cabin' | 'trip';

export interface TripPhoto {
  id: string;
  trip_id: string;
  image_url: string;
  storage_path?: string;
  caption: string;
  category: PhotoCategory;
  uploaded_by: string | null;
  uploaded_by_name: string;
  created_at?: string;
}
