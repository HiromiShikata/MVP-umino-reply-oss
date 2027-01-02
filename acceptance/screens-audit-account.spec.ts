import { ownerScreenGroups } from './crawl';
import { ownerScreenGroupTest } from './owner-screen-group';

ownerScreenGroupTest(
  'owner screens 19 and 20 (audit log and account) render at 1280 px and 390 px',
  ownerScreenGroups.auditLogAndAccount,
);
