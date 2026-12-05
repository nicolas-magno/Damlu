import VapiModule from '@vapi-ai/web';

const Vapi = VapiModule.default ?? VapiModule;

export default class DamluVapi extends Vapi {
  constructor(apiToken, apiBaseUrl, dailyCallConfig, dailyCallObject) {
    super(apiToken, apiBaseUrl, { ...dailyCallConfig, avoidEval: true }, dailyCallObject);
  }
}
