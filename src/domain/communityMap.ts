import type { Rating } from './community.ts';
import type { CheckinResult, CommunityRating, RatingStats } from './communityTypes.ts';

export type StatsRow = {
  lounge_id: string;
  avg_stars: number | null;
  n_ratings: number;
  visits_30d: number;
};

export type RatingRow = {
  user_id: string;
  lounge_id: string;
  stars: number;
  comment: string | null;
  hidden: boolean;
  created_at: string;
  profiles: { display_name: string | null } | null;
};

export function mapStats(row: StatsRow): RatingStats {
  return {
    loungeId: row.lounge_id,
    average: row.avg_stars === null ? null : Number(row.avg_stars),
    count: Number(row.n_ratings),
    visits30d: Number(row.visits_30d),
  };
}

export function mapRating(row: RatingRow, myUserId: string | null): CommunityRating {
  return {
    loungeId: row.lounge_id,
    userId: row.user_id,
    nickname: row.profiles?.display_name ?? '',
    stars: row.stars as Rating,
    comment: row.comment,
    createdAt: row.created_at,
    mine: myUserId !== null && row.user_id === myUserId,
    hidden: row.hidden,
  };
}

function kmOf(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/** Interpreta il jsonb di `do_checkin`; qualsiasi forma inattesa → Error('generic'). */
export function mapCheckin(json: unknown): CheckinResult {
  if (typeof json === 'object' && json !== null) {
    const j = json as Record<string, unknown>;
    if (j.ok === true && typeof j.verified === 'boolean') {
      return { ok: true, verified: j.verified, km: kmOf(j.km) };
    }
    if (j.ok === false && j.dup === true) return { ok: false, reason: 'duplicate' };
    if (j.ok === false && typeof j.ap === 'string') {
      return { ok: false, reason: 'far', km: kmOf(j.km), airport: j.ap };
    }
  }
  throw new Error('generic');
}
