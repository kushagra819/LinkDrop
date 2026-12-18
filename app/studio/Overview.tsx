import {useState} from 'react';
import {ArrowUpRight,MousePointer2,Send,Workflow,Users,Activity} from 'lucide-react';
import {type Data,type Rule} from './model';

export function stamp(time:number){return new Date(time).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}
export function ActivityList({data,person}:{data:Data;person?:string}){
 const items=data.runs.filter(r=>!person||r.person===person).slice(0,person?10:5);
 return <>{!items.length&&<p>No simulations recorded yet.</p>}{items.map((r,i)=>{
 const p=data.people.find(p=>p.id===r.person);
 return <div className="event" key={i}><span className={'avatar tone'+(i%4)}>{p?p.name.slice(0,1).toUpperCase():<Activity/>}</span>
 <div><b>{p?'@'+p.handle:'Unmatched'} · {r.clicked?'Clicked':r.outcome}</b><p>{data.rules.find(a=>a.id===r.rule)?.name||'Removed rule'}</p></div>
 <time>{stamp(r.time)}</time></div>})}</>
}
export default function Overview({data,open,go}:{data:Data;open:(r:Rule)=>void;go:(page:string)=>void}){
 const [days,range]=useState(14);
 const [metric,show]=useState('Messages');
 const [now]=useState(()=>Date.now());
 const dates=Array.from({length:days},(_,i)=>{const d=new Date(now);d.setDate(d.getDate()-days+1+i);d.setHours(0,0,0,0);return d});
 const runs=data.runs.filter(r=>r.time>=dates[0].getTime());
 const sent=runs.filter(r=>r.outcome==='Sent');
 const clicked=sent.filter(r=>r.clicked);
 const totals=[{title:'Active rules',icon:Workflow,value:data.rules.filter(r=>r.status==='Active').length,sub:data.rules.length+' total automations'},
 {title:'Messages',icon:Send,value:sent.length,sub:runs.length+' tests in '+days+' days'},
 {title:'Link clicks',icon:MousePointer2,value:clicked.length,sub:(sent.length?(clicked.length*100/sent.length).toFixed(1):0)+'% of messages'},
 {title:'Contacts',icon:Users,value:data.people.length,sub:data.people.filter(p=>p.stage==='Qualified').length+' qualified leads'}];
 const values=dates.map(d=>(metric==='Messages'?sent:clicked).filter(r=>new Date(r.time).toDateString()===d.toDateString()).length);
 const max=Math.max(4,Math.ceil(Math.max(...values)/4)*4);
 const points=values.map((v,i)=>[i*540/(days-1)+32,186-v/max*168]);
 const path=points.map(([x,y],i)=>{
  if(!i)return 'M'+x+' '+y;
  const [a,b]=points[i-1],mid=(x+a)/2;
  return ['C',mid,b,mid,y,x,y].join(' ');
 }).join(' ');
 const ranking=data.rules.map(rule=>({rule,n:sent.filter(r=>r.rule===rule.id).length})).sort((a,b)=>b.n-a.n).slice(0,4);
 return <>
 <div className="stats">{totals.map(({icon:Icon,title,value,sub})=><article key={title}><div><span className="metricIcon"><Icon/></span>{title}</div><strong>{value}</strong><p>{sub}</p></article>)}</div>
 <div className="columns">
 <article><header><h2>Campaign activity</h2><select aria-label="Period" value={days} onChange={e=>range(+e.target.value)}>{[7,14,30].map(n=><option key={n} value={n}>Last {n} days</option>)}</select></header>
 <div className="tabs">{['Messages','Clicks'].map(m=><button key={m} aria-pressed={metric===m} onClick={()=>show(m)}>{m}</button>)}</div>
 <svg className="chart" viewBox="0 0 600 220" role="img" aria-label={metric+' by day '+values.join(', ')}>
 <defs><linearGradient id="area" x1="0" x2="0" y1="0" y2="1"><stop stopColor="currentColor" stopOpacity=".22"/><stop offset="100%" stopColor="currentColor" stopOpacity=".01"/></linearGradient></defs>
 {[0,1,2,3,4].map(i=><g key={i}><text y={190-42*i} x="0">{max*i/4}</text><path d={'M32 '+(186-42*i)+'h540'} stroke="currentColor" strokeOpacity=".15" strokeDasharray="4 4"/></g>)}
 <path d={path+' L572 186 L32 186 Z'} fill="url(#area)"/><path d={path} fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round"/>
 {points.map(([x,y],i)=><g key={i}><circle cx={x} cy={y} r={i===points.length-1?5:2.5} stroke="currentColor" strokeWidth="2" fill="var(--paper)"><title>{dates[i].toDateString()} · {values[i]}</title></circle>
 {i%Math.ceil(days/6)===0&&<text x={x} y="211" textAnchor="middle">{dates[i].toLocaleDateString('en-GB',{day:'numeric',month:'short'})}</text>}</g>)}
 </svg></article>
 <article><header><h2>Top automations</h2><button aria-label="All automations" onClick={()=>go('Automations')}><ArrowUpRight/></button></header>
 <p>Simulated messages in {days} days</p>
 {ranking.length===0&&<p>Create a rule to start tracking tests.</p>}
 {ranking.map(({rule,n})=><button key={rule.id} className="rank" onClick={()=>open(rule)}><span>{rule.name}</span><b>{n}</b><i><em style={{width:(100*n/(ranking[0].n||1))+'%'}}/></i></button>)}</article>
 </div>
 <article><header><h2>Recent activity</h2><button onClick={()=>go('Contacts')}>Open CRM <ArrowUpRight/></button></header><ActivityList data={data}/></article>
 </>
}
