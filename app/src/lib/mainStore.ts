const env = import.meta.env;
export const mainStore = env?.VITE_DEPLOYMENT_CONTEXT === 'production' &&
  env.VITE_SUPABASE_URL === 'https://zsbsvlizuisbjnbtyezq.supabase.co';
// A Vercel preview built against the live database: real data, no order saving, no staff writes.
export const livePreview = env?.VITE_DEPLOYMENT_CONTEXT === 'preview' &&
  env.VITE_SUPABASE_URL === 'https://zsbsvlizuisbjnbtyezq.supabase.co';
export const automaticCheckout = mainStore && env.VITE_APP_ENV === 'production' && env.VITE_AUTOMATIC_WHATSAPP === 'true';
