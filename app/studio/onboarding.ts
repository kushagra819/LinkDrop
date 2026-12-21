import {commentReady,type Rule} from './model';

export type ConnectionGuide={
 state:'unavailable'|'unknown'|'disconnected'|'expired'|'paused'|'connected';
 username?:string;
 enabled:boolean;
 live:number;
 scheduled?:number;
};
export function nextStep(info:ConnectionGuide,rules:Rule[],messaging=false){
 const rule=rules.find(r=>commentReady(r,messaging));
 const linked=info.state==='connected'||info.state==='paused';
 const live=info.state==='connected'&&info.enabled&&info.live>0&&!!rule;
 const done=[true,linked,!!rule,live];
 const base='/dashboard/instagram';
 const action=(label:string,description:string,href:string|null=base)=>({label,description,href,done});
 switch(info.state){
  case 'unavailable':return rule?action('View saved replies','Your reply is saved. Instagram access isn’t enabled for this workspace yet.','/dashboard?view=automations'):action('Prepare a reply','Instagram access isn’t enabled for this workspace yet. You can prepare a rule now.',null);
  case 'unknown':return action('Check connection','We couldn’t check Instagram. Your saved settings are unchanged.');
  case 'expired':return action('Reconnect Instagram','Authorization expired. Reconnect and choose which uploads to enable again.');
  case 'paused':return action('Review paused replies','Delivery is paused. Review your queue before resuming.');
  case 'disconnected':return action('Connect Instagram',(rule?'Your reply is saved. ':'')+'Choose one Business or Creator profile and approve access through Meta.');
 }
 if(live)return action('Manage replies','Replies enabled on '+info.live+(info.live===1?' upload.':' uploads.')+' Try a matching comment from another account.');
 if(info.scheduled&&rule&&info.enabled)return action('Review schedule','Your automation is linked. Replies will begin at the scheduled start time.');
 if(!rule)return action('Write your first reply','Choose a comment trigger and write the private message your customer will receive.',null);
 if(!info.enabled)return action('Review connection','Your rule is saved. Sending is disabled for this workspace.');
 return action('Choose a post or reel','Review “'+rule.name+'” and confirm where it should run.',base+'?rule='+encodeURIComponent(rule.id)+'#activate');
}
export function accessAdvice(checks:string[]){
 const names=[['instagram_basic','profile'],['instagram_manage_comments','comments'],['instagram_manage_messages','messages']];
 const missing=names.filter(([key])=>checks[0]?.includes(key+' declined')).map(([,label])=>label);
 if(missing.length)return 'Reconnect and allow access to '+missing.join(', ')+'.';
 if(checks[2]==='Not matched')return 'Select the Instagram profile you manage when reconnecting.';
 if(checks[3]==='Not confirmed')return 'Event subscription could not be confirmed. Try restoring event access.';
 if(checks[1]!=='Available')return 'Inbox access could not be confirmed. Check message access for connected tools in Instagram.';
 if(checks[2]!=='Matched'||checks[3]!=='Matched'||!names.every(([key])=>checks[0]?.includes(key+' granted')))return 'Some permissions are unconfirmed. Review the details below before activating.';
 return 'Profile, permission and inbox checks passed. Test a comment to confirm delivery.';
}
