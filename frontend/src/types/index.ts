export interface Game {
  id: number;
  name: string;
  slug: string;
  logo_url?: string | null;
  banner_url?: string | null;
  description?: string | null;
  game_type?: string;
  team_size?: number;
  min_roster?: number;
  max_roster?: number;
  platforms?: string[] | null;
  positions?: string[] | null;
  match_types?: string[] | null;
  scoring_type?: string;
  is_active?: boolean;
  tournaments_count?: number;
  scoring_configs?: { id: number; name?: string; key?: string; points?: number; description?: string | null }[];
  rules?: { id: number; title?: string; name?: string; description?: string | null; body?: string | null }[];
  player_fields?: { id: number; label?: string; name?: string; type?: string; is_required?: boolean }[];
}

export interface Profile {
  id: number;
  user_id: number;
  full_name?: string | null;
  country?: string | null;
  region?: string | null;
  bio?: string | null;
  date_of_birth?: string | null;
  timezone?: string | null;
  gaming_platform?: string | null;
  in_game_username?: string | null;
  in_game_id?: string | null;
  avatar_url?: string | null;
  preferred_game_id?: number | null;
  preferred_game?: Game | null;
  profile_visibility?: string;
}

export interface User {
  id: number;
  name: string;
  username: string;
  email?: string;
  email_verified?: boolean;
  two_factor_enabled?: boolean;
  avatar_url?: string | null;
  status?: string;
  roles?: string[];
  profile?: Profile | null;
  player_statistics?: PlayerStatistic[];
  teams?: Team[];
  owned_teams_count?: number;
  registrations_count?: number;
  created_at?: string;
  last_login_at?: string;
}

export interface PlayerStatistic {
  id: number;
  user_id: number;
  game_id: number;
  matches_played: number;
  wins: number;
  losses: number;
  draws?: number;
  win_rate?: number;
  eliminations?: number;
  kd_ratio?: number;
  tournaments_played?: number;
  tournament_wins?: number;
  elo_rating?: number;
  points?: number;
  game?: Game;
}

export interface TeamMember {
  id: number;
  user_id: number;
  user?: User;
  role: string;
  position?: string | null;
  jersey_number?: number | null;
  is_starter?: boolean;
  status?: string;
  joined_at?: string;
}

export interface Team {
  id: number;
  name: string;
  slug: string;
  logo_url?: string | null;
  banner_url?: string | null;
  description?: string | null;
  country?: string | null;
  region?: string | null;
  status?: string;
  roster_locked?: boolean;
  game?: Game;
  owner?: User;
  captain?: User;
  members?: TeamMember[];
  all_members?: TeamMember[];
  members_count?: number;
  achievements?: TeamAchievement[];
  statistics?: TeamStatistic[];
  registrations?: Registration[];
  created_at?: string;
}

export interface TeamAchievement {
  id: number;
  team_id: number;
  tournament_id?: number | null;
  title?: string;
  placement?: number | null;
  prize_amount?: number | null;
  awarded_at?: string | null;
  tournament?: Tournament;
}

export interface TeamStatistic {
  id: number;
  team_id: number;
  game_id?: number | null;
  matches_played: number;
  wins: number;
  losses: number;
  draws?: number;
  points?: number;
  game?: Game;
}

export interface PrizeDistribution {
  id: number;
  placement: number;
  label?: string | null;
  amount: number;
  currency?: string;
  status?: string;
}

export interface Tournament {
  id: number;
  organizer_id: number;
  game_id: number;
  title: string;
  slug: string;
  description?: string | null;
  logo_url?: string | null;
  banner_url?: string | null;
  region?: string | null;
  platform?: string | null;
  category?: string | null;
  participant_type?: string;
  format?: string;
  status: string;
  max_participants?: number;
  min_participants?: number;
  reserve_slots?: number;
  registration_starts_at?: string | null;
  registration_ends_at?: string | null;
  starts_at?: string | null;
  ends_at?: string | null;
  entry_fee?: number;
  currency?: string;
  prize_pool?: number;
  prize_distribution?: unknown;
  settings?: Record<string, unknown> | null;
  rules_summary?: string | null;
  is_featured?: boolean;
  game?: Game;
  organizer?: User;
  prize_distributions?: PrizeDistribution[];
  sponsors?: TournamentSponsor[];
  participants?: Participant[];
  announcements?: Announcement[];
  participants_count?: number;
  registrations_count?: number;
  matches_count?: number;
  created_at?: string;
}

export interface Announcement {
  id: number;
  tournament_id: number;
  title: string;
  body: string;
  is_pinned?: boolean;
  author?: User;
  created_at?: string;
}

export interface Participant {
  id: number;
  tournament_id: number;
  registration_id?: number | null;
  participant_type: string;
  user_id?: number | null;
  team_id?: number | null;
  seed?: number | null;
  status?: string;
  team?: Team;
  user?: User;
}

export interface MatchParticipant {
  id: number;
  match_id: number;
  tournament_participant_id: number;
  side: number;
  score: number;
  placement?: number | null;
  eliminations?: number | null;
  is_winner?: boolean;
  status?: string;
  name?: string;
  tournament_participant?: Participant;
}

export interface MatchResult {
  id: number;
  match_id: number;
  notes?: string | null;
  submitted_by?: number;
  status: string;
  winner_participant_id?: number | null;
  payload?: {
    participants?: { participant_id: number; score: number }[];
    is_draw?: boolean;
    notes?: string | null;
  };
  submitter?: User;
  created_at?: string;
}

export interface GameMatch {
  id: number;
  tournament_id: number;
  stage_id?: number | null;
  group_id?: number | null;
  round: number;
  position: number;
  bracket_type?: string;
  label?: string | null;
  format?: string;
  best_of?: number;
  scheduled_at?: string | null;
  timezone?: string;
  location?: string | null;
  status: string;
  referee_id?: number | null;
  winner_participant_id?: number | null;
  metadata?: Record<string, unknown> | null;
  started_at?: string | null;
  completed_at?: string | null;
  tournament?: Tournament;
  participants?: MatchParticipant[];
  latest_result?: MatchResult | null;
  winner?: Participant;
  referee?: User;
}

export interface BracketNode {
  id: number;
  match_id?: number | null;
  round: number;
  position: number;
  bracket_type: string;
  label?: string | null;
  next_node_id?: number | null;
  next_slot?: number | null;
  source_a_node_id?: number | null;
  source_b_node_id?: number | null;
  status?: string;
  match?: GameMatch | null;
}

export interface Bracket {
  id: number;
  tournament_id: number;
  stage_id?: number | null;
  format: string;
  settings?: Record<string, unknown> | null;
  generated_at?: string | null;
  nodes?: BracketNode[];
}

export interface Standing {
  id: number;
  tournament_id: number;
  tournament_participant_id: number;
  stage_id?: number | null;
  group_id?: number | null;
  played: number;
  wins: number;
  losses: number;
  draws: number;
  points: number;
  score_for: number;
  score_against: number;
  placement?: number | null;
  participant?: Participant;
  group?: { id: number; name: string } | null;
  stage?: { id: number; name: string } | null;
}

export interface NewsPost {
  id: number;
  author_id?: number;
  title: string;
  slug: string;
  excerpt?: string | null;
  body?: string | null;
  image_url?: string | null;
  status?: string;
  published_at?: string | null;
  author?: User;
  created_at?: string;
}

export interface Ranking {
  id: number;
  subject_type: 'user' | 'team';
  subject_id: number;
  game_id?: number | null;
  scope: string;
  scope_value?: string | null;
  points: number;
  rank: number;
  previous_rank?: number | null;
  matches_played?: number;
  wins?: number;
  losses?: number;
  game?: Game;
  subject?: User | Team;
}

export interface Registration {
  id: number;
  tournament_id: number;
  user_id?: number | null;
  team_id?: number | null;
  registered_by?: number | null;
  status: string;
  payment_status?: string;
  roster?: { users?: number[]; game_profile?: Record<string, unknown> } | null;
  seed?: number | null;
  notes?: string | null;
  tournament?: Tournament;
  team?: Team;
  user?: User;
  entry_fee_payment?: {
    id: number;
    status: string;
    amount: number;
    currency?: string;
  } | null;
  created_at?: string;
}

export interface NotificationItem {
  id: string;
  type: string;
  data: {
    event?: string;
    title?: string;
    body?: string;
    data?: Record<string, unknown>;
    action_url?: string | null;
  };
  read_at?: string | null;
  created_at?: string;
}

export interface Dispute {
  id: number;
  tournament_id?: number | null;
  match_id?: number | null;
  raised_by: number;
  assigned_to?: number | null;
  category: string;
  title: string;
  description: string;
  status: string;
  decision?: string | null;
  resolution_notes?: string | null;
  raiser?: User;
  against?: User;
  assignee?: User;
  tournament?: Tournament;
  match?: GameMatch;
  created_at?: string;
}

export interface Sponsor {
  id: number;
  company_name: string;
  slug: string;
  logo_url?: string | null;
  website?: string | null;
  description?: string | null;
  category?: string;
  status?: string;
  contact_name?: string | null;
  contact_email?: string | null;
  contact_phone?: string | null;
  tournaments?: { id: number; tournament?: Tournament }[];
  applications?: SponsorshipApplication[];
  created_at?: string;
}

export interface Advertisement {
  id: number;
  title: string;
  advertiser_name: string;
  image_url?: string | null;
  target_url?: string | null;
  placement?: string;
  status?: string;
  impressions?: number;
  clicks?: number;
}

export interface PaginationMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
  from?: number;
  to?: number;
}

export interface Paginated<T> {
  data: T[];
  links?: Record<string, string | null>;
  meta?: PaginationMeta;
}

export interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
}

export interface Stream {
  id: number;
  tournament_id: number;
  match_id?: number | null;
  provider?: string | null;
  title: string;
  url: string;
  embed_url?: string | null;
  thumbnail_url?: string | null;
  scheduled_at?: string | null;
  started_at?: string | null;
  ended_at?: string | null;
  status: string;
  meta?: Record<string, unknown> | null;
  tournament?: Tournament;
  match?: GameMatch;
  created_at?: string;
}

export interface BroadcastOverlay {
  id: number;
  tournament_id: number;
  match_id?: number | null;
  name: string;
  token: string;
  layout?: Record<string, unknown> | null;
  theme?: string | null;
  is_active: boolean;
  tournament?: Tournament;
  match?: GameMatch | null;
  created_at?: string;
}

export interface TournamentSponsor {
  id: number;
  tournament_id: number;
  sponsor_id: number;
  package_id?: number | null;
  placement?: string | null;
  starts_at?: string | null;
  ends_at?: string | null;
  sponsor?: Sponsor;
  package?: SponsorshipPackage | null;
}

export interface SponsorshipPackage {
  id: number;
  name: string;
  slug: string;
  level?: string | null;
  price: number;
  currency: string;
  description?: string | null;
  benefits?: string[] | null;
  is_active?: boolean;
}

export interface SponsorshipApplication {
  id: number;
  sponsor_id: number;
  tournament_id: number;
  package_id?: number | null;
  status: string;
  message?: string | null;
  contract_details?: string | null;
  campaign_starts_at?: string | null;
  campaign_ends_at?: string | null;
  approved_at?: string | null;
  sponsor?: Sponsor;
  tournament?: Tournament;
  package?: SponsorshipPackage | null;
  created_at?: string;
}

export interface SubscriptionPlan {
  id: number;
  name: string;
  slug: string;
  price: number;
  currency: string;
  interval: string;
  description?: string | null;
  features?: string[] | null;
  is_active?: boolean;
}

export interface Subscription {
  id: number;
  user_id: number;
  subscription_plan_id: number;
  status: string;
  starts_at?: string | null;
  ends_at?: string | null;
  cancelled_at?: string | null;
  plan?: SubscriptionPlan | null;
  created_at?: string;
}

export interface Refund {
  id: number;
  tournament_registration_id: number;
  payment_transaction_id?: number | null;
  requested_by: number;
  processed_by?: number | null;
  amount: number;
  currency: string;
  reason: string;
  status: string;
  notes?: string | null;
  processed_at?: string | null;
  requester?: User;
  processor?: User | null;
  registration?: Registration;
  created_at?: string;
}

export interface PrizePayout {
  id: number;
  tournament_id: number;
  tournament_prize_distribution_id?: number | null;
  tournament_participant_id?: number | null;
  amount: number;
  currency?: string;
  status: string;
  reference?: string | null;
  paid_at?: string | null;
  distribution?: PrizeDistribution;
  created_at?: string;
}

export interface PaymentTransaction {
  id: number;
  user_id?: number | null;
  payable_type?: string | null;
  payable_id?: number | null;
  gateway?: string | null;
  reference?: string | null;
  amount: number;
  currency: string;
  status: string;
  payload?: Record<string, unknown> | null;
  paid_at?: string | null;
  user?: User;
  created_at?: string;
}

export interface NotificationPreference {
  id?: number;
  user_id?: number;
  event: string;
  in_app: boolean;
  email: boolean;
  sms: boolean;
}

export interface SystemSetting {
  id?: number;
  key: string;
  value: string;
  type: string;
  group: string;
  is_public: boolean;
}

export interface Report {
  id: number;
  reporter_id: number;
  handled_by?: number | null;
  subject_type: string;
  subject_id: number;
  category: string;
  description: string;
  status: string;
  resolution?: string | null;
  resolved_at?: string | null;
  reporter?: User;
  handler?: User | null;
  created_at?: string;
}

export interface AuditLog {
  id: number;
  user_id?: number | null;
  action: string;
  subject_type?: string | null;
  subject_id?: number | null;
  meta?: Record<string, unknown> | null;
  ip_address?: string | null;
  user?: User;
  created_at?: string;
}

export interface ActivityLog {
  id: number;
  user_id?: number | null;
  type: string;
  description?: string | null;
  subject_type?: string | null;
  subject_id?: number | null;
  meta?: Record<string, unknown> | null;
  user?: User;
  created_at?: string;
}

export interface TeamInvitation {
  id: number;
  team_id: number;
  user_id?: number | null;
  email?: string | null;
  invited_by: number;
  status: string;
  message?: string | null;
  team?: Team;
  inviter?: User;
  created_at?: string;
}

export interface TeamApplication {
  id: number;
  team_id: number;
  user_id: number;
  status: string;
  message?: string | null;
  reviewed_by?: number | null;
  reviewed_at?: string | null;
  user?: User;
  created_at?: string;
}

export interface TeamMessage {
  id: number;
  team_id: number;
  user_id: number;
  body: string;
  user?: User;
  created_at?: string;
}

export interface MatchMessage {
  id: number;
  match_id: number;
  user_id: number;
  body: string;
  is_announcement?: boolean;
  user?: User;
  created_at?: string;
}

export interface MatchEvidence {
  id: number;
  match_id?: number | null;
  match_result_id?: number | null;
  dispute_id?: number | null;
  uploaded_by: number;
  file_path?: string;
  original_name?: string | null;
  mime_type?: string | null;
  size?: number | null;
  notes?: string | null;
  download_url?: string | null;
  uploader?: User;
  created_at?: string;
}

export interface DisputeMessage {
  id: number;
  dispute_id: number;
  user_id: number;
  body: string;
  is_internal?: boolean;
  user?: User;
  created_at?: string;
}
