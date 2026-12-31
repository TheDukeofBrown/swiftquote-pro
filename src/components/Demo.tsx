import {useState,useRef} from "react";

export type Line = { title:string; qty:number; price:number; kind?:string };
export type DemoModel = {
 company:string; trade:string; job:string; logo:string; colour:string;
 items:Line[]; vat:boolean; acceptance:boolean; invoice:boolean; review:boolean;
 mode?:string; deposit?:number;
};
function pack(id:string,trade:string,company:string,job:string,rows:[string,number,number][]){
 return {id,trade,company,job,items:rows.map(([title,qty,price])=>({title,qty,price}))};
}
export const examples=[
 pack("roofer","Roofing","Beacon Roofing","Chimney and ridge repair",[["Replacement slates",14,14],["Re-bed ridge · metre",8,40],["Lead flashing · metre",2,75],["Scaffold access",1,520]]),
 pack("plumber","Plumbing","Brook Plumbing","Replace two radiators",[["Panel radiator",2,145],["Valve set",2,34],["Labour · hour",5,55],["Drain and refill",1,85]]),
 pack("electrician","Electrical","Cove Electrical","Kitchen second fix",[["Double socket",6,36],["Downlight",8,42],["Testing",1,95]]),
 pack("plasterer","Plastering","Vale Plastering","Skim the front room",[["Wall skim · m²",38,16],["Ceiling · m²",16,20],["Prep and protection",1,75]]),
 pack("builder","Building","Hill Building Co","Rebuild the garden wall",[["Bricks · hundred",6,108],["Labour · day",3,250],["Skip",1,240]]),
 pack("painter","Decorating","Orchard Decorating","Hall, stairs and landing",[["Preparation · hour",5,35],["Emulsion · 5 litres",3,48],["Decoration · day",2,195]])
];
const gbp=(p:number)=>(p/100).toLocaleString("en-GB",{style:"currency",currency:"GBP"});
const cost=(i:Line)=>Math.round(i.qty*Math.round(i.price*100));
export function sums(items:Line[],vat:boolean,percent:number){
 const net=items.reduce((a,i)=>a+cost(i),0);
 const tax=vat?Math.round(net/5):0,total=net+tax;
 return {net,tax,total,deposit:Math.round(total*percent/100)};
}
const styles=`
.qpd{container-type:inline-size;scroll-margin-top:65px;background:#eeede4;color:#181817;font:14px/1.45 "DM Sans",system-ui,sans-serif;overflow-wrap:anywhere;border:1px solid #d3d2c9;border-radius:6px;font-variant-numeric:tabular-nums}
.qpd *{box-sizing:border-box;min-width:0}
.qpd :is(h2,h3,p){margin:0;color:inherit;letter-spacing:normal}
.qpd :is(h2,h3){line-height:1.4;font-size:16px;font-weight:600}
.qpd small,.qpd label{font-size:12px;color:#51514e;display:block}
.qpd :is(input,select,button,textarea){display:block;font:inherit;font-size:14px;color:#191918;min-height:38px;padding:8px 11px;border-radius:4px;border:1px solid #b9b8b1;background:#efeee7;width:100%;margin:5px 0 0;max-width:100%}
.qpd button{width:auto;margin:0;cursor:pointer;font-size:13px;font-weight:550;display:inline-flex;align-items:center;justify-content:center;gap:7px;box-shadow:0 1px 2px #18181809}
.qpd button:hover:enabled{border-color:#302f28;filter:brightness(.97)}
.qpd button:disabled{opacity:.48;cursor:default}
.qpd :focus-visible{outline:2px solid #3567a0;outline-offset:1px}
.qpd button.gold{background:#ffcf00;border-color:#f3c400;color:#161610}
.qpd button.flat{background:transparent;border-color:transparent;box-shadow:none;padding:5px;min-height:32px}
.qpd .row{display:flex;align-items:center;flex-wrap:wrap;gap:8px;justify-content:space-between}
.qpd .top{background:white;padding:10px 16px;border-bottom:1px solid #d2d1c8}
.qpd .stack{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;width:min(100%,784px);padding:24px;margin:auto}
.qpd .panel{background:white;border:1px solid #d1d0c8;border-radius:5px;padding:22px;box-shadow:0 1px 3px #16161608;display:grid;gap:14px;grid-template-columns:minmax(0,1fr)}
.qpd .pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.qpd .line{display:grid;grid-template-columns:2.2fr 1.1fr .75fr 1fr 1fr 32px;align-items:end;gap:9px;background:#f5f4f0;border:1px solid #d2d1cb;border-radius:6px;padding:13px}
.qpd .line output{display:block;background:#eae9e1;padding:9px 6px;border-radius:3px;min-height:38px;font-weight:600;color:#161616;font-size:13px;margin-top:5px}
.qpd .rule{border-top:1px solid #deded7;padding-top:13px}
.qpd .pill{background:#eeede7;border:1px solid #cfcec6;border-radius:18px;padding:3px 10px;font-size:12px;font-weight:500}
.qpd .choice{display:flex;align-items:flex-start;gap:9px;padding:13px;border:1px solid #d7d6ce;border-radius:4px;cursor:pointer;font-size:14px;color:#171717}
.qpd .choice:has(:checked){border-color:#ffca00;background:#fffdf2}
.qpd input[type=radio]{width:15px;height:15px;min-height:0;flex:none;accent-color:#ffca00;margin:3px 0 0;padding:0}
.qpd .foot{display:flex;justify-content:center;flex-wrap:wrap;gap:5px}
.qpd .foot button[aria-pressed=true]{background:white;border-color:#bcbab0}
.qpd svg{width:16px;height:16px;flex:none;stroke:currentColor;stroke-width:1.7;fill:none;stroke-linecap:round;stroke-linejoin:round}
@container (max-width:720px){.qpd .line{grid-template-columns:1fr 1.3fr 1.45fr 32px}.qpd .line label:first-child{grid-column:1/3}.qpd .line label:nth-child(2){grid-column:3/5}.qpd .stack{padding:14px}.qpd .panel{padding:16px}}
@container (max-width:490px){.qpd .pair{grid-template-columns:1fr}.qpd .stack{padding:9px;gap:10px}.qpd .panel{padding:12px;gap:12px}.qpd .line{gap:6px;padding:9px}.qpd :is(input,select,textarea){font-size:16px;padding:7px 5px}.qpd .top{padding:10px}.qpd button{padding:8px}.qpd .line label:first-child{grid-column:1/-1}.qpd .line label:nth-child(2){grid-column:1/4}.qpd .line button{grid-row:2;grid-column:4}.qpd .line label:nth-child(5){grid-column:3/5}}
`;
const paths={
 library:"M3 4v16M7 4v16M11 4v16M15 4l6 16",
 save:"M4 3h13l4 4v14H3V3z M8 3v6h8V3 M7 21v-8h10v8",
 send:"M2 10 22 2l-8 20-3-9z M11 13 22 2",
 trash:"M3 6h18M10 3h4M6 6l1 15h10l1-15M10 10v7M14 10v7",
 back:"M20 12H4m7-7-7 7 7 7",
 plus:"M12 4v16M4 12h16",
 edit:"M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4"
};
function Icon({name}:{name:keyof typeof paths}){
 return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={paths[name]}/></svg>
}
const schedules=[
 ["Invoice on completion","No money up front"],
 ["Booking payment","Secure the job + cover materials"],
 ["Staged payments","Split across milestones"],
 ["Invoice on account","Net 7 / 14 / 30 day terms"]
] as const;
const kind=(l:Line)=>l.kind||(/delivery/i.test(l.title)?"Other":/labour|testing|prep|drain|service/i.test(l.title)?"Labour":"Materials");
const blank:Line={title:"",qty:1,price:0,kind:"Materials"};
export function Demo({model}:{model:DemoModel}){
 const [generation,restart]=useState(0);
 return <Practice key={generation} model={model} reset={()=>restart(v=>v+1)}/>
}
function Practice({model:m,reset}:{model:DemoModel;reset:()=>void}){
 const [items,setItems]=useState(m.items);
 const [library,store]=useState(m.items);
 const [query,search]=useState("");
 const [index,edit]=useState(-1);
 const [entry,change]=useState(blank);
 const [notes,note]=useState("");
 const [expanded,expand]=useState(false);
 const [person,setPerson]=useState(["Alex Taylor","alex@example.com","07700 900123","Torquay, Devon"]);
 const [plan,choose]=useState(m.deposit?1:0);
 const [rate,setRate]=useState(m.deposit||20);
 const [days,terms]=useState(30);
 const [stage,setStage]=useState(0);
 const [date,setDate]=useState("");
 const top=useRef<HTMLElement>(null);
 const [midPaid,recordMid]=useState(false);
 const [paid,pay]=useState(false);
 const [review,show]=useState(false);
 const [tab,setTab]=useState("Quote");
 const [saved,save]=useState(false);
 const percent=plan===1?rate:plan===2?30:0;
 const {net,tax,total,deposit}=sums(items,m.vat,percent);
 const middle=plan===2?Math.round(total*.4):0;
 const schedule=["Payment due on completion. Invoice will be sent on the day work finishes.",
 gbp(deposit)+" on booking · "+gbp(total-deposit)+" on completion",
 gbp(deposit)+" on booking · "+gbp(middle)+" halfway · "+gbp(total-deposit-middle)+" on completion",
 "Payment due within "+days+" days of invoice."][plan];
 const valid=total>0&&items.length>0&&items.every(i=>i.title.trim()&&i.qty>0&&i.price>=0)&&!!person[0]?.trim()&&/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(person[1]||"");
 const open=(screen:string)=>{setTab(screen);save(false);top.current?.scrollIntoView({block:"start"})};
 const move=(next:number,screen:string)=>{setStage(next);open(screen)};
 const update=(idx:number,change:Partial<Line>)=>setItems(items.map((v,i)=>i===idx?{...v,...change}:v));
 const balance=stage===5?0:total-(paid?deposit:0)-(midPaid?middle:0);
 const ref=m.company.replace(/^the /i,"").replace(/[^a-z]/gi,"").slice(0,3).toUpperCase()+"-0001";
 const editor=tab==="Quote"&&stage===0;
 const list=tab==="Price list";
 const draft=tab==="Draft";
 const launch=()=>move(1,"Customer");
 const types=(item:Line,apply:(k:string)=>void)=><label>Type<select value={kind(item)} onChange={e=>apply(e.target.value)}>{["Materials","Labour","Other"].map(x=><option key={x}>{x}</option>)}</select></label>;
 const addPrice=<button onClick={()=>{search("");edit(-1);open("Price list")}}><Icon name="library"/>Price Library</button>;
 const preview=<button className="gold" disabled={!valid} onClick={launch}><Icon name="send"/>Preview as customer →</button>;
 const summary=<div className="rule" aria-live="polite">
 <div className="row"><small>Subtotal</small>{gbp(net)}</div>
 {m.vat&&<div className="row"><small>VAT 20%</small>{gbp(tax)}</div>}
 <div className="row" style={{fontSize:18,marginTop:10}}><b>Total</b><b>{gbp(total)}</b></div>
 {!editor&&<small style={{marginTop:10}}>{stage>=4?"Balance due "+gbp(balance):schedule}</small>}</div>;
 const details=<div className="panel"><h3>Customer</h3><div><b>{person[0]}</b><p>{person[1]}</p><p>{person[2]}</p><p>{person[3]}</p></div></div>;
 const identity=<div style={{borderLeft:"4px solid "+m.colour,paddingLeft:12}}>
 {/^data:image\/(png|jpeg|webp);base64,/.test(m.logo)&&<img src={m.logo} alt="" style={{maxHeight:55,maxWidth:"100%"}}/>}
 <h2>{m.company}</h2><p>{m.job}</p></div>;
 return <section ref={top} className="qpd" aria-label="QuoteProper practice job">
 <style>{styles}</style>
 <div className="row top">
 <div className="row">{(list||draft)&&<button className="flat" aria-label="Back to quote" onClick={()=>open("Quote")}><Icon name="back"/></button>}
 <div><h2>{editor?"New Quote":draft?ref:list?tab:tab==="Customer"?stage>=4?"Invoice #001":"Quote "+ref:tab}</h2>
 <small>{editor?"ϟ Quick mode · ":""}QuoteProper demo</small></div></div>
 {editor?<div className="row">{addPrice}<button disabled={!valid} onClick={()=>{open("Draft");save(true)}}><Icon name="save"/>Save</button>
 <button className="gold" disabled={!valid} onClick={launch}><Icon name="send"/>Send preview</button></div>:
 list?<button className="gold" onClick={()=>{edit(library.length);change(blank)}}><Icon name="plus"/>Add price</button>:
 draft?<button onClick={()=>open("Quote")}><Icon name="edit"/>Edit quote</button>:<button onClick={reset}>Reset</button>}
 </div>
 <div className="stack">
 <small>Practice only · Use example details. No messages or payments. Changes clear on reset or reload.</small>
 {list?<>
 <input type="search" aria-label="Search your prices" placeholder="Search your prices" value={query} onChange={e=>search(e.target.value)}/>
 {index>=0&&<div className="panel"><label>Description<input value={entry.title} maxLength={120} onChange={e=>change({...entry,title:e.target.value})}/></label>
 <div className="pair">{types(entry,k=>change({...entry,kind:k}))}<label>£/unit<input type="number" min="0" step=".01" value={entry.price||""} onChange={e=>change({...entry,price:Math.min(1e6,Math.max(0,+e.target.value))})}/></label></div>
 <div className="row"><button onClick={()=>edit(-1)}>Cancel</button><button className="gold" disabled={!entry.title.trim()||!entry.price} onClick={()=>{const next=library.slice();next[index]={...entry,qty:1,price:Math.round(entry.price*100)/100};store(next);edit(-1);search("")}}>Save price</button></div></div>}
 {library.map((l,i)=>l.title.toLowerCase().includes(query.trim().toLowerCase())&&<div key={i} className="panel" style={{padding:15}}><div className="row">
 <div><b>{l.title}</b> <span className="pill">{kind(l)}</span></div><div className="row"><b>{gbp(Math.round(l.price*100))}</b>
 <button onClick={()=>{edit(i);change(l)}}><Icon name="edit"/>Edit</button>
 <button disabled={items.length>=40||index>=0} onClick={()=>{setItems([...items.filter(v=>v.title||v.price),{...l,qty:1}]);open("Quote")}}>Add to quote</button></div></div></div>)}
 {!library.some(l=>l.title.toLowerCase().includes(query.trim().toLowerCase()))&&<p>No matching prices.</p>}
 </>:<>
 {identity}
 {editor?<>
 <div className="panel"><div className="pair">{["Customer Name *","Email *","Phone","Job address"].map((label,i)=><label key={label}>{label}<input autoComplete="off" type={i===1?"email":"text"} maxLength={120} value={person[i]} onChange={e=>setPerson(person.map((v,j)=>j===i?e.target.value:v))}/></label>)}</div>
 <div><button className="flat" onClick={()=>expand(!expanded)}>{expanded?"Hide notes −":"Show notes +"}</button>
 {expanded&&<textarea aria-label="Notes" maxLength={800} value={notes} onChange={e=>note(e.target.value)}/>}</div></div>
 <div className="panel"><div className="row"><h3>Items</h3>{addPrice}</div>
 {items.map((item,i)=><div className="line" key={i}>
 <label>Description<input aria-label={"Description "+(i+1)} maxLength={120} value={item.title} onChange={e=>update(i,{title:e.target.value})}/></label>
 {types(item,k=>update(i,{kind:k}))}
 <label>Qty<input aria-label={"Quantity "+(i+1)} type="number" min="0" step=".01" value={item.qty||""} onChange={e=>update(i,{qty:Math.min(9999,Math.max(0,+e.target.value))})}/></label>
 <label>£/unit<input type="number" min="0" step=".01" value={item.price||""} onChange={e=>update(i,{price:Math.min(1e6,Math.max(0,+e.target.value))})}/></label>
 <label>Total<output>{gbp(cost(item))}</output></label>
 <button className="flat" disabled={items.length===1} aria-label={"Remove line "+(i+1)} onClick={()=>setItems(items.filter((_,j)=>j!==i))}><Icon name="trash"/></button></div>)}
 <div><button disabled={items.length>=40} onClick={()=>setItems([...items,blank])}><Icon name="plus"/>Add Item</button></div></div>
 <div className="panel"><div><h3>Payment schedule</h3><small>How you'd like to be paid for this job</small></div>
 <div className="pair">{schedules.map(([title,hint],i)=><label key={title} className="choice"><input type="radio" checked={plan===i} onChange={()=>choose(i)}/><span>{title}<small>{hint}</small></span></label>)}</div>
 {plan===1&&<label>Booking payment<select value={rate} onChange={e=>setRate(+e.target.value)}>{[10,20,25,30,50].map(n=><option key={n} value={n}>{n}%</option>)}</select></label>}
 {plan===3&&<label>Terms<select value={days} onChange={e=>terms(+e.target.value)}>{[7,14,30].map(n=><option key={n} value={n}>{n} days</option>)}</select></label>}
 <small><i>Customer sees “{schedule}”</i></small></div>
 <div className="panel">{summary}{!valid&&<small>Check the customer name, email, item descriptions, quantities and total.</small>}{preview}</div>
 </>:<>
 {draft&&<div className="panel"><div className="row"><span className="pill">◷ Draft</span><small>Created {new Date().toLocaleDateString("en-GB",{dateStyle:"long"})}</small>{preview}</div>
 {saved&&<p role="status">Quote saved as a draft in this practice session.</p>}</div>}
 {(draft||tab==="Quote"||tab==="Customer")&&<>
 {details}
 <div className="panel"><h3>Items</h3>
 {items.map((item,i)=><div className="row rule" key={i}><div><b>{item.title}</b><small>{item.qty} × {gbp(Math.round(item.price*100))}</small></div><b>{gbp(cost(item))}</b></div>)}
 {summary}</div>
 {notes&&<div className="panel"><h3>Notes</h3><p style={{whiteSpace:"pre-wrap"}}>{notes}</p></div>}
 {tab==="Customer"&&stage<=1&&<div className="row"><button onClick={()=>move(0,"Quote")}>Edit quote</button>{m.acceptance&&<button className="gold" disabled={!valid} onClick={()=>move(2,"Diary")}>Simulate acceptance</button>}</div>}
 {stage===1&&tab==="Quote"&&<button onClick={()=>move(0,"Quote")}>Edit quote</button>}
 {stage===2&&<button onClick={()=>open("Diary")}>Open diary</button>}
 {stage>=3&&<button onClick={()=>open("Money")}>View balance</button>}
 </>}
 {tab==="Diary"&&<>{stage<2?<p>{m.acceptance?"Accept the practice quote in Customer to book this job.":"Choose a date to try the diary."}</p>:<p>{stage===2?"Quote accepted. Choose a start date.":"Job finished."}</p>}
 {(stage>=2||!m.acceptance)&&<label>Start date<input type="date" disabled={stage>2} value={date} onChange={e=>setDate(e.target.value)}/></label>}
 {stage<=2&&(stage===2||!m.acceptance)&&<button className="gold" disabled={!date||!valid} onClick={()=>move(3,"Money")}>Mark job finished</button>}
 {stage<2&&m.acceptance&&<button onClick={()=>open("Customer")}>View quote</button>}
 {stage>=3&&<button onClick={()=>open("Money")}>View balance</button>}</>}
 {tab==="Money"&&<><div className="panel"><small>{stage<2?"Quoted":stage===5?"Paid in full":"Outstanding"}</small><h2>{gbp(balance)}</h2><p>Paid {gbp(total-balance)}</p></div>
 {stage>=2&&stage<4&&deposit>0&&!paid&&<button onClick={()=>pay(true)}>Record example deposit · {gbp(deposit)}</button>}
 {stage>=2&&stage<4&&middle>0&&paid&&!midPaid&&<button onClick={()=>recordMid(true)}>Record example milestone · {gbp(middle)}</button>}
 {stage<3&&<button onClick={()=>open(stage<2&&m.acceptance?"Customer":"Diary")}>{stage<2&&m.acceptance?"View quote":"Open diary"}</button>}
 {stage===3&&m.invoice&&<button className="gold" onClick={()=>move(4,"Customer")}>Preview invoice</button>}
 {(stage===4||stage===3&&!m.invoice)&&<button className="gold" onClick={()=>move(5,"Money")}>Simulate final payment</button>}
 {stage===5&&m.review&&<button onClick={()=>show(true)}>Preview review request</button>}
 {review&&<p>Thanks for choosing {m.company}. Would you spare a minute to tell us how we did?</p>}</>}
 </>}
 </>}
 <div className="foot">{["Quote","Customer","Diary","Money"].map(s=><button key={s} className="flat" disabled={!valid&&s!=="Quote"} aria-pressed={tab===s} onClick={()=>open(s)}>{s}</button>)}{(editor||draft||list)&&<button className="flat" onClick={reset}>Reset</button>}</div>
 </div></section>
}
