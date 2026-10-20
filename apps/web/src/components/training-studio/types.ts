export type PlannedExercise={catalog_id:string;sets:number;reps_min:number;reps_max:number;rest_seconds:number;notes?:string|null};
export type PlannedWorkout={week_number:number;day_number:number;title:string;scheduled_date?:string|null;exercises:PlannedExercise[]};
export type PlanDraft={name:string;goal:string;duration_weeks:number;days_per_week:number;experience:"beginner"|"intermediate"|"advanced";session_minutes:number;equipment:string[];workouts:PlannedWorkout[]};
export type PlanSummary={id:string;name:string;goal:string;duration_weeks:number;days_per_week:number;status:string};
export type PlanDetail=PlanSummary & {preferences?:Record<string,unknown>;workouts:(PlannedWorkout & {id?:string;status?:string})[]};
export type PlannerSettings={goal:string;duration_weeks:number;days_per_week:number;experience:"beginner"|"intermediate"|"advanced";session_minutes:number;equipment:string};
export const DEFAULT_SETTINGS:PlannerSettings={goal:"",duration_weeks:4,days_per_week:3,experience:"intermediate",session_minutes:60,equipment:"barbell, dumbbell, machine, body only"};
export function getError(data:unknown,fallback:string){if(data&&typeof data==="object"){const d=data as {error?:unknown;detail?:unknown};if(typeof d.error==="string")return d.error;if(typeof d.detail==="string")return d.detail;}return fallback;}
