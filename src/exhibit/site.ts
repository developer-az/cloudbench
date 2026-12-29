/** The site in one table: the story in order, then every reference page under the question it answers. */

export type StoryPage = 'equipment' | 'route' | 'distance' | 'drill' | 'backup' | 'cost';
export type LabPage =
  | 'learn-ciena' | 'learn-compare' | 'learn-trip' | 'learn-joins'
  | 'learn-light' | 'learn-incident' | 'learn-pipeline' | 'learn-handoff';
export type TopicPage =
  | LabPage | 'photo' | 'makers' | 'maker-pair' | 'map' | 'history' | 'news' | 'next'
  | 'fiber-price' | 'app-bill' | 'server-prices' | 'server-pair' | 'cloud-near' | 'cloud-pick' | 'latency'
  | 'assumptions' | 'sources' | 'glossary';
export type PageId = 'top' | 'explore' | StoryPage | TopicPage;

export interface StoryStep {
  page: StoryPage;
  hash: string;
  label: string;
  title: string;
  /** What this step is about and why it follows the one before. */
  deck: string;
}

export const STORY: readonly StoryStep[] = [
  {
    page: 'equipment', hash: '#equipment', label: 'Equipment', title: 'Data becomes light.',
    deck: 'The service starts as ordinary data in a rack. Choose a stage to see what happens on the way into the fiber. The examples come from Ciena, a Maryland company that makes this equipment.',
  },
  {
    page: 'route', hash: '#route', label: 'Route', title: 'The light needs a route.',
    deck: 'Our service runs from Ashburn, Virginia, to Columbia, Maryland. The cities are real, but the fiber between them is made up for this story. A real network in the same area is drawn behind it.',
  },
  {
    page: 'distance', hash: '#distance', label: 'Distance', title: 'Faster signals cover less distance.',
    deck: 'A route also has to be short enough. Every speed has a limit, called its reach. Past that distance, equipment has to rebuild the signal.',
  },
  {
    page: 'drill', hash: '#optical-restoration', label: 'Fiber cut', title: 'Now keep the service online.',
    deck: 'You have seen the equipment, the route and the limits. Your turn to run the network: switch the service on, then bring it back after its fiber is cut.',
  },
  {
    page: 'backup', hash: '#optical-debrief', label: 'Backup', title: 'What would a backup have used?',
    deck: 'After a cut, you can look for a new path or switch to one you kept in reserve. This compares how much fiber capacity each choice uses. The next step puts a price on it.',
  },
  {
    page: 'cost', hash: '#link-price', label: 'Cost', title: 'Would you pay for the backup?',
    deck: 'Here is the same link from Ashburn to Columbia with a monthly price: first on its own, then with the backup you just compared.',
  },
];

export interface TopicView {
  page: TopicPage;
  hash: string;
  /** The tab name when several views share one topic. */
  label: string;
  deck: string;
}

export interface Topic {
  title: string;
  blurb: string;
  views: readonly TopicView[];
}

const single = (page: TopicPage, hash: string, title: string, blurb: string): Topic => ({
  title, blurb, views: [{ page, hash, label: title, deck: blurb }],
});

export const TOPIC_GROUPS: readonly { id: string; question: string; note?: string; topics: readonly Topic[] }[] = [
  {
    id: 'explore-light',
    question: 'How does light carry data?',
    topics: [
      single('photo', '#light', 'Follow a photo to a server', 'Six stops between a phone and the cloud, and how long light spends in the fiber.'),
      single('learn-trip', '#learn-trip', 'Step through a web request', 'Eight steps from typing an address to light leaving the rack.'),
      single('learn-light', '#learn-light', 'Find room for a signal', 'Pick two towns and a speed, then see which fiber routes have space.'),
    ],
  },
  {
    id: 'explore-operate',
    question: 'How do people keep it running?',
    topics: [
      single('learn-ciena', '#learn-ciena', 'See the layers of a network', 'Six layers of Ciena equipment and software, from the chip up.'),
      single('learn-incident', '#learn-incident', 'Trace many alarms to one cut', 'Cut a fiber, see which alarms it explains, then approve a way around it.'),
      single('learn-pipeline', '#learn-pipeline', 'Check readings before trusting them', 'See how a few bad readings change the picture of a healthy signal.'),
    ],
  },
  {
    id: 'explore-check',
    question: 'How do engineers check their work?',
    note: 'These two are about data and teamwork, not light. A network team depends on both.',
    topics: [
      single('learn-joins', '#learn-joins', 'Count capacity correctly', 'See how one database query can count the same box more than once.'),
      single('learn-handoff', '#learn-handoff', 'Hand work across time zones', 'Use a failing test to show the next teammate exactly what to fix.'),
    ],
  },
  {
    id: 'explore-makers',
    question: 'Who builds it, and where?',
    topics: [
      {
        title: 'Compare equipment makers',
        blurb: 'How fast and how far equipment from six companies can go, with sources.',
        views: [
          { page: 'makers', hash: '#field', label: 'All six', deck: 'Each step on the chart is a speed and the distance it covers. Choose a company to highlight it and read its profile.' },
          { page: 'maker-pair', hash: '#arena-optical', label: 'Two side by side', deck: 'Choose two companies, then switch between planning estimates and trials reported on land.' },
          { page: 'learn-compare', hash: '#learn-compare', label: 'Four questions', deck: 'Ask every company the same things: how fast, how far, in what box, and with what software.' },
        ],
      },
      single('map', '#atlas', 'See networks on a map', 'Fiber routes, record trials, cloud regions and offices. Choose one to see its source and how exact its location is.'),
      {
        title: 'Get to know Ciena',
        blurb: 'The company’s history, news, results and current projects.',
        views: [
          { page: 'history', hash: '#showcase', label: 'History', deck: 'Choose a year to read what changed and which part of the equipment it affected.' },
          { page: 'news', hash: '#news', label: 'News and results', deck: 'Dated announcements about Ciena and its competitors, followed by Ciena’s reported figures.' },
          { page: 'next', hash: '#initiatives', label: 'What is next', deck: 'Four current projects. Choose one to see the idea and what Ciena claims for it.' },
        ],
      },
    ],
  },
  {
    id: 'explore-cost',
    question: 'What does it cost, and which cloud fits?',
    topics: [
      single('fiber-price', '#model', 'Price a fiber route', 'Set a distance and see the modeled monthly bill for equipment and fiber.'),
      single('app-bill', '#cost', 'Add up an app’s cloud bill', 'Size a small app and see its bill beside a private 500 km fiber link, with three example businesses.'),
      {
        title: 'Compare cloud servers',
        blurb: 'Browse 2,689 listed prices, or put two tested servers side by side.',
        views: [
          { page: 'server-prices', hash: '#cloud-prices', label: 'All prices', deck: 'Each dot is a listed server price. Servers get larger to the right and more expensive toward the top.' },
          { page: 'server-pair', hash: '#arena-cloud', label: 'Two side by side', deck: 'Choose two servers from the list to compare their benchmark scores, prices and network speeds.' },
        ],
      },
      single('cloud-near', '#nearest-cloud', 'Nearest cloud to a city', 'Choose a city to see the closest region of each cloud and how far away it is.'),
      single('cloud-pick', '#bench', 'Pick a cloud for a job', 'Choose what you are building to see which cloud ranks first, and why.'),
      single('latency', '#latency-test', 'Test your own connection', 'Measure how long 16 cloud regions take to answer this browser.'),
    ],
  },
  {
    id: 'explore-method',
    question: 'What do the words and numbers mean?',
    topics: [
      {
        title: 'Check the assumptions and sources',
        blurb: 'What the models assume, what they leave out, and every source.',
        views: [
          { page: 'assumptions', hash: '#method', label: 'Assumptions', deck: 'What the models assume and what they leave out.' },
          { page: 'sources', hash: '#sources-title', label: 'Sources', deck: 'The pages and filings behind the calculators, charts and map.' },
        ],
      },
      single('glossary', '#glossary', 'Look up a word', 'Short definitions of the network, cloud and measurement terms used here.'),
    ],
  },
];

export const TOPICS: readonly Topic[] = TOPIC_GROUPS.flatMap((group) => group.topics);
export const topicFor = (page: PageId) => TOPICS.find((topic) => topic.views.some((view) => view.page === page));
export const storyIndex = (page: PageId) => STORY.findIndex((step) => step.page === page);
/** The step to come back to: the last one opened, kept while the reader is on the opening or in Explore. */
export const storyPlace = (last: StoryPage | null, page: PageId): StoryPage | null => STORY[storyIndex(page)]?.page ?? last;

export interface PageCopy {
  kicker: string;
  title: string;
  deck: string;
}

/** The one heading every page uses, so names match the links that lead to them. */
export function pageCopy(page: PageId): PageCopy {
  const step = STORY[storyIndex(page)];
  if (step) return { kicker: `Step ${storyIndex(page) + 1} of ${STORY.length} · ${step.label}`, title: step.title, deck: step.deck };
  const group = TOPIC_GROUPS.find((item) => item.topics.some((topic) => topic.views.some((view) => view.page === page)));
  const topic = topicFor(page);
  const view = topic?.views.find((item) => item.page === page);
  if (group && topic && view) return { kicker: group.question, title: topic.title, deck: view.deck };
  return {
    kicker: 'Explore',
    title: 'What do you want to know?',
    deck: 'Everything outside the story, sorted by question. Each topic opens on its own page.',
  };
}
