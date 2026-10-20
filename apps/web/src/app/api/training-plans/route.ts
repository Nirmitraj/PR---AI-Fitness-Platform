import { auth } from "@clerk/nextjs/server";
const BASE=(process.env.FASTAPI_INTERNAL_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");
async function proxy(path: string, method: "GET" | "POST", request?: Request) {
  const {userId,getToken}=await auth();
  if(!userId)return Response.json({error:"Authentication required"},{status:401});
  const token=await getToken();
  if(!token)return Response.json({error:"Session token unavailable"},{status:401});
  try {
    const body=method==="POST"&&request ? await request.text() : undefined;
    if(body && body.length>300000)return Response.json({error:"Plan exceeds request limit"},{status:413});
    const response=await fetch(`${BASE}${path}`,{method,headers:{Authorization:`Bearer ${token}`,...(body?{"Content-Type":"application/json"}:{})},body,cache:"no-store",signal:AbortSignal.timeout(30000)});
    const raw=await response.text();let data:unknown;
    try{data=JSON.parse(raw);}catch{return Response.json({error:"Unexpected planning API response"},{status:502});}
    return Response.json(data,{status:response.status,headers:{"Cache-Control":"private, no-store"}});
  }catch{return Response.json({error:"Planning service unavailable"},{status:502});}
}
export async function GET(){return proxy("/api/v1/training-plans","GET");}
export async function POST(request:Request){return proxy("/api/v1/training-plans","POST",request);}
