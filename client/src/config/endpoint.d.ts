export interface Endpoints {
  apiBaseUrl: string;
  socketBaseUrl: string;
}
export function getConfiguredEndpoints(value: string | undefined, release: boolean): Endpoints;
export function validateReleaseEnvironment(env: Record<string, string | undefined>): Endpoints;
