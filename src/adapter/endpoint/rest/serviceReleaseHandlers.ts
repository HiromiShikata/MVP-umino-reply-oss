import type { ServiceReleaseReadResponse } from '../../../contract/v1/dto';
import type { HandlerDependencies, HandlerMap } from './handlerSupport';

export const serviceReleaseHandlers = ({ inquiryServiceState }: HandlerDependencies): HandlerMap => ({
  'service.release.read': async (c) => {
    const response: ServiceReleaseReadResponse = { inquiryServiceState };
    return c.json(response, 200);
  },
});
