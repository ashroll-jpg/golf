// ============================================================================
// WHAT WE SURVEY. Edit this file to add, remove or reword questions.
//
// Question types
//   single  one choice            (options)
//   multi   pick any              (options, or optionsFrom: 'locationOptions')
//   grid    one choice per row    (rows, or rowsFrom: 'dateWindows'; cols; a row may override cols)
//   text    free text             (long: true for a big box)
// private: true  → answers are hidden from the group; only Captain + co-captains see them.
// rsvp: true     → also asked of Non-Voting Members (who only RSVP; their answers never count).
// Column `score` values are used to rank grid rows on the results page.
// ============================================================================

// ---------------------------------------------------------------- membership
export const TIERS = {
  captain:   { label: 'Captain',           plural: 'Captain',           votes: true },
  cocaptain: { label: 'Co-Captain',        plural: 'Co-Captains',       votes: true },
  voting:    { label: 'Voting Member',     plural: 'Voting Members',    votes: true },
  nonvoting: { label: 'Non-Voting Member', plural: 'Non-Voting Members', votes: false },
};
export const TIER_ORDER = ['captain', 'cocaptain', 'voting', 'nonvoting'];
// Starting tiers. The Captain can change anyone's tier on their card; anyone added later defaults to non-voting.
export const DEFAULT_TIERS = {
  schro: 'captain',
  d: 'cocaptain', co: 'cocaptain', gnome: 'cocaptain',
  estas: 'voting', ling: 'voting', riles: 'voting', jrob: 'voting',
  bo: 'nonvoting', coach: 'nonvoting', loge: 'nonvoting',
};
export const tierOf = p => (p && (p.tier || DEFAULT_TIERS[p.id])) || 'nonvoting';
export const isVoter = p => TIERS[tierOf(p)].votes;

// Tie-breaks: every vote counts the same. If options tie, the co-captains' votes decide;
// if still tied, the Captain's vote decides.

export const STAGES = [
  { id: 'setup',     phase: 1, label: 'Warming up',             blurb: 'The co-captains are setting up the survey. Stretch those hammies.' },
  { id: 'r1',        phase: 1, label: 'Round 1: The Big Survey', blurb: 'Everyone fills out the full survey: dates, budget, where, how much golf.' },
  { id: 'r1_review', phase: 1, label: 'Picking finalists',      blurb: 'Round 1 is closed. The co-captains are narrowing it to 2–3 date and location finalists.' },
  { id: 'r2',        phase: 1, label: 'Round 2: Finals vote',   blurb: 'Rank the finalist dates and locations.' },
  { id: 'r2_review', phase: 1, label: 'Final call',             blurb: 'Votes are in. The co-captains are making the call.' },
  { id: 'locked',    phase: 1, label: 'Locked in',              blurb: 'Dates and location are set. Booking opens soon.' },
  { id: 'booking',   phase: 2, label: 'Booking',                blurb: 'Lodging, tee times and travel are getting booked.' },
  { id: 'tracking',  phase: 3, label: 'Trip time',              blurb: 'All the details in one place.' },
];
export const PHASES = { 1: 'Planning', 2: 'Booking', 3: 'Tracking' };

export const REGIONS = {
  midwest: 'Drivable Midwest',
  southeast: 'Southeast (drive or fly)',
  fly: 'Fly-to destination',
  nominated: 'Group nominations',
};

// Starter location list; the Captain can edit it in Admin. Nominations come in through the survey.
export const DEFAULT_LOCATIONS = [
  { id: 'sand-valley', name: 'Sand Valley, WI', region: 'midwest' },
  { id: 'kohler', name: 'Kohler / Whistling Straits, WI', region: 'midwest' },
  { id: 'erin-hills', name: 'Erin Hills, WI', region: 'midwest' },
  { id: 'traverse-city', name: 'Traverse City / Arcadia Bluffs, MI', region: 'midwest' },
  { id: 'french-lick', name: 'French Lick, IN', region: 'midwest' },
  { id: 'myrtle', name: 'Myrtle Beach, SC', region: 'southeast' },
  { id: 'pinehurst', name: 'Pinehurst, NC', region: 'southeast' },
  { id: 'kiawah', name: 'Kiawah / Charleston, SC', region: 'southeast' },
  { id: 'bandon', name: 'Bandon Dunes, OR', region: 'fly' },
  { id: 'scottsdale', name: 'Scottsdale, AZ (in July. Bold.)', region: 'fly' },
  { id: 'vegas', name: 'Las Vegas, NV', region: 'fly' },
  { id: 'streamsong', name: 'Streamsong, FL', region: 'fly' },
];

// Thursday–Sunday windows covering June and July. Trip length is voted separately.
export function defaultDateWindows(year) {
  const out = [];
  const fmt = d => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  for (let d = new Date(Date.UTC(year, 5, 1)); d.getUTCMonth() <= 6; d.setUTCDate(d.getUTCDate() + 1)) {
    if (d.getUTCDay() !== 4) continue;
    const sun = new Date(d); sun.setUTCDate(sun.getUTCDate() + 3);
    const id = d.toISOString().slice(0, 10);
    const july4 = d.getUTCMonth() === 6 && d.getUTCDate() <= 4 && sun.getUTCDate() >= 4;
    out.push({ id, label: `Thu ${fmt(d)} – Sun ${fmt(sun)}${july4 ? ' 🇺🇸 (July 4th)' : ''}` });
  }
  return out;
}

const AVAIL = [
  { id: 'yes', label: '✅ Works', score: 2 },
  { id: 'maybe', label: '🤔 Maybe', score: 1 },
  { id: 'no', label: '❌ Can\'t', score: 0 },
];
const INTEREST = [
  { id: '0', label: 'Hard no', score: 0 },
  { id: '1', label: 'Meh', score: 1 },
  { id: '2', label: 'Into it', score: 2 },
  { id: '3', label: 'Love it', score: 3 },
];

export const ROUND1 = [
  {
    section: 'The basics',
    questions: [
      { id: 'status', type: 'single', required: true, rsvp: true, label: 'Are you in?',
        options: [
          { id: 'in', label: "I'm in. Book it." },
          { id: 'probably', label: 'Probably (75%)' },
          { id: 'longshot', label: 'Long shot, but keep me posted' },
          { id: 'out', label: 'Out this year (boo)' },
        ] },
      { id: 'email', type: 'email', private: true, required: true, rsvp: true, label: 'Email',
        help: 'For trip logistics only. Only the co-captains see it.', placeholder: 'you@example.com' },
      { id: 'handicap', type: 'text', label: 'Handicap (or an honest description of your game)', placeholder: 'e.g. 14, or "bogey golf with flashes of brilliance"' },
    ],
  },
  {
    section: 'When',
    questions: [
      { id: 'dates', type: 'grid', rsvp: true, rowsFrom: 'dateWindows', cols: AVAIL, label: 'Which weekends work?', help: 'Mark each window. Trip length gets voted next, so a Thu–Sun window could become Wed–Sun or Fri–Sun.' },
      { id: 'nights', type: 'multi', label: 'Which trip lengths work for you?', options: [
        { id: '2', label: '2 nights' }, { id: '3', label: '3 nights' }, { id: '4', label: '4 nights' }] },
      { id: 'depart', type: 'single', label: 'Leave on…', options: [
        { id: 'wed', label: 'Wednesday' }, { id: 'thu', label: 'Thursday' }, { id: 'fri', label: 'Friday' }, { id: 'either', label: 'Any of these' }] },
    ],
  },
  {
    section: 'Where',
    questions: [
      { id: 'regions', type: 'grid', label: 'How do you feel about each type of trip?', cols: INTEREST, rows: [
        { id: 'midwest', label: 'Drivable Midwest' },
        { id: 'southeast', label: 'Southeast (drive or fly)' },
        { id: 'fly', label: 'Fly-to destination' }] },
      { id: 'places', type: 'multi', optionsFrom: 'locationOptions', label: 'Any of these you\'d be fired up about?', help: 'Pick as many as you like.' },
      { id: 'nominate', type: 'text', label: 'Nominate a spot that\'s not on the list', placeholder: 'Place + why it slaps' },
      { id: 'travel', type: 'single', label: 'Drive or fly?', options: [
        { id: 'drive', label: 'Drive' }, { id: 'fly', label: 'Fly' }, { id: 'either', label: 'Either' }] },
      { id: 'maxDrive', type: 'single', label: 'Longest drive you\'d do (one way)', options: [
        { id: '3', label: 'Under 3 hrs' }, { id: '6', label: '3–6 hrs' }, { id: '9', label: '6–9 hrs' }, { id: '99', label: '9+ hrs. Road trip legend.' }] },
    ],
  },
  {
    section: 'Money 🔒',
    note: 'Only the co-captains see individual budgets. Everyone else sees anonymous totals.',
    questions: [
      { id: 'budget', type: 'grid', private: true, label: 'What are you comfortable spending, per person, for the whole trip?', rows: [
        { id: 'lodging', label: '🏠 Lodging', cols: [
          { id: 'a', label: '< $300', score: 1 }, { id: 'b', label: '$300–600', score: 2 }, { id: 'c', label: '$600–1,000', score: 3 }, { id: 'd', label: '$1,000+', score: 4 }] },
        { id: 'golf', label: '⛳ Golf (all rounds)', cols: [
          { id: 'a', label: '< $300', score: 1 }, { id: 'b', label: '$300–600', score: 2 }, { id: 'c', label: '$600–1,000', score: 3 }, { id: 'd', label: '$1,000+', score: 4 }] },
        { id: 'travel', label: '✈️ Travel', cols: [
          { id: 'a', label: '< $150', score: 1 }, { id: 'b', label: '$150–400', score: 2 }, { id: 'c', label: '$400–700', score: 3 }, { id: 'd', label: '$700+', score: 4 }] },
        { id: 'fun', label: '🍻 Food & fun', cols: [
          { id: 'a', label: '< $200', score: 1 }, { id: 'b', label: '$200–400', score: 2 }, { id: 'c', label: '$400+', score: 3 }, { id: 'd', label: 'Let it ride', score: 4 }] },
      ] },
    ],
  },
  {
    section: 'The golf',
    questions: [
      { id: 'rounds', type: 'single', label: 'How much golf?', options: [
        { id: '1', label: '1 round a day' }, { id: '1.5', label: '18 + a casual 9' }, { id: '2', label: '36 a day. Sleep is for the weak.' }] },
      { id: 'quality', type: 'single', label: 'Course priority', options: [
        { id: 'bucket', label: 'Bucket-list courses, whatever it costs' },
        { id: 'balance', label: 'Great courses, fair price' },
        { id: 'volume', label: 'Cheap and cheerful, more golf' }] },
      { id: 'cart', type: 'single', label: 'Walk or ride?', options: [
        { id: 'cart', label: 'Cart please' }, { id: 'walk', label: 'Walk it' }, { id: 'either', label: 'No preference' }] },
    ],
  },
  {
    section: 'Off the course',
    questions: [
      { id: 'lodging', type: 'single', label: 'Where should we stay?', options: [
        { id: 'house', label: 'One big house, all together' },
        { id: 'resort', label: 'Stay-and-play resort (Jrob approved)' },
        { id: 'hotel', label: 'Hotel' }] },
      { id: 'sleeping', type: 'single', label: 'Sleeping arrangements', options: [
        { id: 'room', label: 'Need my own room' },
        { id: 'bed', label: 'Own bed, sharing a room is fine' },
        { id: 'share', label: 'Will share a bed, whatever' },
        { id: 'couch', label: 'Couch is fine, I\'m a legend' }] },
      { id: 'extras', type: 'multi', label: 'What else matters?', options: [
        { id: 'nightlife', label: 'Nightlife' }, { id: 'casino', label: 'Casino' }, { id: 'food', label: 'Great food' },
        { id: 'water', label: 'Pool / lake / beach' }, { id: 'sports', label: 'Sports bar' }, { id: 'cigars', label: 'Cigars & whiskey' },
        { id: 'cards', label: 'Card games' }, { id: 'sleep', label: 'Actually sleeping' }] },
      { id: 'hotTake', type: 'text', long: true, label: 'Anything else? Demands, grievances, hot takes.' },
    ],
  },
];

export const ROUND1_QUESTIONS = ROUND1.flatMap(s => s.questions);
export const RSVP_QUESTIONS = ROUND1_QUESTIONS.filter(q => q.rsvp);

// Filler text for the Captain's demo sandbox.
export const FAKE_TAKES = [
  'Bring back the 7am tee times. Kidding. Do not.',
  'Whoever books the house gets the master. That is the law.',
  'I will be practicing. (I will not be practicing.)',
  'No phones on the course. Except for Riles\' speaker.',
  'Breakfast burritos or I walk.',
  'Mulligans are a human right.',
];
