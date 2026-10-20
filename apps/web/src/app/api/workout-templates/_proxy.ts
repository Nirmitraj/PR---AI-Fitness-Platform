import { auth } from "@clerk/nextjs/server";
const BASE=(process.env.FASTAPI_INTERNAL_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");
export async function forward(path:string,method:"GET"|"POST"|"DELETE",request?:Request){
 const {userId,getToken}=await auth();if(!userId)return Response.json({error:"Authentication required"},{status:401});
 const token=await getToken();if(!token)return Response.json({error:"Session token unavailable"},{status:401});
 try{
  const body=method==="POST"&&request?await request.text():undefined;
  if(body&&body.length>100000)return Response.json({error:"Request too large"},{status:413});
  const result=await fetch(`${BASE}${path}`,{method,headers:{Authorization:`Bearer ${token}`,...(body?{"Content-Type":"application/json"}:{})},body,cache:"no-store",signal:AbortSignal.timeout(30000)});
  if(result.status===204)return new Response(null,{status:204});
  const raw=await result.text();let data:unknown;try{data=JSON.parse(raw)}catch{return Response.json({error:"Unexpected API response"},{status:502})}
  return Response.json(data,{status:result.status,headers:{"Cache-Control":"private, no-store"}});
 }catch{return Response.json({error:"Service unavailable"},{status:502})}
}
