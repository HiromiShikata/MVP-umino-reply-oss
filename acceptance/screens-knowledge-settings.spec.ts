import { ownerScreenGroups } from './crawl';
import { ownerScreenGroupTest } from './owner-screen-group';

ownerScreenGroupTest(
  'owner screens 6 to 11 (knowledge and settings) render at 1280 px and 390 px',
  ownerScreenGroups.knowledgeAndSettings,
);
