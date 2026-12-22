export const getClientSupabaseCredentials = () => ({isConfigured:true,url:typeof window==="undefined"?"":window.location.origin});
