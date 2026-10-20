import { auth } from "@clerk/nextjs/server";
const BASE = (process.env.FASTAPI_INTERNAL_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");
export async function POST(request: Request) {
  const {userId,getToken} = await auth();
  if(!userId) return Response.json({error:"Authentication required"},{status:401});
  const token = await getToken();
  if(!token) return Response.json({error:"Session token unavailable"},{status:401});
  let body: Record<string,unknown>;
  try {
    const candidate: unknown = await request.json();
    if(!candidate || Array.isArray(candidate) || typeof candidate!=="object") throw Error();
    body = candidate as Record<string,unknown>;
    if(typeof body.message!=="string" || !body.message.trim() || body.message.length>1500) throw Error();
    if(body.conversation_id!==undefined && body.conversation_id!==null && (typeof body.conversation_id!=="string" || !/^[0-9a-f-]{36}$/i.test(body.conversation_id))) throw Error();
  } catch {return Response.json({error:"Invalid chat request"},{status:400});}
  try {
    const res=await fetch(`${BASE}/api/v1/perry/chat`,{method:"POST",headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store",signal:AbortSignal.timeout(115000)});
    return Response.json(await res.json(),{status:res.status,headers:{"Cache-Control":"private, no-store"}});
  } catch {return Response.json({error:"Perry intelligence unavailable"},{status:502});}
}
