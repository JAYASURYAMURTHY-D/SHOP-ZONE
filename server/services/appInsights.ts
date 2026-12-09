import appInsights from 'applicationinsights';

export interface AppInsightsStatus {
  configured: boolean;
  connected: boolean;
}

let telemetryClient: appInsights.TelemetryClient | null = null;
let status: AppInsightsStatus = {
  configured: false,
  connected: false,
};

export function initAppInsights(): AppInsightsStatus {
  const connStr = (process.env.APPLICATIONINSIGHTS_CONNECTION_STRING || '').trim();
  if (!connStr) {
    status = { configured: false, connected: false };
    return { ...status };
  }

  try {
    appInsights
      .setup(connStr)
      .setAutoCollectRequests(true)
      .setAutoCollectPerformance(true, true)
      .setAutoCollectExceptions(true)
      .setAutoCollectDependencies(true)
      .setAutoCollectConsole(true, true)
      .setUseDiskRetryCaching(true)
      .setSendLiveMetrics(false)
      .start();

    telemetryClient = appInsights.defaultClient;
    telemetryClient.context.tags[telemetryClient.context.keys.cloudRole] = 'shopzone-app-service';
    status = { configured: true, connected: true };
    console.log('[Azure Application Insights] Telemetry initialized.');
  } catch (err) {
    status = { configured: true, connected: false };
    console.warn(
      '[Azure Application Insights] Initialization failed; continuing with console logging.',
      err instanceof Error ? err.message : ''
    );
  }

  return { ...status };
}

export function getAppInsightsStatus(): AppInsightsStatus {
  return { ...status };
}

export function trackEvent(name: string, properties?: Record<string, string | number | boolean>): void {
  if (telemetryClient) {
    const safeProps: Record<string, string> = {};
    if (properties) {
      for (const [k, v] of Object.entries(properties)) {
        safeProps[k] = String(v);
      }
    }
    telemetryClient.trackEvent({ name, properties: safeProps });
  }
}

export function trackException(error: unknown, properties?: Record<string, string>): void {
  const errObj = error instanceof Error ? error : new Error(String(error));
  if (telemetryClient) {
    telemetryClient.trackException({ exception: errObj, properties });
  }
}

export function trackMetric(name: string, value: number): void {
  if (telemetryClient) {
    telemetryClient.trackMetric({ name, value });
  }
}
