/**
 * The 36 places in the "Where AI looks" series. One list feeds the cover art, the map
 * figure and the counts, so they can't disagree with each other.
 */
export type BranchKey =
  | 'website' | 'reviews' | 'maps' | 'communities' | 'social' | 'press' | 'transcripts' | 'company'

export type Branch = { key: BranchKey; name: string; color: string; slug?: string; places: string[] }

export const HUB_SLUG = 'places-ai-looks-before-recommending-a-business'

export const BRANCHES: Branch[] = [
  { key: 'website', name: 'Your website', color: '#16162a', places: ['Your own website'] },
  {
    key: 'reviews', name: 'Review sites', color: '#f97316', slug: 'review-sites-ai-recommendations',
    places: ['Google reviews', 'Yelp', 'Trustpilot', 'Tripadvisor', 'BBB', 'G2', 'Capterra', 'Clutch'],
  },
  {
    key: 'maps', name: 'Maps and directories', color: '#fb923c', slug: 'local-listings-ai-recommendations',
    places: ['Google Business Profile', 'Apple Maps', 'Bing Places', 'Yellow Pages', 'Angi', 'Thumbtack', 'Your industry directory'],
  },
  {
    key: 'communities', name: 'Communities', color: '#ec4899', slug: 'communities-ai-recommendations',
    places: ['Reddit', 'Quora', 'Nextdoor', 'Stack Exchange', 'Industry forums', 'Product Hunt'],
  },
  {
    key: 'social', name: 'Social profiles', color: '#d946ef', slug: 'social-profiles-ai-recommendations',
    places: ['Facebook Page', 'Instagram', 'LinkedIn Page', 'YouTube channel'],
  },
  {
    key: 'press', name: 'Press and lists', color: '#a855f7', slug: 'press-and-best-of-lists-ai-recommendations',
    places: ['News articles', 'Trade publications', '"Best of" lists', 'Wikipedia'],
  },
  {
    key: 'transcripts', name: 'Audio and video', color: '#6366f1', slug: 'podcast-video-ai-recommendations',
    places: ['Your videos, written up', 'Your own podcast', "Podcasts you've been on"],
  },
  {
    key: 'company', name: 'Company and job data', color: '#3b82f6', slug: 'company-job-profiles-ai-recommendations',
    places: ['Crunchbase', 'Glassdoor', 'Indeed'],
  },
]

