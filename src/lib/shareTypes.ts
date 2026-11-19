export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed';

export type ShareCardData = {
  loungeName: string;
  airport: string;
  stars: number;
  comment: string | null;
  /** «4 su 5», già tradotto */
  ratedLabel: string;
  url: string;
};
