export type ReportType = 'rating' | 'photo' | 'lounge_data';
export type ReportAction = 'hide_rating' | 'delete_photo' | 'dismiss';

export type AdminOverview = {
  users: number; users7d: number; checkins7d: number; photosPending: number;
  reportsOpen: number; ratings: number; admins: number;
};
export type AdminStats = {
  active7d: number; visitors7d: number; installs: number; shares30d: number;
  checkinsByDay: { day: string; n: number }[];
  topViews: { id: string; name: string; airport: string; n: number }[];
  topSearches: { q: string; n: number }[];
  emptySearches: { q: string; n: number }[];
};
export type AdminReport = {
  id: number; type: ReportType; reason: string | null; reporter: string | null;
  createdAt: string; detail: string | null; loungeId: string | null;
};
export type AdminPhoto = {
  id: string; path: string; loungeId: string; loungeName: string; airport: string;
  userName: string; userEmail: string; createdAt: string;
};
export type AdminUser = {
  id: string; email: string; name: string | null; isAdmin: boolean; createdAt: string; checkins: number; ratings: number;
};
export type AdminRow = { id: string | null; email: string; name: string | null; createdAt: string; pending: boolean };
export type AdminLogRow = { createdAt: string; admin: string | null; action: string; targetRef: string | null };

/** Campi di testo di una lounge modificabili dal pannello (sottoinsieme sicuro di `admin_update_lounge`). */
export type LoungeFields = {
  price: string; stay: string; hours: string; pos: string; status: string; note: string;
  src_a: string; src_p: string; src_s: string;
};
export type LoungeField = keyof LoungeFields;
export type LoungeRecord = { id: string; name: string; airport: string; checked: string | null; fields: LoungeFields };
export type LoungeListItem = { id: string; name: string; airport: string };
