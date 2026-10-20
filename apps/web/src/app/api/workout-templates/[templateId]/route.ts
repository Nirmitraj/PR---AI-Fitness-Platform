import {forward} from "../_proxy";
type Context={params:Promise<{templateId:string}>};
export async function GET(_req:Request,{params}:Context){const {templateId}=await params;if(!/^[a-f0-9-]{36}$/i.test(templateId))return Response.json({error:"Invalid ID"},{status:400});return forward(`/api/v1/workout-templates/${templateId}`,"GET")}
export async function DELETE(_req:Request,{params}:Context){const {templateId}=await params;if(!/^[a-f0-9-]{36}$/i.test(templateId))return Response.json({error:"Invalid ID"},{status:400});return forward(`/api/v1/workout-templates/${templateId}`,"DELETE")}
