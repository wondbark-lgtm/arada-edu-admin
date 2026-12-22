/**
 * 🌐 School Dashboard - Global Configuration
 * 
 * In development, defaults to local Push Gateway (http://localhost:5000/api/send-push).
 * In production, set VITE_PUSH_GATEWAY_URL in .env to your cloud backend URL.
 */
export const PUSH_GATEWAY_URL = 
  import.meta.env.VITE_PUSH_GATEWAY_URL || 'http://localhost:5000/api/send-push';

export const config = {
  pushGatewayUrl: PUSH_GATEWAY_URL,
};

export default config;
