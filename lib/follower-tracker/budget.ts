import "server-only";
// Conservative daily ceilings include failed/uncertain/cached upstream calls.
// Never refund a hold when the upstream billing outcome is unknown.
export async function claimTrackerBudget(credits: number, fetchImpl: typeof fetch = fetch) {
  const url=process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token=process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  const limit=Number(process.env.TRACKER_PROVIDER_DAILY_CREDIT_CAP ?? "500");
  if(!url||!token||!Number.isSafeInteger(limit)||limit<1)return false;
  const now=new Date(),day=now.toISOString().slice(0,10);
  const ttl=Math.max(1,Math.ceil((Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()+1)-now.getTime())/1000));
  const script='local n=tonumber(redis.call("get",KEYS[1]) or "0"); if n+tonumber(ARGV[1])>tonumber(ARGV[2]) then return 0 end; redis.call("incrby",KEYS[1],ARGV[1]); redis.call("expire",KEYS[1],ARGV[3]); return 1';
  try{
    const response=await fetchImpl(url,{
      method:"POST",headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},
      body:JSON.stringify(["EVAL",script,1,`follower-tracker:provider-budget:${day}`,credits,limit,ttl]),
      cache:"no-store",signal:AbortSignal.timeout(5000),
    });
    return response.ok && (await response.json()).result===1;
  }catch{return false;}
}
