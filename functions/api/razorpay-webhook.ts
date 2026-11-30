import { handleRazorpayWebhook } from '../../server/handlers.js';
import type { CfEnv } from '../_env.js';

export const onRequestPost: PagesFunction<CfEnv> = ({ request, env }) => handleRazorpayWebhook(request, env);
