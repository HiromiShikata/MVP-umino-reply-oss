import type { AuthenticatedActor } from '../../policy/AuthenticatedActor';
import type {
  PhoneNumberPoolRepository,
  PhoneNumberPoolRow,
} from '../adapter-interface/repository/PhoneNumberPoolRepository';
import { failure, type Result, success } from '../Result';

export const phoneNumberPoolList =
  (deps: { readonly phoneNumberPoolRepository: PhoneNumberPoolRepository }) =>
  async (actor: AuthenticatedActor): Promise<Result<PhoneNumberPoolRow[]>> => {
    if (actor.roleKind !== 'superAdmin') return failure({ code: 'forbidden' });
    return success(await deps.phoneNumberPoolRepository.listPool());
  };
