import { ownerScreenGroups } from './crawl';
import { ownerScreenGroupTest } from './owner-screen-group';

ownerScreenGroupTest(
  'owner screens 2 to 5 (inquiries and calls) render at 1280 px and 390 px',
  ownerScreenGroups.inquiriesAndCalls,
);
