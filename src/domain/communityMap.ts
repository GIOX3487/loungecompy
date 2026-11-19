import type { CommunityComment, RatingStats } from './communityTypes.ts';

export type CommentRow = {
  id: string;
  lounge_key: string;
  body: string;
  created_at: string;
  hidden: boolean;
  user_id: string;
  comment_author_nickname: string | null;
};

export type StatsRow = { lounge_key: string; avg_rating: number | null; rating_count: number };

export function mapComment(row: CommentRow, myUserId: string | null): CommunityComment {
  return {
    id: row.id,
    loungeKey: row.lounge_key,
    nickname: row.comment_author_nickname ?? '',
    body: row.body,
    createdAt: row.created_at,
    mine: myUserId !== null && row.user_id === myUserId,
    hidden: row.hidden,
  };
}

export function mapStats(row: StatsRow | null, loungeKey: string): RatingStats {
  if (!row) return { loungeKey, average: null, count: 0 };
  return { loungeKey, average: row.avg_rating, count: row.rating_count };
}
