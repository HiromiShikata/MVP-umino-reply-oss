import { ownerScreenGroups } from './crawl';
import { ownerScreenGroupTest } from './owner-screen-group';

ownerScreenGroupTest(
  'owner screens 12 to 18 (users, organizations and roles) render at 1280 px and 390 px',
  ownerScreenGroups.usersOrganizationsAndRoles,
);
