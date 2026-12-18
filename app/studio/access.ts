import type {Data} from './model';

export const roles=['Owner','Manager','Editor','Viewer'] as const;
export type Role=typeof roles[number];
export type Member={id:string;name:string;role:Exclude<Role,'Owner'>};
export const descriptions:Record<Role,string>={
 Owner:'Manage membership, plans and all workspace settings.',
 Manager:'Edit business settings, campaigns and customer records.',
 Editor:'Edit campaigns, inbox, contacts and follow-ups.',
 Viewer:'Read workspace data and download reports. No edits.'
};
export const plans={
 Free:{price:0,active:3,contacts:100,queue:10,seats:2},
 Studio:{price:999,active:15,contacts:500,queue:100,seats:5},
 Agency:{price:2999,active:60,contacts:2000,queue:500,seats:15}
};
export type Plan=keyof typeof plans;
export type Control={plan:Plan;members:Member[]};
export const metrics={active:'Active automations',contacts:'Contacts',queue:'Scheduled follow-ups',seats:'Team seats'};
export const keys=Object.keys(metrics) as (keyof typeof metrics)[];
export function control(data:Data):Control{return data.control||{plan:'Free',members:[]}}
export function usage(data:Data){
 return {active:data.rules.filter(r=>r.status==='Active').length,contacts:data.people.length,
 queue:(data.jobs||[]).filter(j=>j.status==='Scheduled').length,seats:1+control(data).members.length};
}
export function validControl(value?:Control){
 if(value===undefined)return true;
 return !!value&&typeof value.plan==='string'&&Object.hasOwn(plans,value.plan)&&Array.isArray(value.members)&&
 value.members.length<=plans[value.plan].seats&&value.members.every(m=>m&&typeof m.name==='string'&&m.name.trim()&&m.name.length<=80&&typeof m.id==='string'&&
 /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(m.id)&&['Manager','Editor','Viewer'].includes(m.role))&&
 new Set(value.members.map(m=>m.id)).size===value.members.length;
}
export function roleFor(data:Data,owner:string,user:string):Role|undefined{
 return owner===user?'Owner':control(data).members.find(m=>m.id===user)?.role;
}
export function quotaError(data:Data,plan:Plan,previous?:Data){
 const counts=usage(data),limits=plans[plan],before=previous?usage(previous):null;
 return keys.filter(k=>counts[k]>limits[k]&&(!before||counts[k]>before[k]))
 .map(k=>metrics[k]+' · '+counts[k]+' requested, '+limits[k]+' available on '+plan+'.').join(' ');
}
export function permissionError(old:Data,next:Data,role?:Role){
 if(!role||role==='Viewer')return 'Read-only access. Ask the workspace owner for editing permission.';
 if(!validControl(next.control))return 'Invalid team or plan settings.';
 if(role!=='Owner'&&JSON.stringify(control(old))!==JSON.stringify(control(next)))return 'Only the owner can change plans or members.';
 if(role==='Editor'&&JSON.stringify(old.profile)!==JSON.stringify(next.profile))return 'Only owners and managers can edit the business profile.';
 const plan=control(next).plan;
 return quotaError(next,plan,plan===control(old).plan?old:undefined);
}
