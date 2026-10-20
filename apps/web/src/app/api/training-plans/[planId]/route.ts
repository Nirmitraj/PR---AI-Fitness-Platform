import { auth } from "@clerk/nextjs/server";
const BASE=(process.env.FASTAPI_INTERNAL_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");
async function proxy(path: string, method: "GET" | "POST" | "DELETE", request?: Request) {
  const {userId,getToken}=await auth();
  if(!userId)return Response.json({error:"Authentication required"},{status:401});
  const token=await getToken();
  if(!token)return Response.json({error:"Session token unavailable"},{status:401});
  try {
    const body=method==="POST"&&request ? await request.text() : undefined;
    if(body && body.length>300000)return Response.json({error:"Plan exceeds request limit"},{status:413});
    const response=await fetch(`${BASE}${path}`,{method,headers:{Authorization:`Bearer ${token}`,...(body?{"Content-Type":"application/json"}:{})},body,cache:"no-store",signal:AbortSignal.timeout(30000)});
    if(response.status===204)return new Response(null,{status:204});
    const raw=await response.text();let data:unknown;
    try{data=JSON.parse(raw);}catch{return Response.json({error:"Unexpected planning API response"},{status:502});}
    return Response.json(data,{status:response.status,headers:{"Cache-Control":"private, no-store"}});
  }catch{return Response.json({error:"Planning service unavailable"},{status:502});}
}
export async function GET(_request:Request,{params}:{params:Promise<{planId:string}>}){
 const {planId}=await params;
 if(!/^[0-9a-f-]{36}$/i.test(planId))return Response.json({error:"Invalid plan identifier"},{status:400});
 return proxy(`/api/v1/training-plans/${planId}`,"GET");
}

export async function DELETE(_request:Request,{params}:{params:Promise<{planId:string}>}){const {planId}=await params;if(!/^[0-9a-f-]{36}$/i.test(planId))return Response.json({error:"Invalid plan identifier"},{status:400});return proxy(`/api/v1/training-plans/${planId}`,"DELETE");}
