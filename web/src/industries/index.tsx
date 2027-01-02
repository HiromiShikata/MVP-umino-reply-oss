import { useCurrentSession } from '../shell/adapter/repository/useCurrentSession';
import { IndustryList } from './adapter/presentation/IndustryList';
import { useIndustries } from './adapter/repository/useIndustries';

export const IndustriesPage = () => {
  const session = useCurrentSession();
  const tenantId = session.kind === 'signedIn' ? session.user.tenantId : null;
  const repository = useIndustries(tenantId);
  return <IndustryList {...repository} onSave={repository.save} onDelete={repository.remove} />;
};
