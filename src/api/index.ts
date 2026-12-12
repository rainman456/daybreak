import type { ApiClient } from './ApiClient';
import { HttpApiClient } from './HttpApiClient';
import { MockApiClient } from './MockApiClient';

const useMock =
  import.meta.env.VITE_USE_MOCK === undefined || import.meta.env.VITE_USE_MOCK === 'true';

export const api: ApiClient = useMock ? new MockApiClient() : new HttpApiClient();
export { ApiClientError } from './ApiClient';
export type { ApiClient } from './ApiClient';
export { HttpApiClient } from './HttpApiClient';
export { MockApiClient } from './MockApiClient';
