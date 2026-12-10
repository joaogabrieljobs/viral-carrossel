import { rejectCrossSiteRequest } from '../_lib/cors.js';
import { handleCheckout } from '../_lib/billing-handlers.js';

export default async function handler(req, res) {
  if (rejectCrossSiteRequest(req, res)) return;
  return handleCheckout(req, res);
}
