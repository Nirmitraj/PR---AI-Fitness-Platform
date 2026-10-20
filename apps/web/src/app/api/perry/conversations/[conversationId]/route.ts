import { auth } from "@clerk/nextjs/server";
const BASE = (process.env.FASTAPI_INTERNAL_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Context = {params: Promise<{conversationId: string}>};
async function forward(method: "GET" | "DELETE", context: Context) {
  const { conversationId } = await context.params;
  if (!UUID.test(conversationId)) return Response.json({error:"Invalid conversation ID"}, {status:400});
  const {userId,getToken} = await auth();
  if(!userId) return Response.json({error:"Authentication required"}, {status:401});
  const token = await getToken();
  if(!token) return Response.json({error:"Session unavailable"}, {status:401});
  try {
    const res = await fetch(`${BASE}/api/v1/perry/conversations/${conversationId}`, {method, headers:{Authorization:`Bearer ${token}`}, cache:"no-store",signal:AbortSignal.timeout(15000)});
    if(res.status===204) return new Response(null,{status:204});
    return Response.json(await res.json(), {status:res.status,headers:{"Cache-Control":"private, no-store"}});
  } catch {return Response.json({error:"Conversation service unavailable"},{status:502});}
}
export async function GET(_request: Request, context: Context) {return forward("GET",context);}
export async function DELETE(_request: Request, context: Context) {return forward("DELETE",context);}
