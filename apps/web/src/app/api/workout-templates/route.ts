import {forward} from "./_proxy";
export async function GET(){return forward("/api/v1/workout-templates","GET")}
export async function POST(req:Request){return forward("/api/v1/workout-templates","POST",req)}
