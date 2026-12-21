'use client';
import Link from 'next/link';
import {useState} from 'react';
import {ArrowRight,ArrowUpRight,CheckCheck,Workflow,MessagesSquare,ChartNoAxesCombined,Play,AtSign} from 'lucide-react';
import {LinkDropLogo} from './_components/LinkDropLogo';
import {ThemeToggle} from './_components/ThemeToggle';
import './home.css';

const examples=[
 {label:'Send a guide',word:'GUIDE',text:'Could I get the ',reply:'Of course! Here’s my three-day guide to the Dolomites.',action:'Get the itinerary'},
 {label:'Book a trip',word:'BOOK',text:'I’d love to ',reply:'Let’s plan your trip. Pick a date for a quick call.',action:'View available times'},
 {label:'Share pricing',word:'PRICE',text:'Can you send the ',reply:'Here are the rates for our guided hikes, including group discounts.',action:'View prices'}
];
export default function Home(){
 const [index,choose]=useState(0);
 const item=examples[index];
 return <div className="site">
 <header><LinkDropLogo/><nav><a href="#examples">Examples</a><a href="#features">Features</a></nav>
 <div><ThemeToggle/><Link href="/login">Sign in</Link><Link className="darkCta" href="/register">Get started <ArrowUpRight/></Link></div></header>
 <main>
 <section className="intro">
 <div className="pitch">
 <div className="kicker"><AtSign/> Instagram automation</div>
 <h1>One comment.<br/><span>One less DM<br/>to type.</span></h1>
 <p>Send a link when someone comments on your post or reel. Keep their details and comments together.</p>
 <Link className="siteCta" href="/register">Create your workspace <ArrowRight/></Link>
 <small>Connect an Instagram Business or Creator account.</small>
 </div>
 <div className="showcase" id="examples">
 <div className="scene">
 <div className="post">
 <div><Play size={14} fill="white"/> northbound.co</div>
 <span>Three days in the</span><strong>Dolomites</strong>
 <svg viewBox="0 0 320 440" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
 <defs>
 <linearGradient id="sky" x2="0" y2="1"><stop stopColor="#5051ad"/><stop offset=".36" stopColor="#cb9ace"/><stop offset=".58" stopColor="#ffd1a3"/><stop offset="1" stopColor="#f47c68"/></linearGradient>
 <linearGradient id="lake" x2="0" y2="1"><stop stopColor="#ffcaa6"/><stop offset=".4" stopColor="#a280bb"/><stop offset="1" stopColor="#372969"/></linearGradient>
 <filter id="grain"><feTurbulence baseFrequency=".67" numOctaves="3" stitchTiles="stitch"/></filter>
 </defs>
 <path fill="url(#sky)" d="M0 0H320V440H0z"/>
 <circle cx="208" cy="206" r="47" fill="#fff0c3"/>
 <path fill="#dc808e" d="M0 226L63 169 90 204 113 187 169 231 203 217 239 238 320 161V330H0Z"/>
 <path fill="#a25786" d="M0 268L42 223 57 218 92 161 103 155 108 122 117 120 123 148 134 141 157 202 172 207 203 251 247 225 282 176 320 212V330H0Z"/>
 <path fill="#ffb49d" d="M117 120L113 161 125 182 121 197 157 238 133 187 137 169 157 202 134 141 123 148ZM103 155L90 188 92 203 75 218 92 161ZM282 176L272 222 311 246Z"/>
 <path fill="#674584" d="M0 182L24 200 42 244 70 233 135 283 190 262 207 270 254 244 286 213 320 208V332H0Z"/>
 <path fill="#403470" d="M0 209L55 268 101 275 170 311 218 286 271 274 320 229V333H0Z"/>
 <path fill="url(#lake)" d="M0 311H320V440H0Z"/>
 <path fill="#ffd6ac" opacity=".75" d="M136 315H248L175 319 224 322 124 325 204 327 184 331 233 333 147 338 192 333 95 327 161 322Z"/>
 {[0,1].map(k=><g key={k} transform={k?'translate(320 12) scale(-1 1)':''}>
 <path fill="#221f50" d="M0 272L64 304 135 317 33 330 90 354 0 386Z"/>
 {Array.from({length:28},(_,i)=><path key={i} transform={'translate('+i*4+' '+(304+i*.52)+') scale('+(.28+(28-i)*.032*(1+Math.sin(i*41)*.48))+')'} fill="#221f50" d="M0 -61L-9 -29H-5L-13 -12H-7L-16 1H16L7 -12H13L5 -29H9Z"/>)}
 <path fill="#141639" d="M0 334L86 378 116 384 196 440H0Z"/>
 </g>)}
 <path filter="url(#grain)" opacity=".14" d="M0 0H320V440H0Z"/>
 </svg>
 </div>
 <div className="float incomingCard"><i>MR</i><div><small>Maya commented</small>{item.text}<b>{item.word}</b>?</div></div>
 <div className="float replyCard" aria-live="polite"><small><CheckCheck/> Automated reply</small><p>{item.reply}</p><div>{item.action}<ArrowUpRight/></div></div>
 </div>
 <div className="examples">{examples.map((x,i)=><button key={x.word} aria-pressed={i===index} onClick={()=>choose(i)}>{x.label}</button>)}</div>
 </div>
 </section>
 <section id="features">{[[Workflow,'Choose a keyword','Pick a post or reel and the exact words that trigger a DM.'],[MessagesSquare,'Keep the context','See replies, contact details, and private notes together.'],[ChartNoAxesCombined,'See what works','Track matching comments, contacts and accepted DMs.']].map(([Icon,title,body])=>{
 const Mark=Icon as typeof Workflow;
 return <div key={String(title)}><Mark/><h2>{String(title)}</h2><p>{String(body)}</p></div>
 })}</section>
 </main>
 <footer><span>LinkDrop</span><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/data-deletion">Delete data</Link></footer>
 </div>
}
