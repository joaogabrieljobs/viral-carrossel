import { rejectCrossSiteRequest } from '../_lib/cors.js';
import { handleConfirm } from '../_lib/billing-handlers.js';

export default async function handler(req, res) {
  if (rejectCrossSiteRequest(req, res)) return;
  return handleConfirm(req, res);
}
