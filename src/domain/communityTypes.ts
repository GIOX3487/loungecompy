import type { Rating } from './community.ts';

export type RatingStats = { loungeId: string; average: number | null; count: number; visits30d: number };

export type CommunityRating = {
  loungeId: string;
  userId: string;
  nickname: string;
  stars: Rating;
  comment: string | null;
  createdAt: string;
  mine: boolean;
  hidden: boolean;
};

export type Occupancy = 'empty' | 'normal' | 'full';

export type CheckinResult =
  | { ok: true; verified: boolean; km: number | null }
  | { ok: false; reason: 'far'; km: number | null; airport: string }
  | { ok: false; reason: 'duplicate' };
