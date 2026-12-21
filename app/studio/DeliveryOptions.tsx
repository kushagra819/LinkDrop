import type {Rule} from './model';

function localDate(at?:number){
 if(!at)return '';
 const date=new Date(at);
 return new Date(at-date.getTimezoneOffset()*60000).toISOString().slice(0,16);
}
export function DeliveryOptions({rule,set}:{rule:Rule;set:(r:Rule)=>void}){
 const patch=(change:Partial<Rule>)=>set({...rule,...change});
 return <>
 {rule.mode!=='Exact'&&<label className="check"><input type="checkbox" checked={!!rule.broad} onChange={e=>patch({broad:e.target.checked})}/>
 Allow {rule.mode==='Any'?'any nonempty comment':'keywords anywhere in the comment'} on the selected upload. Exclusions still apply.</label>}
 <details className="deliveryOptions">
 <summary>Timing, repeat replies and variations</summary>
 <p>Use local time. Leave both dates blank to run continuously. Ending a campaign also stops its pending automated steps.</p>
 <div className="pair">{(['starts','ends'] as const).map(k=><label key={k}>{k==='starts'?'Start':'End'}
 <input type="datetime-local" value={localDate(rule[k])} onChange={e=>patch({[k]:e.target.value?new Date(e.target.value).getTime():undefined})}/></label>)}</div>
 <label>Reply frequency per person, per upload
 <select value={rule.cooldown===undefined?'once':'repeat'} onChange={e=>patch({cooldown:e.target.value==='once'?undefined:1440})}>
 <option value="once">Once while enabled</option><option value="repeat">Allow another matching comment after a delay</option></select></label>
 {rule.cooldown!==undefined&&<label>Cooldown in minutes<input type="number" required min={1} max={43200} value={rule.cooldown||''} onChange={e=>patch({cooldown:Number(e.target.value)})}/></label>}
 <label>Additional public replies<textarea rows={3} placeholder="One alternative per line" value={rule.variants?.join('\n')||''} onChange={e=>patch({variants:e.target.value?e.target.value.split('\n'):undefined})}/></label>
 <small>Add up to four alternatives. Each match uses one randomly selected version, including your primary reply.</small>
 </details>
 </>
}
