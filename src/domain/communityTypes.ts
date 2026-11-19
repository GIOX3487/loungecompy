export type RatingStats = { loungeKey: string; average: number | null; count: number };

export type CommunityComment = {
  id: string;
  loungeKey: string;
  nickname: string;
  body: string;
  createdAt: string;
  mine: boolean;
  hidden: boolean;
};
